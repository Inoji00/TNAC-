"""Password-only Web administrators. Device groups are managed separately."""

import re
from uuid import UUID, uuid4

from argon2 import PasswordHasher
from psycopg.errors import UniqueViolation

from .password_policy import valid_new_password
from .password_timing import bounded_password_work
from .web_admin_rbac import (
    DEFAULT_SUPER_ADMIN,
    load_web_admin_profile,
    parse_web_admin_access,
)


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
        profile = load_web_admin_profile(connection, self.tenant, actor)
        if profile is None or not profile.is_super_admin:
            raise PermissionError("permission denied")

    def _validate_scope_refs(self, connection, profile):
        if not profile.is_scoped:
            return
        if profile.device_group_ids:
            gids = [UUID(g) for g in profile.device_group_ids]
            count = connection.execute(
                "SELECT count(*) FROM device_access_groups WHERE tenant_id=%s AND id = ANY(%s::uuid[])",
                (self.tenant, gids),
            ).fetchone()[0]
            if count != len(gids):
                raise ValueError("unknown device group in scope")
        if profile.device_addresses:
            addrs = list(profile.device_addresses)
            count = connection.execute(
                "SELECT count(*) FROM network_devices WHERE tenant_id=%s AND NOT deleted AND host(address) = ANY(%s::text[])",
                (self.tenant, addrs),
            ).fetchone()[0]
            if count != len(addrs):
                raise ValueError("unknown device in scope")

    def _upsert_access(self, connection, subject, profile):
        connection.execute(
            "INSERT INTO web_admin_access "
            "(tenant_id, user_id, role_preset, features, scope_mode, device_group_ids, device_addresses, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, now()) "
            "ON CONFLICT (tenant_id, user_id) DO UPDATE SET "
            "role_preset = EXCLUDED.role_preset, "
            "features = EXCLUDED.features, "
            "scope_mode = EXCLUDED.scope_mode, "
            "device_group_ids = EXCLUDED.device_group_ids, "
            "device_addresses = EXCLUDED.device_addresses, "
            "updated_at = now()",
            (
                self.tenant,
                subject,
                profile.role_preset,
                sorted(profile.features),
                profile.scope_mode,
                [UUID(g) for g in profile.device_group_ids],
                list(profile.device_addresses),
            ),
        )

    def members(self, actor):
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor, write=False)
            rows = conn.execute(
                "SELECT u.id, u.username, u.enabled, u.locked, COALESCE(w.installation, false), "
                "a.role_preset, a.features, a.scope_mode, a.device_group_ids, a.device_addresses, "
                "(w.user_id IS NULL) AS is_device_user "
                "FROM users u "
                "LEFT JOIN web_administrators w ON (w.tenant_id, w.user_id) = (u.tenant_id, u.id) "
                "LEFT JOIN web_admin_access a ON (a.tenant_id, a.user_id) = (u.tenant_id, u.id) "
                "WHERE u.tenant_id=%s AND NOT u.deleted "
                "  AND (w.user_id IS NOT NULL OR a.user_id IS NOT NULL) "
                "ORDER BY COALESCE(w.installation, false) DESC, (w.user_id IS NULL) ASC, u.username",
                (self.tenant,),
            ).fetchall()
            groups = conn.execute(
                "SELECT id, name FROM device_access_groups WHERE tenant_id=%s ORDER BY name",
                (self.tenant,),
            ).fetchall()
            devices = conn.execute(
                "SELECT host(address), name FROM network_devices "
                "WHERE tenant_id=%s AND NOT deleted ORDER BY name",
                (self.tenant,),
            ).fetchall()
        items = []
        for row in rows:
            user, name, enabled, locked, root = row[:5]
            if len(row) >= 10 and row[5] is not None:
                access = {
                    "role_preset": row[5],
                    "features": sorted(row[6] or ()),
                    "scope_mode": row[7],
                    "device_group_ids": [str(g) for g in (row[8] or ())],
                    "device_addresses": [str(ip) for ip in (row[9] or ())],
                }
            else:
                access = DEFAULT_SUPER_ADMIN.to_dict()
            items.append(
                dict(
                    id=str(user),
                    username=name,
                    enabled=enabled,
                    locked=locked,
                    installation=root,
                    device_user=bool(row[10]) if len(row) > 10 else False,
                    access=access,
                )
            )
        return {
            "items": items,
            "actor": str(actor),
            "available_groups": [
                {"id": str(g[0]), "name": g[1]} for g in groups if len(g) == 2
            ],
            "available_devices": [
                {"address": str(d[0]), "name": d[1]} for d in devices if len(d) == 2
            ],
        }

    @bounded_password_work
    def create(self, actor, username, password, access=None):
        if (
            not isinstance(username, str)
            or not re.fullmatch(r"[A-Za-z0-9_.@-]{1,64}", username)
            or not valid_new_password(password)
        ):
            raise ValueError("invalid credentials")
        profile = (
            parse_web_admin_access(access)
            if access is not None
            else DEFAULT_SUPER_ADMIN
        )
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor)
            self._validate_scope_refs(conn, profile)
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
            if access is not None:
                self._upsert_access(conn, subject, profile)
            self.record(conn, actor, subject, "web.admin.create", username)

    def update_access(self, actor, subject, access):
        profile = parse_web_admin_access(access)
        subject = UUID(str(subject))
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor)
            row = conn.execute(
                "SELECT COALESCE(w.installation, false), u.username FROM users u "
                "LEFT JOIN web_administrators w ON (w.tenant_id, w.user_id) = (u.tenant_id, u.id) "
                "LEFT JOIN web_admin_access a ON (a.tenant_id, a.user_id) = (u.tenant_id, u.id) "
                "WHERE u.tenant_id=%s AND u.id=%s AND NOT u.deleted "
                "  AND (w.user_id IS NOT NULL OR a.user_id IS NOT NULL) FOR UPDATE OF u",
                (self.tenant, subject),
            ).fetchone()
            if not row or subject == actor or row[0]:
                raise PermissionError("protected administrator")
            self._validate_scope_refs(conn, profile)
            self._upsert_access(conn, subject, profile)
            self.record(conn, actor, subject, "web.admin.access_update", row[1])

    def set_user_access(self, actor, subject, enabled, access=None):
        if type(enabled) is not bool:
            raise ValueError("enabled must be boolean")
        subject = UUID(str(subject))
        profile = (
            parse_web_admin_access(access)
            if enabled and access is not None
            else (
                parse_web_admin_access(
                    {"role_preset": "soc_viewer", "scope_mode": "all"}
                )
                if enabled
                else None
            )
        )
        with self.identities.pool.connection() as conn, conn.transaction():
            self.authorize(conn, actor)
            row = conn.execute(
                "SELECT COALESCE(w.installation, false), u.username, (w.user_id IS NOT NULL) "
                "FROM users u "
                "LEFT JOIN web_administrators w ON (w.tenant_id, w.user_id) = (u.tenant_id, u.id) "
                "WHERE u.tenant_id=%s AND u.id=%s AND NOT u.deleted FOR UPDATE OF u",
                (self.tenant, subject),
            ).fetchone()
            if not row or subject == actor or row[0] or row[2]:
                raise PermissionError("protected administrator")
            if enabled:
                self._validate_scope_refs(conn, profile)
                conn.execute(
                    "SELECT set_user_web_access(%s, %s, %s, true)",
                    (self.tenant, actor, subject),
                )
                self._upsert_access(conn, subject, profile)
                self.record(conn, actor, subject, "user.web_access.grant", row[1])
            else:
                conn.execute(
                    "SELECT set_user_web_access(%s, %s, %s, false)",
                    (self.tenant, actor, subject),
                )
                self.record(conn, actor, subject, "user.web_access.revoke", row[1])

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
