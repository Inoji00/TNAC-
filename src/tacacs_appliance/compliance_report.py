"""Scheduled & on-demand compliance reporting (JSON, CSV, HTML, and Webhook summary)."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
import html
import io
import re
from uuid import UUID

from .accounting import accounting_details
from .admin_dashboard import read_failed_auth

VALID_WINDOWS = {"7d": 7, "30d": 30}
_INTERVAL_DAY_SQL = {
    7: "interval '7 days'",
    30: "interval '30 days'",
}
_CONFIG_CHANGE_CMD_RE = re.compile(
    r"(?i)^(?:wr(?:ite)?(?:\s+mem(?:ory)?)?|copy\s+run(?:ning-config)?\s+start(?:up-config)?|"
    r"conf(?:igure)?(?:\s+t(?:erminal)?)?|commit|save|reload|erase|delete|"
    r"interface\s|vlan\s|router\s|ip\s+route|access-list|no\s+|set\s+|edit\s+)"
)
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection (CWE-1236) in CSV cells."""
    text = "" if value is None else str(value)
    text = text.replace("\r", " ").replace("\n", " ")
    stripped = text.lstrip(" \t")
    if text and (
        text[0] in _FORMULA_PREFIXES or (stripped and stripped[0] in _FORMULA_PREFIXES)
    ):
        return "'" + text
    return text


def _safe_text(value: object, limit: int = 200) -> str:
    text = "" if value is None else str(value)
    return "".join(ch if ord(ch) >= 32 else " " for ch in text)[:limit]


