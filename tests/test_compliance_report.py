"""Unit tests for compliance reporting, webhook scheduling, and Level-0 RBAC hardening."""

from datetime import datetime, timezone
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from uuid import UUID
from tacacs_appliance.admin_api import AdminApi, COOKIE_NAME
from tacacs_appliance.alert_storage import AlertStorage, DEFAULTS
from tacacs_appliance.compliance_report import (
    _csv_cell,
    collect_compliance_data,
    format_webhook_summary,
    render_csv,
    render_html,
)
from tacacs_appliance.syslog_archive import MAX_ARCHIVE_SOURCES

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import slack_monitor  # noqa: E402


SAMPLE_REPORT = {
    "window": "7d",
    "window_days": 7,
    "generated_at": "2026-12-16T08:00:00+00:00",
    "scoped": False,
    "summary": {
        "auth_total": 120,
        "auth_passed": 114,
        "auth_failed": 6,
        "auth_success_rate": 95.0,
        "failed_users": 2,
        "failed_devices": 1,
        "config_change_commands": 3,
        "config_backups_ok": 4,
        "config_backups_error": 1,
        "total_users": 10,
        "locked_accounts": 1,
        "disabled_accounts": 1,
        "admin_audit_events": 8,
    },
    "top_failures": [
        {
            "username": "=cmd|' /C calc'!A0",
            "device": "192.0.2.10",
            "count": 4,
            "last_at": "2026-12-16T07:50:00+00:00",
        }
    ],
    "config_changes": [
        {
            "timestamp": "2026-12-16T07:00:00+00:00",
            "username": "netops",
            "device": "192.0.2.10",
            "command": "<script>alert(1)</script> write memory",
        }
    ],
    "restricted_accounts": [
        {
            "username": "locked_user",
            "locked": True,
            "enabled": True,
            "status": "locked",
        },
        {
            "username": "@disabled_user",
            "locked": False,
            "enabled": False,
            "status": "disabled",
        },
    ],
}


def _make_environ(
    api,
    token,
    method,
    path,
    *,
    query="",
    body=None,
    csrf=False,
):
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    env = {
        "wsgi.url_scheme": "https",
        "REQUEST_METHOD": method,
        "PATH_INFO": path,
        "QUERY_STRING": query,
        "HTTP_COOKIE": f"{COOKIE_NAME}={token}",
        "REMOTE_ADDR": "192.0.2.50",
        "CONTENT_LENGTH": str(len(raw)),
        "wsgi.input": io.BytesIO(raw),
    }
    if body is not None:
        env["CONTENT_TYPE"] = "application/json"
    if csrf:
        env["HTTP_ORIGIN"] = "https://localhost:8443"
        env["HTTP_X_CSRF_TOKEN"] = api.csrf_token(token)
    return env


def _call_api(api, env):
    captured = {}

    def start_response(status, headers):
        captured["status"] = status
        captured["headers"] = dict(headers)

    chunks = api(env, start_response)
    return captured["status"], captured["headers"], b"".join(chunks)


class _FakeProfile:
    def __init__(self, features, *, is_scoped=False, device_group_ids=()):
        self.features = set(features)
        self.is_scoped = is_scoped
        self.device_group_ids = list(device_group_ids)

    def has(self, *required):
        return any(f in self.features for f in required)

    def to_dict(self):
        return {
            "features": sorted(self.features),
            "scope_mode": "scoped" if self.is_scoped else "all",
        }


