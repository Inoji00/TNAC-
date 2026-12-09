"""Device Access Groups: shared encrypted TACACS+ key and EXEC mappings per device group."""

import hashlib
import hmac
import ipaddress
import os
import re
from uuid import UUID, uuid4

from cryptography.exceptions import InvalidTag
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from .device_access import validate_mappings
from .device_console_scope import load_scope
from .device_groups import description, identifier


def _group_name(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[A-Za-z0-9 _.:/()-]{1,64}", value.strip()
    ):
        raise ValueError("invalid access group name")
    return value.strip()


def _valid_secret(value):
    if not isinstance(value, str):
        raise ValueError("invalid secret")
    if value and (
        not 14 <= len(value) <= 128 or any(not 33 <= ord(c) <= 126 for c in value)
    ):
        raise ValueError("secret requires 14-128 printable non-space ASCII characters")
    return value


class DeviceAccessGroups:
    def __init__(self, registry):
        self.registry = registry
        self.pool = registry.pool
        self.tenant = registry.tenant
        self.cipher = registry.cipher
        self._fingerprint_key = registry._fingerprint_key

    def _aad(self, group_id):
        return f"{self.tenant}:group:{group_id}".encode("ascii")

    def list(self, actor=None):
        with self.pool.connection() as connection:
            restricted = (
                actor is not None
                and load_scope(connection, self.tenant, actor) is not None
            )
            groups = connection.execute(
                "SELECT id,name,description,access_mappings,updated_at "
                "FROM device_access_groups WHERE tenant_id=%s ORDER BY name,id",
                (self.tenant,),
            ).fetchall()
            members = connection.execute(
                "SELECT access_group_id,host(address),name,enabled,secret_cipher IS NOT NULL "
                "FROM network_devices WHERE tenant_id=%s AND NOT deleted AND access_group_id IS NOT NULL "
                "ORDER BY address",
                (self.tenant,),
            ).fetchall()
        by_group = {}
        for gid, addr, dname, enabled, has_secret in members:
            by_group.setdefault(str(gid), []).append(
                dict(
                    address=addr,
                    name=dname,
                    enabled=bool(enabled),
                    has_own_secret=bool(has_secret),
                )
            )
        return {
            "read_only": restricted,
            "groups": [
                dict(
                    id=str(r[0]),
                    name=r[1],
                    description=r[2],
                    access_mappings=r[3],
                    updated_at=r[4].isoformat() if r[4] else None,
                    devices=by_group.get(str(r[0]), []),
                )
                for r in groups
            ],
        }

    def save(self, actor, payload, audit):
        if not isinstance(payload, dict):
            raise ValueError("invalid access group")
        operation = payload.get("operation")
        if operation not in (
            "save",
            "delete",
            "add_device",
            "remove_device",
            "reveal",
        ):
            raise ValueError("invalid access group operation")

        with self.pool.connection() as connection, connection.transaction():
            connection.execute(
                "SELECT id FROM tenants WHERE id=%s FOR UPDATE", (self.tenant,)
            )
            if not connection.execute(
                "SELECT 1 FROM users u JOIN admin_grants g "
                "ON g.user_id=u.id AND g.tenant_id=u.tenant_id "
                "WHERE u.tenant_id=%s AND u.id=%s AND u.enabled AND NOT u.locked "
                "AND g.permission='devices.manage'",
                (self.tenant, UUID(actor)),
            ).fetchone():
                raise PermissionError("permission denied")
            if load_scope(connection, self.tenant, actor) is not None:
                raise PermissionError("permission denied")

            if operation == "reveal":
                if set(payload) != {"operation", "id", "password"}:
                    raise ValueError("invalid reveal request")
                group_id = identifier(payload["id"])
                password = payload["password"]
                if not isinstance(password, str) or not 1 <= len(password) <= 1024:
                    raise PermissionError("password verification required")
                from .admin_password import verify_current_password

                if (
                    verify_current_password(connection, self.tenant, actor, password)
                    is not True
                ):
                    raise PermissionError("password verification unavailable")
                row = connection.execute(
                    "SELECT name,secret_cipher FROM device_access_groups "
                    "WHERE tenant_id=%s AND id=%s",
                    (self.tenant, group_id),
                ).fetchone()
                if not row:
                    raise ValueError("access group unavailable")
                raw = bytes(row[1])
                try:
                    secret = self.cipher.decrypt(
                        raw[:12], raw[12:], self._aad(group_id)
                    ).decode("ascii")
                except (InvalidTag, ValueError):
                    raise ValueError("access group secret unavailable") from None
                audit(
                    connection,
                    actor=str(actor),
                    source="admin-devices",
                    action="device.access_group.secret.reveal",
                    target=str(group_id),
                    result="success",
                    security_context={"target_name": row[0]},
                )
                return {"secret": secret}

            if operation == "delete":
                if set(payload) != {"operation", "id"}:
                    raise ValueError("invalid delete request")
                group_id = identifier(payload["id"])
                row = connection.execute(
                    "SELECT name FROM device_access_groups WHERE tenant_id=%s AND id=%s",
                    (self.tenant, group_id),
                ).fetchone()
                if not row:
                    raise ValueError("access group not found")
                if connection.execute(
                    "SELECT 1 FROM network_devices WHERE tenant_id=%s AND access_group_id=%s AND NOT deleted",
                    (self.tenant, group_id),
                ).fetchone():
                    raise ValueError("remove all devices before deleting group")
                connection.execute(
                    "UPDATE network_devices SET access_group_id=NULL "
                    "WHERE tenant_id=%s AND access_group_id=%s AND deleted",
                    (self.tenant, group_id),
                )
                connection.execute(
                    "DELETE FROM device_access_groups WHERE tenant_id=%s AND id=%s",
                    (self.tenant, group_id),
                )
                audit(
                    connection,
                    actor=str(actor),
                    source="admin-devices",
                    action="device.access_group.delete",
                    target=str(group_id),
                    result="success",
                    security_context={"target_name": row[0]},
                )
                return {"status": "ok"}

            if operation in ("add_device", "remove_device"):
                if set(payload) != {"operation", "id", "address"}:
                    raise ValueError("invalid device assignment")
                group_id = identifier(payload["id"])
                address = str(ipaddress.IPv4Address(payload["address"]))
                group_row = connection.execute(
                    "SELECT name FROM device_access_groups WHERE tenant_id=%s AND id=%s",
                    (self.tenant, group_id),
                ).fetchone()
                if not group_row:
                    raise ValueError("access group not found")
                dev = connection.execute(
                    "SELECT name,secret_cipher IS NOT NULL FROM network_devices "
                    "WHERE tenant_id=%s AND address=%s AND NOT deleted",
                    (self.tenant, address),
                ).fetchone()
                if not dev:
                    raise ValueError("device not found")
                if operation == "add_device":
                    connection.execute(
                        "UPDATE network_devices SET access_group_id=%s,updated_at=now(),revision=revision+1 "
                        "WHERE tenant_id=%s AND address=%s AND NOT deleted",
                        (group_id, self.tenant, address),
                    )
                    action = "device.access_group.assign"
                else:
                    connection.execute(
                        "UPDATE network_devices SET access_group_id=NULL,updated_at=now(),revision=revision+1 "
                        "WHERE tenant_id=%s AND address=%s AND access_group_id=%s AND NOT deleted",
                        (self.tenant, address, group_id),
                    )
                    action = "device.access_group.unassign"
                audit(
                    connection,
                    actor=str(actor),
                    source="admin-devices",
                    action=action,
                    target=address,
                    result="success",
                    security_context={
                        "target_name": dev[0],
                        "group_name": group_row[0],
                    },
                )
                return {"status": "ok", "has_own_secret": bool(dev[1])}

            # operation == "save"
            allowed_keys = {
                "operation",
                "id",
                "name",
                "description",
                "secret",
                "access_mappings",
            }
            if not (allowed_keys <= set(payload)) or set(payload) - allowed_keys - {
                "device_addresses"
            }:
                raise ValueError("invalid access group schema")
            sync_devices = "device_addresses" in payload
            target_addresses = None
            if sync_devices:
                raw_addrs = payload["device_addresses"]
                if not isinstance(raw_addrs, list) or len(raw_addrs) > 4096:
                    raise ValueError("invalid device list")
                target_addresses = []
                seen_addrs = set()
                for addr in raw_addrs:
                    norm = str(ipaddress.IPv4Address(addr))
                    if norm not in seen_addrs:
                        seen_addrs.add(norm)
                        target_addresses.append(norm)
            group_id = uuid4() if payload["id"] is None else identifier(payload["id"])
            name = _group_name(payload["name"])
            desc = description(payload["description"])
            secret = _valid_secret(payload["secret"])
            mappings = validate_mappings(payload["access_mappings"])
            for mapping in mappings:
                if (
                    connection.execute(
                        "SELECT 1 FROM identity_groups WHERE tenant_id=%s AND name=%s",
                        (self.tenant, mapping["group"]),
                    ).fetchone()
                    is None
                ):
                    raise ValueError("identity group does not exist")

            previous = connection.execute(
                "SELECT secret_cipher,secret_fingerprint FROM device_access_groups "
                "WHERE tenant_id=%s AND id=%s",
                (self.tenant, group_id),
            ).fetchone()
            if not secret and previous is None:
                raise ValueError("new access group requires secret")
            if secret:
                nonce = os.urandom(12)
                encrypted = nonce + self.cipher.encrypt(
                    nonce, secret.encode("ascii"), self._aad(group_id)
                )
                fingerprint = hmac.new(
                    self._fingerprint_key,
                    b"device-secret-fingerprint\0" + secret.encode("ascii"),
                    hashlib.sha256,
                ).digest()
            else:
                encrypted, fingerprint = bytes(previous[0]), bytes(previous[1])

            try:
                if previous is None:
                    connection.execute(
                        "INSERT INTO device_access_groups"
                        "(id,tenant_id,name,description,secret_cipher,secret_fingerprint,access_mappings) "
                        "VALUES (%s,%s,%s,%s,%s,%s,%s)",
                        (
                            group_id,
                            self.tenant,
                            name,
                            desc,
                            encrypted,
                            fingerprint,
                            Jsonb(mappings),
                        ),
                    )
                    action = "device.access_group.create"
                else:
                    connection.execute(
                        "UPDATE device_access_groups "
                        "SET name=%s,description=%s,secret_cipher=%s,secret_fingerprint=%s,"
                        "access_mappings=%s,updated_at=now() "
                        "WHERE tenant_id=%s AND id=%s",
                        (
                            name,
                            desc,
                            encrypted,
                            fingerprint,
                            Jsonb(mappings),
                            self.tenant,
                            group_id,
                        ),
                    )
                    action = "device.access_group.update"
            except UniqueViolation as exc:
                raise ValueError("access group name already exists") from exc

            if sync_devices:
                if target_addresses:
                    existing_count = connection.execute(
                        "SELECT count(*) FROM network_devices "
                        "WHERE tenant_id=%s AND NOT deleted AND host(address)=ANY(%s)",
                        (self.tenant, target_addresses),
                    ).fetchone()[0]
                    if existing_count != len(target_addresses):
                        raise ValueError("device not found")
                    connection.execute(
                        "UPDATE network_devices SET access_group_id=NULL,updated_at=now(),revision=revision+1 "
                        "WHERE tenant_id=%s AND NOT deleted AND access_group_id=%s AND NOT (host(address)=ANY(%s))",
                        (self.tenant, group_id, target_addresses),
                    )
                    connection.execute(
                        "UPDATE network_devices SET access_group_id=%s,updated_at=now(),revision=revision+1 "
                        "WHERE tenant_id=%s AND NOT deleted AND host(address)=ANY(%s) "
                        "AND (access_group_id IS DISTINCT FROM %s)",
                        (group_id, self.tenant, target_addresses, group_id),
                    )
                else:
                    connection.execute(
                        "UPDATE network_devices SET access_group_id=NULL,updated_at=now(),revision=revision+1 "
                        "WHERE tenant_id=%s AND NOT deleted AND access_group_id=%s",
                        (self.tenant, group_id),
                    )

            audit(
                connection,
                actor=str(actor),
                source="admin-devices",
                action=action,
                target=str(group_id),
                result="success",
                security_context={
                    "target_name": name,
                    "secret_changed": bool(secret),
                },
            )
            return {"status": "ok", "id": str(group_id)}