def collect_compliance_data(
    connection,
    tenant: UUID,
    window: str = "7d",
    *,
    allowed_addresses=None,
    include_accounts: bool = True,
    include_admin_audit: bool = True,
) -> dict:
    """Collect tenant-scoped compliance metrics inside an active read-only transaction."""
    if window not in VALID_WINDOWS:
        raise ValueError("invalid compliance report window")
    days = VALID_WINDOWS[window]
    interval_expr = _INTERVAL_DAY_SQL[days]
    scoped = allowed_addresses is not None
    addr_list = sorted(allowed_addresses) if scoped else None

    now = connection.execute("SELECT now()").fetchone()[0]
    generated_at = (
        now.isoformat()
        if hasattr(now, "isoformat")
        else datetime.now(timezone.utc).isoformat()
    )

    # 1. Authentication pass/fail summary
    if scoped and not addr_list:
        auth_passed, auth_failed = 0, 0
    else:
        auth_clause = " AND target = ANY(%s::text[])" if scoped else ""
        auth_params = (tenant, addr_list) if scoped else (tenant,)
        auth_row = connection.execute(
            "SELECT count(*) FILTER (WHERE result='pass'),"
            " count(*) FILTER (WHERE result='fail')"
            " FROM audit_events"
            " WHERE tenant_id=%s AND source='tacacs' AND action='aaa.authentication'"
            " AND occurred_at BETWEEN now()-"
            + interval_expr
            + " AND now()"
            + auth_clause,
            auth_params,
        ).fetchone()  # nosemgrep: python.lang.security.audit.formatted-sql-query,python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query
        auth_passed = int(auth_row[0] or 0)
        auth_failed = int(auth_row[1] or 0)
    auth_total = auth_passed + auth_failed
    success_rate = (
        round((auth_passed / auth_total) * 100.0, 1) if auth_total > 0 else 100.0
    )

    # 2. Top failed authentications
    top_failures, failure_summary = read_failed_auth(
        connection, tenant, hours=days * 24, allowed_addresses=allowed_addresses
    )

    # 3. Configuration-change commands from TACACS+ accounting_records
    config_changes = []
    total_config_commands = 0
    if not (scoped and not addr_list):
        acct_clause = " AND device_id = ANY(%s::text[])" if scoped else ""
        acct_params = (tenant, addr_list) if scoped else (tenant,)
        acct_rows = connection.execute(
            "SELECT occurred_at, username, device_id, arguments"
            " FROM accounting_records"
            " WHERE tenant_id=%s AND occurred_at BETWEEN now()-"
            + interval_expr
            + " AND now()"
            + acct_clause
            + " ORDER BY occurred_at DESC LIMIT 1000",
            acct_params,
        ).fetchall()  # nosemgrep: python.lang.security.audit.formatted-sql-query,python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query
        for occurred_at, username, device_id, arguments in acct_rows:
            details = accounting_details(arguments)
            cmd = (details.get("command") or "").strip()
            if not cmd or details.get("redacted"):
                continue
            if _CONFIG_CHANGE_CMD_RE.match(cmd):
                total_config_commands += 1
                if len(config_changes) < 50:
                    config_changes.append(
                        {
                            "timestamp": occurred_at.isoformat()
                            if hasattr(occurred_at, "isoformat")
                            else str(occurred_at),
                            "username": _safe_text(username, 64),
                            "device": _safe_text(device_id, 64),
                            "command": _safe_text(cmd, 180),
                        }
                    )

    # 4. Switch config backup snapshots captured in window
    backups_ok = 0
    backups_error = 0
    if not (scoped and not addr_list):
        snap_clause = " AND host(device_address) = ANY(%s::text[])" if scoped else ""
        snap_params = (tenant, addr_list) if scoped else (tenant,)
        snap_row = connection.execute(
            "SELECT count(*) FILTER (WHERE status IN ('ok', 'unchanged')),"
            " count(*) FILTER (WHERE status='error')"
            " FROM device_config_snapshots"
            " WHERE tenant_id=%s AND captured_at BETWEEN now()-"
            + interval_expr
            + " AND now()"
            + snap_clause,
            snap_params,
        ).fetchone()  # nosemgrep: python.lang.security.audit.formatted-sql-query,python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query
        if snap_row:
            backups_ok = int(snap_row[0] or 0)
            backups_error = int(snap_row[1] or 0)

    # 5. Locked & disabled accounts (unscoped + identity-authorized only)
    total_users = 0
    locked_count = 0
    disabled_count = 0
    restricted_accounts = []
    if not scoped and include_accounts:
        user_counts = connection.execute(
            "SELECT count(*),"
            " count(*) FILTER (WHERE locked),"
            " count(*) FILTER (WHERE NOT enabled)"
            " FROM users WHERE tenant_id=%s AND NOT deleted",
            (tenant,),
        ).fetchone()
        total_users = int(user_counts[0] or 0) if user_counts else 0
        locked_count = int(user_counts[1] or 0) if user_counts else 0
        disabled_count = int(user_counts[2] or 0) if user_counts else 0

        locked_rows = connection.execute(
            "SELECT username, locked, enabled FROM users"
            " WHERE tenant_id=%s AND NOT deleted AND (locked OR NOT enabled)"
            " ORDER BY locked DESC, username LIMIT 100",
            (tenant,),
        ).fetchall()
        restricted_accounts = [
            {
                "username": _safe_text(row[0], 64),
                "locked": bool(row[1]),
                "enabled": bool(row[2]),
                "status": "locked" if row[1] else "disabled",
            }
            for row in locked_rows
        ]

    # 6. Admin audit changes (unscoped + audit-authorized only)
    admin_changes = 0
    if not scoped and include_admin_audit:
        admin_row = connection.execute(
            "SELECT count(*) FROM audit_events"
            " WHERE tenant_id=%s AND source <> 'tacacs'"
            " AND occurred_at BETWEEN now()-" + interval_expr + " AND now()",
            (tenant,),
        ).fetchone()  # nosemgrep: python.lang.security.audit.formatted-sql-query,python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query
        admin_changes = int(admin_row[0] or 0) if admin_row else 0

    return {
        "window": window,
        "window_days": days,
        "generated_at": generated_at,
        "scoped": scoped,
        "summary": {
            "auth_total": auth_total,
            "auth_passed": auth_passed,
            "auth_failed": auth_failed,
            "auth_success_rate": success_rate,
            "failed_users": int(failure_summary.get("users", 0)),
            "failed_devices": int(failure_summary.get("source_ips", 0)),
            "config_change_commands": total_config_commands,
            "config_backups_ok": backups_ok,
            "config_backups_error": backups_error,
            "total_users": total_users,
            "locked_accounts": locked_count,
            "disabled_accounts": disabled_count,
            "admin_audit_events": admin_changes,
        },
        "top_failures": top_failures,
        "config_changes": config_changes,
        "restricted_accounts": restricted_accounts,
    }


