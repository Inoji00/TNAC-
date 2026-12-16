"""Unit tests for Switch Config Backup, secret redaction, diffing, and change detection."""

import unittest
from unittest.mock import MagicMock

from tacacs_appliance.config_backup import (
    MAX_SSH_CONFIG_BYTES,
    ConfigBackupService,
    HostKeyMismatchError,
    _safe_backup_error,
    compute_config_diff,
    config_sha256,
    host_key_matches,
    is_config_change_command,
    redact_switch_config,
    ssh_algorithms,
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

    def test_ssh_algorithms_disable_legacy_by_default(self):
        kex, ciphers = ssh_algorithms(False)
        self.assertNotIn("diffie-hellman-group1-sha1", kex)
        self.assertNotIn("aes256-cbc", ciphers)
        self.assertNotIn("aes128-cbc", ciphers)
        self.assertIn("curve25519-sha256", kex)
        self.assertIn("aes256-gcm@openssh.com", ciphers)

        legacy_kex, legacy_ciphers = ssh_algorithms(True)
        self.assertIn("diffie-hellman-group1-sha1", legacy_kex)
        self.assertIn("aes256-cbc", legacy_ciphers)

    def test_host_key_matches_tofu_and_rejects_mismatch_or_malformed(self):
        fp1 = "SHA256:" + "A" * 43
        fp2 = "SHA256:" + "B" * 43
        self.assertTrue(host_key_matches(None, fp1))
        self.assertTrue(host_key_matches(fp1, fp1))
        self.assertFalse(host_key_matches(fp1, fp2))
        self.assertFalse(host_key_matches(None, "not-a-fingerprint"))
        self.assertFalse(host_key_matches(fp1, ""))

    def test_host_key_reset_enforces_device_scope(self):
        registry = MagicMock()
        registry.tenant = "00000000-0000-0000-0000-000000000001"
        svc = ConfigBackupService(registry)
        with self.assertRaises(PermissionError):
            svc.get_host_key("192.0.2.10", allowed_addresses={"192.0.2.1"})
        with self.assertRaises(PermissionError):
            svc.reset_host_key(
                "192.0.2.10", actor="admin", allowed_addresses={"192.0.2.1"}
            )
        self.assertTrue(issubclass(HostKeyMismatchError, RuntimeError))

    def test_ssh_read_cap_and_safe_error_mapping(self):
        self.assertEqual(MAX_SSH_CONFIG_BYTES, 2 * 1024 * 1024)
        self.assertIn(
            "2 MiB safety limit",
            _safe_backup_error(
                RuntimeError("Switch configuration output exceeded 2 MiB limit")
            ),
        )
        self.assertEqual(
            _safe_backup_error(RuntimeError("internal unexpected banner leak")),
            "SSH backup failed",
        )

    def test_extended_secret_redaction_and_password_control_char_rejection(self):
        sample = "\n".join(
            [
                "set key ENC FG_SECRET_TOKEN",
                "key 6 CISCO_TYPE6_SECRET",
                "pre-shared-key address 192.0.2.9 IKE_PSK_VAL",
                "snmp-server host 192.0.2.8 version 2c SNMP_HOST_COMM",
                "snmp-server user ops g1 v3 auth sha AUTH_PASS priv aes 128 PRIV_PASS",
                "ntp authentication-key 1 md5 NTP_SECRET",
                "ip ospf message-digest-key 1 md5 OSPF_SECRET",
                "neighbor 192.0.2.7 password 7 BGP_SECRET",
            ]
        )
        redacted = redact_switch_config(sample)
        for secret in (
            "FG_SECRET_TOKEN",
            "CISCO_TYPE6_SECRET",
            "IKE_PSK_VAL",
            "SNMP_HOST_COMM",
            "AUTH_PASS",
            "PRIV_PASS",
            "NTP_SECRET",
            "OSPF_SECRET",
            "BGP_SECRET",
        ):
            self.assertNotIn(secret, redacted)
        self.assertIn("pre-shared-key address 192.0.2.9 <REDACTED>", redacted)
        self.assertIn("key 6 <REDACTED>", redacted)

        registry = MagicMock()
        registry.tenant = "00000000-0000-0000-0000-000000000001"
        svc = ConfigBackupService(registry)
        with self.assertRaises(ValueError):
            svc.save_settings("admin", {"enable_password": "pw\nconf t"})
        with self.assertRaises(ValueError):
            svc.save_settings("admin", {"ssh_password": "pw\r\n"})


if __name__ == "__main__":
    unittest.main()
