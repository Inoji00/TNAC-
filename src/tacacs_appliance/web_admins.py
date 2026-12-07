"""Password-only Web administrators. Device groups are managed separately."""

import re
from uuid import UUID, uuid4

from argon2 import PasswordHasher
from psycopg.errors import UniqueViolation

from .password_policy import valid_new_password
from .password_timing import bounded_password_work


class WebAdmins:
    def __init__(self, identities):
        self.identities = identities
        self.tenant = identities.tenant

    def authorize(self, connection, actor, *, write=True):
        if write:
            self.identities._authorize(connection, actor)
        else:
            connection.execute(
                "SELECT id FROM tenants WHERE id=%s FOR SHARE", (self.tenant,)
            )
            if not connection.execute(
                "SELECT 1 FROM users u JOIN admin_grants g "
                "ON g.user_id=u.id AND g.tenant_id=u.tenant_id "
                "WHERE u.tenant_id=%s AND u.id=%s AND u.enabled AND NOT u.locked "
                "AND g.permission='users.manage'",
                (self.tenant, actor),
            ).fetchone():
                raise PermissionError("permission denied")
        if not connection.execute(
            "SELECT 1 FROM web_administrators WHERE tenant_id=%s AND user_id=%s",
            (self.tenant, actor),
        ).fetchone():
            raise PermissionError("permission denied")

    def members(self, actor):
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor, write=False)
            rows = conn.execute(
                "SELECT u.id,u.username,u.enabled,u.locked,w.installation FROM web_administrators w "
                "JOIN users u ON (u.tenant_id,u.id)=(w.tenant_id,w.user_id) "
                "WHERE w.tenant_id=%s ORDER BY w.installation DESC,u.username",
                (self.tenant,),
            ).fetchall()
        return {
            "items": [
                dict(
                    id=str(user),
                    username=name,
                    enabled=enabled,
                    locked=locked,
                    installation=root,
                )
                for user, name, enabled, locked, root in rows
            ],
            "actor": str(actor),
        }

    @bounded_password_work
    def create(self, actor, username, password):
        if (
            not isinstance(username, str)
            or not re.fullmatch(r"[A-Za-z0-9_.@-]{1,64}", username)
            or not valid_new_password(password)
        ):
            raise ValueError("invalid credentials")
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor)
            subject = uuid4()
            try:
                conn.execute(
                    "SELECT add_web_administrator(%s,%s,%s,%s,%s)",
                    (
                        self.tenant,
                        actor,
                        subject,
                        username,
                        PasswordHasher().hash(password),
                    ),
                )
            except UniqueViolation as exc:
                raise ValueError("username unavailable") from exc
            self.record(conn, actor, subject, "web.admin.create", username)

    def change(self, actor, subject, operation):
        if operation not in ("enable", "disable", "unlock"):
            raise ValueError("invalid operation")
        subject = UUID(subject)
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor)
            row = conn.execute(
                "SELECT w.installation,u.username FROM web_administrators w "
                "JOIN users u ON (u.tenant_id,u.id)=(w.tenant_id,w.user_id) "
                "WHERE w.tenant_id=%s AND w.user_id=%s FOR UPDATE OF u",
                (self.tenant, subject),
            ).fetchone()
            # A second signed-in administrator must perform every disable.
            # Only the local recovery CLI can reactivate the installation identity.
            if not row or subject == actor or (row[0] and operation != "disable"):
                raise PermissionError("protected administrator")
            if operation == "unlock":
                conn.execute(
                    "UPDATE users SET locked=false,failed_logins=0 WHERE tenant_id=%s AND id=%s",
                    (self.tenant, subject),
                )
            else:
                conn.execute(
                    "UPDATE users SET enabled=%s WHERE tenant_id=%s AND id=%s",
                    (operation == "enable", self.tenant, subject),
                )
            self.record(conn, actor, subject, "web.admin." + operation, row[1])

    def record(self, conn, actor, subject, action, target_name):
        self.identities.audit(
            conn,
            actor=str(actor),
            source="admin-web",
            action=action,
            target=str(subject),
            result="success",
            security_context={"target_name": target_name},
        )