class ComplianceReportTests(unittest.TestCase):
    def test_render_csv_neutralizes_formula_injection(self):
        csv_text = render_csv(SAMPLE_REPORT)
        self.assertIn("'=cmd|' /C calc'!A0", csv_text)
        self.assertIn("'@disabled_user", csv_text)
        self.assertIn("TNAC+ Compliance Report", csv_text)
        self.assertTrue(_csv_cell("\t=1+1").startswith("'"))
        self.assertTrue(_csv_cell("  +SUM(A1:A2)").startswith("'"))

    def test_collect_compliance_data_enforces_scope_and_unchanged_backups(self):
        executed_sql = []

        class _Cursor:
            def __init__(self, rows):
                self._rows = rows

            def fetchone(self):
                return self._rows[0] if self._rows else None

            def fetchall(self):
                return list(self._rows)

        class _FakeConn:
            def execute(self, sql, params=None):
                executed_sql.append((sql, params))
                if "SELECT now()" in sql:
                    return _Cursor(
                        [(datetime(2026, 12, 16, 8, 0, tzinfo=timezone.utc),)]
                    )
                if "FROM audit_events" in sql and "WITH failed AS" in sql:
                    return _Cursor([(None, None, None, None, 0, 0, 0)])
                if "FROM audit_events" in sql:
                    return _Cursor([(10, 2)])
                if "FROM accounting_records" in sql:
                    return _Cursor([])
                if "FROM device_config_snapshots" in sql:
                    return _Cursor([(5, 1)])
                raise AssertionError(f"Unexpected SQL for scoped caller: {sql}")

        report = collect_compliance_data(
            _FakeConn(),
            UUID("00000000-0000-0000-0000-000000000001"),
            window="7d",
            allowed_addresses={"192.0.2.10"},
        )
        self.assertTrue(report["scoped"])
        self.assertEqual(report["summary"]["config_backups_ok"], 5)
        self.assertEqual(report["summary"]["total_users"], 0)
        self.assertEqual(report["restricted_accounts"], [])
        self.assertEqual(report["summary"]["admin_audit_events"], 0)
        self.assertTrue(
            any("status IN ('ok', 'unchanged')" in sql for sql, _ in executed_sql)
        )
        self.assertFalse(any("FROM users" in sql for sql, _ in executed_sql))

    def test_render_html_escapes_script_tags(self):
        html_text = render_html(SAMPLE_REPORT)
        self.assertNotIn("<script>alert(1)</script>", html_text)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html_text)
        self.assertIn("TNAC+ Compliance Report (7d)", html_text)

    def test_format_webhook_summary_includes_key_metrics(self):
        msg = format_webhook_summary(SAMPLE_REPORT, installation_name="Lab-DC1")
        self.assertIn("Weekly (7d)", msg)
        self.assertIn("Lab-DC1", msg)
        self.assertIn("114 passed / 6 failed", msg)
        self.assertIn("3 commands", msg)
        self.assertIn("locked_user", msg)

    def test_due_compliance_period_weekly_and_monthly(self):
        # Monday 2026-12-14 08:30 UTC+7 = 2026-12-14 01:30 UTC
        mon_morning = datetime(2026, 12, 14, 1, 30, tzinfo=timezone.utc).timestamp()
        period, win = slack_monitor.due_compliance_period("weekly", mon_morning)
        self.assertEqual(win, "7d")
        self.assertTrue(period.startswith("weekly:2026-W"))

        # Tuesday should not trigger weekly
        tue_morning = datetime(2026, 12, 15, 1, 30, tzinfo=timezone.utc).timestamp()
        self.assertEqual(
            slack_monitor.due_compliance_period("weekly", tue_morning), (None, None)
        )

        # 1st of month 08:15 UTC+7 = 01:15 UTC
        first_day = datetime(2026, 12, 1, 1, 15, tzinfo=timezone.utc).timestamp()
        m_period, m_win = slack_monitor.due_compliance_period("monthly", first_day)
        self.assertEqual((m_period, m_win), ("monthly:2026-12", "30d"))

        # Off schedule never triggers
        self.assertEqual(
            slack_monitor.due_compliance_period("off", mon_morning), (None, None)
        )

    def test_slack_monitor_enqueues_manual_compliance_notice(self):
        state = {}
        config = {
            "enabled": False,
            "compliance_id": "abc123",
            "compliance_text": "📊 Compliance Report · Weekly (7d)",
        }
        slack_monitor.evaluate(config, state, {}, None, 1700000000)
        self.assertEqual(state.get("compliance_id"), "abc123")
        self.assertEqual(len(state.get("pending", [])), 1)
        self.assertEqual(state["pending"][0]["key"], "compliance:abc123")

    def test_slack_monitor_scheduled_compliance_deduplicates_per_period(self):
        mon_morning = datetime(2026, 12, 14, 1, 30, tzinfo=timezone.utc).timestamp()
        state = {}
        config = {
            "enabled": True,
            "events": [],
            "compliance_schedule": "weekly",
        }
        facts = {"compliance_summary": "📊 Compliance Report · Weekly (7d)"}
        slack_monitor.evaluate(config, state, {}, facts, mon_morning)
        self.assertEqual(len(state["pending"]), 1)
        self.assertTrue(state["last_compliance_period"].startswith("weekly:2026-W"))
        # Calling again in the same period must not enqueue a duplicate
        slack_monitor.evaluate(config, state, {}, facts, mon_morning + 300)
        self.assertEqual(len(state["pending"]), 1)

    @unittest.skipIf(sys.platform == "win32", "fcntl lock is POSIX-only")
    def test_alert_storage_compliance_schedule_and_queue(self):
        with tempfile.TemporaryDirectory() as tmp:
            storage = AlertStorage(Path(tmp))
            payload = dict(
                DEFAULTS,
                enabled=True,
                webhook_url="https://hooks.slack.com/services/T12345/B12345/ABCDEFGHIJKLMNOP",
                compliance_schedule="weekly",
            )
            saved = storage.save(payload)
            self.assertEqual(saved["compliance_schedule"], "weekly")
            res = storage.request_compliance_report("Compliance digest")
            self.assertEqual(res["status"], "queued")
            with self.assertRaises(ValueError):
                storage.request_compliance_report("Too fast")

    def test_syslog_archive_source_cap_constant(self):
        self.assertEqual(MAX_ARCHIVE_SOURCES, 4096)


