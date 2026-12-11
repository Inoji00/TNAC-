"""Unit tests for Switch Config Backup, secret redaction, diffing, and change detection."""

import unittest

from tacacs_appliance.config_backup import (
    compute_config_diff,
    config_sha256,
    is_config_change_command,
    redact_switch_config,
)


class ConfigBackupUnitTests(unittest.TestCase):
    def test_redacts_cisco_and_fortigate_secrets(self):
        sample = "\n".join(
            [
                "hostname SW-07",
                "enable secret 5 $1$abc$SUPERSECRET",
                "username admin privilege 15 secret 9 $9$xyz$TOPSECRET",
                "tacacs-server host 172.20.172.151 key 7 0822455D0A16",
                "snmp-server community private-ro RO",
                "    set password ENC SH2abcdef123456",
                "interface GigabitEthernet1/0/1",
                " description Uplink",
            ]
        )
        redacted = redact_switch_config(sample)
        self.assertNotIn("SUPERSECRET", redacted)
        self.assertNotIn("TOPSECRET", redacted)
        self.assertNotIn("0822455D0A16", redacted)
        self.assertNotIn("private-ro", redacted)
        self.assertNotIn("SH2abcdef123456", redacted)
        self.assertIn("hostname SW-07", redacted)
        self.assertIn("description Uplink", redacted)
        self.assertGreaterEqual(redacted.count("<REDACTED>"), 5)

    def test_normalize_hash_ignores_volatile_cisco_headers(self):
        cfg1 = (
            "Current configuration : 4120 bytes\n"
            "! Last configuration change at 10:00:01 UTC Thu Dec 10 2026\n"
            "hostname SW-07\n"
            "interface Vlan1\n"
        )
        cfg2 = (
            "Current configuration : 4124 bytes\n"
            "! Last configuration change at 14:30:22 UTC Thu Dec 10 2026\n"
            "hostname SW-07\n"
            "interface Vlan1\n"
        )
        self.assertEqual(config_sha256(cfg1), config_sha256(cfg2))

    def test_compute_config_diff_counts_and_rows(self):
        old = "hostname SW-07\ninterface Gi1/0/1\n switchport access vlan 10\n"
        new = "hostname SW-07\ninterface Gi1/0/1\n switchport access vlan 20\n spanning-tree portfast\n"
        diff = compute_config_diff(old, new)
        self.assertEqual(diff["lines_removed"], 1)
        self.assertEqual(diff["lines_added"], 2)
        types = [r["type"] for r in diff["rows"]]
        self.assertIn("del", types)
        self.assertIn("add", types)
        self.assertIn("hunk", types)

    def test_detects_config_change_accounting_commands(self):
        self.assertTrue(is_config_change_command(["cmd=write", "cmd-arg=memory"]))
        self.assertTrue(is_config_change_command(["cmd=configure", "cmd-arg=terminal"]))
        self.assertTrue(
            is_config_change_command(
                ["cmd=copy", "cmd-arg=running-config", "cmd-arg=startup-config"]
            )
        )
        self.assertFalse(
            is_config_change_command(["cmd=show", "cmd-arg=running-config"])
        )
        self.assertFalse(is_config_change_command(["cmd=show", "cmd-arg=version"]))


if __name__ == "__main__":
    unittest.main()