def render_csv(report: dict) -> str:
    """Render a spreadsheet-safe CSV compliance report."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    summary = report.get("summary") or {}

    writer.writerow(["TNAC+ Compliance Report"])
    writer.writerow(["Window", _csv_cell(report.get("window", "7d"))])
    writer.writerow(["Generated At (UTC)", _csv_cell(report.get("generated_at", ""))])
    writer.writerow([])

    writer.writerow(["Section", "Metric", "Value"])
    metrics = [
        ("Authentication", "Total Attempts", summary.get("auth_total", 0)),
        ("Authentication", "Passed", summary.get("auth_passed", 0)),
        ("Authentication", "Failed", summary.get("auth_failed", 0)),
        ("Authentication", "Success Rate (%)", summary.get("auth_success_rate", 100.0)),
        ("Changes", "Config-Change Commands", summary.get("config_change_commands", 0)),
        ("Changes", "Config Backups OK", summary.get("config_backups_ok", 0)),
        ("Changes", "Config Backups Failed", summary.get("config_backups_error", 0)),
        ("Accounts", "Total Users", summary.get("total_users", 0)),
        ("Accounts", "Locked Accounts", summary.get("locked_accounts", 0)),
        ("Accounts", "Disabled Accounts", summary.get("disabled_accounts", 0)),
        ("Audit", "Web Admin Audit Events", summary.get("admin_audit_events", 0)),
    ]
    for sec, name, val in metrics:
        writer.writerow([_csv_cell(sec), _csv_cell(name), _csv_cell(val)])

    writer.writerow([])
    writer.writerow(["Top Failed Authentications"])
    writer.writerow(["Username", "Device", "Failures", "Last Attempt"])
    for row in report.get("top_failures") or []:
        writer.writerow(
            [
                _csv_cell(row.get("username", "")),
                _csv_cell(row.get("device", "")),
                _csv_cell(row.get("count", 0)),
                _csv_cell(row.get("last_at", "")),
            ]
        )

    writer.writerow([])
    writer.writerow(["Configuration-Change Commands"])
    writer.writerow(["Timestamp", "Username", "Device", "Command"])
    for row in report.get("config_changes") or []:
        writer.writerow(
            [
                _csv_cell(row.get("timestamp", "")),
                _csv_cell(row.get("username", "")),
                _csv_cell(row.get("device", "")),
                _csv_cell(row.get("command", "")),
            ]
        )

    writer.writerow([])
    writer.writerow(["Locked & Disabled Accounts"])
    writer.writerow(["Username", "Status"])
    for row in report.get("restricted_accounts") or []:
        writer.writerow(
            [
                _csv_cell(row.get("username", "")),
                _csv_cell(row.get("status", "")),
            ]
        )
    return buf.getvalue()


def render_html(report: dict) -> str:
    """Render a self-contained, XSS-safe standalone HTML compliance report."""
    e = lambda v: html.escape("" if v is None else str(v), quote=True)  # noqa: E731
    summary = report.get("summary") or {}
    window = e(report.get("window", "7d"))
    generated = e(report.get("generated_at", ""))

    fail_rows = (
        "".join(
            f"<tr><td>{e(r.get('username') or 'Unknown')}</td>"
            f"<td><code>{e(r.get('device') or '-')}</code></td>"
            f"<td>{e(r.get('count', 0))}</td>"
            f"<td>{e(r.get('last_at', ''))}</td></tr>"
            for r in (report.get("top_failures") or [])
        )
        or "<tr><td colspan='4' class='muted'>No failed authentications recorded.</td></tr>"
    )

    cmd_rows = (
        "".join(
            f"<tr><td>{e(r.get('timestamp', ''))}</td>"
            f"<td>{e(r.get('username', ''))}</td>"
            f"<td><code>{e(r.get('device', ''))}</code></td>"
            f"<td><code>{e(r.get('command', ''))}</code></td></tr>"
            for r in (report.get("config_changes") or [])
        )
        or "<tr><td colspan='4' class='muted'>No configuration-change commands recorded.</td></tr>"
    )

    acct_rows = (
        "".join(
            f"<tr><td>{e(r.get('username', ''))}</td>"
            f"<td><span class='pill {e(r.get('status', ''))}'>{e(r.get('status', ''))}</span></td></tr>"
            for r in (report.get("restricted_accounts") or [])
        )
        or "<tr><td colspan='2' class='muted'>No locked or disabled accounts.</td></tr>"
    )

    return (
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        f"<title>TNAC+ Compliance Report ({window})</title>"
        "<style>"
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:24px;line-height:1.5}"
        ".wrap{max-width:960px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px}"
        "h1{margin:0 0 4px;font-size:22px}h2{margin:24px 0 10px;font-size:15px;border-bottom:1px solid #e2e8f0;padding-bottom:6px}"
        ".meta{color:#64748b;font-size:13px;margin-bottom:18px}"
        ".kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}"
        ".kpi{background:#f1f5f9;border-radius:8px;padding:12px}.kpi span{display:block;font-size:12px;color:#475569}.kpi strong{font-size:20px}"
        "table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e2e8f0}"
        "th{background:#f8fafc;color:#475569;font-weight:600}code{background:#f1f5f9;padding:2px 6px;border-radius:4px;font-size:12px}"
        ".muted{color:#64748b;text-align:center}.pill{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;text-transform:uppercase}"
        ".pill.locked{background:#fee2e2;color:#b91c1c}.pill.disabled{background:#e2e8f0;color:#475569}"
        "</style></head><body><div class='wrap'>"
        f"<h1>TNAC+ Compliance Report ({window})</h1>"
        f"<div class='meta'>Generated at {generated}</div>"
        "<div class='kpis'>"
        f"<div class='kpi'><span>Auth Success Rate</span><strong>{e(summary.get('auth_success_rate', 100.0))}%</strong></div>"
        f"<div class='kpi'><span>Failed Logins</span><strong>{e(summary.get('auth_failed', 0))}</strong></div>"
        f"<div class='kpi'><span>Config-Change Commands</span><strong>{e(summary.get('config_change_commands', 0))}</strong></div>"
        f"<div class='kpi'><span>Locked Accounts</span><strong>{e(summary.get('locked_accounts', 0))}</strong></div>"
        "</div>"
        "<h2>Top Failed Authentications</h2>"
        "<table><thead><tr><th>Username</th><th>Device</th><th>Failures</th><th>Last Attempt</th></tr></thead>"
        f"<tbody>{fail_rows}</tbody></table>"
        "<h2>Configuration-Change Commands</h2>"
        "<table><thead><tr><th>Timestamp</th><th>Username</th><th>Device</th><th>Command</th></tr></thead>"
        f"<tbody>{cmd_rows}</tbody></table>"
        "<h2>Locked &amp; Disabled Accounts</h2>"
        "<table><thead><tr><th>Username</th><th>Status</th></tr></thead>"
        f"<tbody>{acct_rows}</tbody></table>"
        "</div></body></html>"
    )


def format_webhook_summary(report: dict, installation_name: str = "TNAC+") -> str:
    """Format a concise plain-text compliance digest for Slack / Mattermost webhooks."""
    summary = report.get("summary") or {}
    window = report.get("window", "7d")
    label = "Weekly (7d)" if window == "7d" else "Monthly (30d)"
    name = _safe_text(installation_name or "TNAC+", 64)
    lines = [
        f"📊 Compliance Report · {label} · {name}",
        f"• Auth: {summary.get('auth_passed', 0)} passed / {summary.get('auth_failed', 0)} failed ({summary.get('auth_success_rate', 100.0)}% success)",
        f"• Config Changes: {summary.get('config_change_commands', 0)} commands · Backups {summary.get('config_backups_ok', 0)} ok / {summary.get('config_backups_error', 0)} error",
        f"• Accounts: {summary.get('locked_accounts', 0)} locked · {summary.get('disabled_accounts', 0)} disabled (of {summary.get('total_users', 0)} users)",
    ]
    top_failures = report.get("top_failures") or []
    if top_failures:
        top_str = ", ".join(
            f"{_safe_text(r.get('username') or 'unknown', 32)}@{_safe_text(r.get('device') or '-', 32)} ({r.get('count', 0)})"
            for r in top_failures[:3]
        )
        lines.append(f"• Top Failed Logins: {top_str}")
    locked = [
        _safe_text(a.get("username", ""), 32)
        for a in (report.get("restricted_accounts") or [])
        if a.get("locked")
    ]
    if locked:
        lines.append("• Locked Users: " + ", ".join(locked[:5]))
    return "\n".join(lines)[:2400]


class ComplianceReportService:
    def __init__(self, pool, tenant):
        self.pool = pool
        self.tenant = UUID(tenant)

    def generate(
        self,
        actor,
        window: str = "7d",
        *,
        allowed_addresses=None,
        include_accounts: bool = True,
        include_admin_audit: bool = True,
    ) -> dict:
        if window not in VALID_WINDOWS:
            raise ValueError("invalid compliance report window")
        with self.pool.connection() as connection:
            with connection.transaction():
                connection.execute(
                    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                )
                connection.execute("SET LOCAL statement_timeout='3000ms'")
                allowed = connection.execute(
                    "SELECT 1 FROM admin_grants g JOIN users u ON u.id=g.user_id AND u.tenant_id=g.tenant_id "
                    "WHERE g.tenant_id=%s AND g.user_id=%s AND g.permission='audit.read' AND u.enabled AND NOT u.locked",
                    (self.tenant, UUID(actor)),
                ).fetchone()
                if allowed is None:
                    raise PermissionError("audit permission required")
                return collect_compliance_data(
                    connection,
                    self.tenant,
                    window=window,
                    allowed_addresses=allowed_addresses,
                    include_accounts=include_accounts,
                    include_admin_audit=include_admin_audit,
                )
