import unittest
from contextlib import nullcontext
from unittest.mock import Mock
from uuid import UUID, uuid4

from psycopg.errors import UniqueViolation

from tacacs_appliance.web_admins import WebAdmins


class WebAdminsTests(unittest.TestCase):
    def setUp(self):
        self.tenant = uuid4()
        self.actor = uuid4()
        self.other = uuid4()
        self.conn = Mock()
        self.conn.transaction.side_effect = lambda: nullcontext()
        self.pool = Mock()
        self.pool.connection.side_effect = lambda: nullcontext(self.conn)
        self.identities = Mock()
        self.identities.tenant = self.tenant
        self.identities.pool = self.pool
        self.admins = WebAdmins(self.identities)

    def test_members_uses_read_transaction_and_share_lock(self):
        self.conn.execute.return_value.fetchone.side_effect = [(1,), (1,), (1,)]
        self.conn.execute.return_value.fetchall.return_value = [
            (self.actor, "root-admin", True, False, True),
            (self.other, "sec-admin", True, True, False),
        ]
        result = self.admins.members(self.actor)
        self.conn.transaction.assert_called_once_with()
        self.identities._authorize.assert_not_called()
        first_sql = self.conn.execute.call_args_list[0].args[0]
        self.assertIn("FOR SHARE", first_sql)
        self.assertEqual(result["actor"], str(self.actor))
        self.assertEqual(len(result["items"]), 2)
        self.assertTrue(result["items"][0]["installation"])

    def test_create_enforces_password_policy_and_records_target_name(self):
        for bad_user, bad_pass in (("bad space", "Valid-Pass-123!"), ("valid", "weak")):
            with self.assertRaises(ValueError):
                self.admins.create(self.actor, bad_user, bad_pass)
        self.pool.connection.assert_not_called()

        self.conn.execute.return_value.fetchone.return_value = (1,)
        self.admins.create(self.actor, "co-admin", "Valid-Pass-123!")
        self.identities._authorize.assert_called_once_with(self.conn, self.actor)
        self.identities.audit.assert_called_once()
        kwargs = self.identities.audit.call_args.kwargs
        self.assertEqual(kwargs["action"], "web.admin.create")
        self.assertEqual(kwargs["security_context"], {"target_name": "co-admin"})
        UUID(kwargs["target"])

    def test_create_translates_duplicate_username_to_value_error(self):
        def execute(sql, params=()):
            if "add_web_administrator" in sql:
                raise UniqueViolation()
            row = Mock()
            row.fetchone.return_value = (1,)
            return row

        self.conn.execute.side_effect = execute
        with self.assertRaises(ValueError):
            self.admins.create(self.actor, "duplicate", "Valid-Pass-123!")
        self.identities.audit.assert_not_called()

    def test_change_protects_self_and_installation_recovery_rules(self):
        for op in ("delete", "promote", ""):
            with self.assertRaises(ValueError):
                self.admins.change(self.actor, str(self.other), op)

        # Self-modification is always forbidden even when row exists.
        self.conn.execute.return_value.fetchone.side_effect = [
            (1,),
            (False, "self-user"),
        ]
        with self.assertRaises(PermissionError):
            self.admins.change(self.actor, str(self.actor), "disable")

        # Installation admin cannot be enabled or unlocked via Web UI.
        for op in ("enable", "unlock"):
            self.conn.execute.return_value.fetchone.side_effect = [
                (1,),
                (True, "install-admin"),
            ]
            with self.assertRaises(PermissionError):
                self.admins.change(self.actor, str(self.other), op)

        # Secondary admin can disable installation admin; target_name is audited.
        self.conn.execute.return_value.fetchone.side_effect = [
            (1,),
            (True, "install-admin"),
        ]
        self.admins.change(self.actor, str(self.other), "disable")
        kwargs = self.identities.audit.call_args.kwargs
        self.assertEqual(kwargs["action"], "web.admin.disable")
        self.assertEqual(kwargs["security_context"], {"target_name": "install-admin"})
