import sqlite3
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4

from tacacs_appliance.device_syslog import search as syslog_search
from tacacs_appliance.web_admin_rbac import (
    ALL_FEATURES,
    WebAdminProfile,
    parse_web_admin_access,
)


class WebAdminRbacTests(unittest.TestCase):
    def test_presets_and_manage_implies_view(self):
        super_prof = parse_web_admin_access({"role_preset": "super_admin"})
        self.assertTrue(super_prof.is_super_admin)
        self.assertEqual(super_prof.scope_mode, "all")
        self.assertEqual(super_prof.features, frozenset(ALL_FEATURES))

        soc = parse_web_admin_access({"role_preset": "soc_viewer"})
        self.assertFalse(soc.is_super_admin)
        self.assertTrue(soc.has("logs.aaa.view"))
        self.assertTrue(soc.has("logs.syslog.view"))
        self.assertFalse(soc.has("network.manage"))

        custom = parse_web_admin_access(
            {
                "role_preset": "custom",
                "features": ["network.manage", "logs.syslog.view"],
                "scope_mode": "scoped",
                "device_group_ids": [str(uuid4())],
                "device_addresses": ["192.0.2.10"],
            }
        )
        self.assertTrue(custom.has("network.view"))
        self.assertTrue(custom.has("network.manage"))
        self.assertTrue(custom.is_scoped)
        self.assertEqual(len(custom.device_group_ids), 1)
        self.assertEqual(custom.device_addresses, ("192.0.2.10",))

    def test_rejects_privilege_escalation_and_invalid_inputs(self):
        with self.assertRaises(ValueError):
            parse_web_admin_access(
                {"role_preset": "custom", "features": ["system.manage"]}
            )
        with self.assertRaises(ValueError):
            parse_web_admin_access({"role_preset": "custom", "features": []})
        with self.assertRaises(ValueError):
            parse_web_admin_access({"role_preset": "unknown"})
        with self.assertRaises(ValueError):
            parse_web_admin_access(
                {
                    "role_preset": "site_operator",
                    "scope_mode": "scoped",
                    "device_addresses": ["not-an-ip"],
                }
            )
        with self.assertRaises(ValueError):
            parse_web_admin_access({"role_preset": "soc_viewer", "extra": 1})

    def test_syslog_search_respects_allowed_sources(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "events.sqlite3"
            conn = sqlite3.connect(db_path)
            conn.execute(
                "CREATE TABLE events (id INTEGER PRIMARY KEY, received INTEGER, source TEXT, facility INTEGER, severity INTEGER, message TEXT)"
            )
            conn.executemany(
                "INSERT INTO events (received, source, facility, severity, message) VALUES (?, ?, ?, ?, ?)",
                [
                    (1796000001, "192.0.2.10", 23, 5, "SW1 link up"),
                    (1796000002, "192.0.2.20", 23, 5, "SW2 link up"),
                    (1796000003, "192.0.2.30", 23, 5, "SW3 link up"),
                ],
            )
            conn.commit()
            conn.close()

            all_res = syslog_search("", path=db_path, profiles={})
            self.assertEqual(len(all_res["items"]), 3)

            scoped = syslog_search(
                "",
                path=db_path,
                profiles={},
                allowed_sources={"192.0.2.10", "192.0.2.30"},
            )
            self.assertEqual(
                {i["source"] for i in scoped["items"]}, {"192.0.2.10", "192.0.2.30"}
            )

            empty = syslog_search("", path=db_path, profiles={}, allowed_sources=set())
            self.assertEqual(empty["items"], [])

    def test_profile_serialization(self):
        gid = str(uuid4())
        prof = WebAdminProfile(
            role_preset="site_operator",
            features=frozenset({"network.view", "network.manage"}),
            scope_mode="scoped",
            device_group_ids=(gid,),
            device_addresses=("192.0.2.10",),
        )
        d = prof.to_dict()
        self.assertEqual(d["role_preset"], "site_operator")
        self.assertEqual(d["scope_mode"], "scoped")
        self.assertEqual(d["device_group_ids"], [gid])
        self.assertEqual(d["device_addresses"], ["192.0.2.10"])
        self.assertEqual(d["features"], ["network.manage", "network.view"])


if __name__ == "__main__":
    unittest.main()
