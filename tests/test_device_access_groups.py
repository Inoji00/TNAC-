import os
import unittest
from contextlib import nullcontext
from unittest.mock import Mock
from uuid import uuid4

from tacacs_appliance.device_access import resolve_assignment
from tacacs_appliance.device_registry import DeviceRegistry
from tacacs_appliance.secrets import SecretNotFoundError


class DeviceAccessGroupsTests(unittest.TestCase):
    def test_resolve_assignment_falls_back_to_group_and_honors_device_override(self):
        group_map = [
            {"group": "super-admin", "privilege": 15, "mode": "policy"},
            {"group": "read-only", "privilege": 1, "mode": "read_only"},
        ]
        # Device inherits group mappings when per-device mappings are empty.
        self.assertEqual(
            resolve_assignment({"super-admin"}, [], group_map), (15, "policy")
        )
        self.assertEqual(
            resolve_assignment({"read-only"}, [], group_map), (1, "read_only")
        )
        # Per-device override takes priority over group mapping.
        self.assertEqual(
            resolve_assignment(
                {"super-admin"},
                [{"group": "super-admin", "privilege": 7, "mode": "policy"}],
                group_map,
            ),
            (7, "policy"),
        )
        # Conflict between user's groups fails closed.
        self.assertIsNone(
            resolve_assignment({"super-admin", "read-only"}, [], group_map)
        )

    def test_device_registry_resolves_group_secret_when_device_secret_is_null(self):
        tenant = str(uuid4())
        group_id = uuid4()
        key = os.urandom(32)
        conn = Mock()
        pool = Mock()
        pool.connection.side_effect = lambda: nullcontext(conn)
        registry = DeviceRegistry(pool, tenant, key)

        nonce = os.urandom(12)
        aad = f"{tenant}:group:{group_id}".encode("ascii")
        group_secret = b"GroupSharedKey-2026!"
        cipher_blob = nonce + registry.cipher.encrypt(nonce, group_secret, aad)

        conn.execute.return_value.fetchone.return_value = (
            True,
            None,
            group_id,
            cipher_blob,
        )
        self.assertEqual(registry.resolve("192.0.2.10"), group_secret)

        # If both device secret and group secret are missing -> fail closed.
        conn.execute.return_value.fetchone.return_value = (True, None, None, None)
        with self.assertRaises(SecretNotFoundError):
            registry.resolve("192.0.2.10")