class ComplianceAndLevelZeroApiTests(unittest.TestCase):
    def _build_api(self, profile, *, allowed_ips=None, allowed_device_ids=None):
        token = "a" * 43
        sessions = MagicMock()
        sessions.resolve.return_value = "user-1"
        permissions = MagicMock(return_value=True)
        web_rbac = MagicMock()
        web_rbac.profile.return_value = profile
        web_rbac.resolved_scope.return_value = (profile, allowed_ips)

        compliance = MagicMock()
        compliance.generate.return_value = SAMPLE_REPORT
        alerts = MagicMock()
        alerts.public.return_value = {"name": "TNAC+"}
        alerts.request_compliance_report.return_value = {"status": "queued"}
        logs = MagicMock()
        logs.read.return_value = {"items": []}
        identities = MagicMock()
        identities.list_users.return_value = {"items": []}
        devices = MagicMock()
        devices.save.return_value = {"id": "dev-1"}

        api = AdminApi(
            sessions,
            permissions,
            b"k" * 32,
            "https://localhost:8443",
            compliance_reports=compliance,
            alerts=alerts,
            logs=logs,
            identities=identities,
            devices=devices,
            web_rbac=web_rbac,
        )
        return api, token, compliance, alerts, logs, identities, devices

    def test_compliance_report_json_csv_html_and_scope(self):
        profile = _FakeProfile(["logs.aaa.view"], is_scoped=True)
        api, token, compliance, *_ = self._build_api(
            profile, allowed_ips={"192.0.2.10"}
        )

        status, headers, body = _call_api(
            api,
            _make_environ(
                api,
                token,
                "GET",
                "/api/compliance-report",
                query="window=7d&format=json",
            ),
        )
        self.assertEqual(status, "200 OK")
        self.assertEqual(json.loads(body)["window"], "7d")
        compliance.generate.assert_called_with(
            "user-1",
            window="7d",
            allowed_addresses={"192.0.2.10"},
            include_accounts=False,
            include_admin_audit=False,
        )

        status, headers, body = _call_api(
            api,
            _make_environ(
                api,
                token,
                "GET",
                "/api/compliance-report",
                query="window=30d&format=csv",
            ),
        )
        self.assertEqual(status, "200 OK")
        self.assertIn("text/csv", headers["Content-Type"])
        self.assertIn("tnac-compliance-30d.csv", headers["Content-Disposition"])
        self.assertIn(b"TNAC+ Compliance Report", body)

        status, headers, body = _call_api(
            api,
            _make_environ(
                api,
                token,
                "GET",
                "/api/compliance-report",
                query="window=7d&format=html",
            ),
        )
        self.assertEqual(status, "200 OK")
        self.assertIn("text/html", headers["Content-Type"])
        self.assertIn(b"&lt;script&gt;", body)

    def test_compliance_report_send_requires_unscoped_system_manage(self):
        scoped_profile = _FakeProfile(
            ["system.manage", "logs.aaa.view"], is_scoped=True
        )
        api, token, *_ = self._build_api(scoped_profile, allowed_ips={"192.0.2.10"})
        status, _, _ = _call_api(
            api,
            _make_environ(
                api,
                token,
                "POST",
                "/api/compliance-report/send",
                body={"window": "7d"},
                csrf=True,
            ),
        )
        self.assertEqual(status, "403 Forbidden")

        admin_profile = _FakeProfile(
            ["system.manage", "logs.aaa.view"], is_scoped=False
        )
        api2, token2, _, alerts2, *_ = self._build_api(admin_profile, allowed_ips=None)
        status2, _, body2 = _call_api(
            api2,
            _make_environ(
                api2,
                token2,
                "POST",
                "/api/compliance-report/send",
                body={"window": "30d"},
                csrf=True,
            ),
        )
        self.assertEqual(status2, "200 OK")
        self.assertEqual(json.loads(body2)["status"], "queued")
        alerts2.request_compliance_report.assert_called_once()

    def test_level0_issues_log_passes_aaa_only_without_audit_view(self):
        profile = _FakeProfile(["logs.aaa.view"], is_scoped=False)
        api, token, _, _, logs, *_ = self._build_api(profile)
        status, _, _ = _call_api(
            api, _make_environ(api, token, "GET", "/api/logs", query="kind=issues")
        )
        self.assertEqual(status, "200 OK")
        self.assertTrue(logs.read.call_args.kwargs.get("aaa_only"))

    def test_level0_identities_list_receives_allowed_addresses(self):
        profile = _FakeProfile(["identity.view"], is_scoped=True)
        api, token, _, _, _, identities, _ = self._build_api(
            profile, allowed_ips={"192.0.2.10"}
        )
        status, _, _ = _call_api(
            api, _make_environ(api, token, "GET", "/api/identities/list")
        )
        self.assertEqual(status, "200 OK")
        self.assertEqual(
            identities.list_users.call_args.kwargs.get("allowed_addresses"),
            {"192.0.2.10"},
        )

    def test_level0_post_devices_rejects_cross_scope_access_group_id(self):
        profile = _FakeProfile(
            ["network.manage"], is_scoped=True, device_group_ids=["grp-allowed"]
        )
        api, token, _, _, _, _, devices = self._build_api(
            profile, allowed_ips={"192.0.2.10"}, allowed_device_ids={"dev-1"}
        )
        status, _, _ = _call_api(
            api,
            _make_environ(
                api,
                token,
                "POST",
                "/api/devices",
                body={
                    "id": "dev-1",
                    "name": "SW-01",
                    "address": "192.0.2.10",
                    "access_group_id": "grp-other",
                },
                csrf=True,
            ),
        )
        self.assertEqual(status, "403 Forbidden")
        devices.save.assert_not_called()


if __name__ == "__main__":
    unittest.main()
