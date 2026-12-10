"""Granular feature RBAC and device-scope enforcement for Web administrators."""

from __future__ import annotations

from dataclasses import dataclass
import ipaddress
from uuid import UUID

ALL_FEATURES = (
    "overview.view",
    "network.view",
    "network.manage",
    "identity.view",
    "identity.manage",
    "device_access.view",
    "device_access.manage",
    "logs.aaa.view",
    "logs.syslog.view",
    "logs.audit.view",
    "system.manage",
)
VALID_FEATURES = frozenset(ALL_FEATURES)

ROLE_PRESETS: dict[str, tuple[str, ...]] = {
    "super_admin": ALL_FEATURES,
    "site_operator": (
        "overview.view",
        "network.view",
        "network.manage",
        "logs.aaa.view",
        "logs.syslog.view",
    ),
    "soc_viewer": (
        "overview.view",
        "network.view",
        "identity.view",
        "device_access.view",
        "logs.aaa.view",
        "logs.syslog.view",
        "logs.audit.view",
    ),
    "user_helpdesk": (
        "identity.view",
        "identity.manage",
    ),
}
VALID_PRESETS = frozenset((*ROLE_PRESETS.keys(), "custom"))
VALID_SCOPE_MODES = frozenset({"all", "scoped"})
MAX_SCOPED_ITEMS = 512


@dataclass(frozen=True, slots=True)
class WebAdminProfile:
    role_preset: str
    features: frozenset[str]
    scope_mode: str
    device_group_ids: tuple[str, ...]
    device_addresses: tuple[str, ...]

    @property
    def is_super_admin(self) -> bool:
        return "system.manage" in self.features

    @property
    def is_scoped(self) -> bool:
        return self.scope_mode == "scoped"

    def has(self, *required: str) -> bool:
        return any(feature in self.features for feature in required)

    def to_dict(self) -> dict:
        return {
            "role_preset": self.role_preset,
            "features": sorted(self.features),
            "scope_mode": self.scope_mode,
            "device_group_ids": list(self.device_group_ids),
            "device_addresses": list(self.device_addresses),
        }


DEFAULT_SUPER_ADMIN = WebAdminProfile(
    role_preset="super_admin",
    features=frozenset(ALL_FEATURES),
    scope_mode="all",
    device_group_ids=(),
    device_addresses=(),
)


def _normalize_uuid_list(values, field_name: str) -> tuple[str, ...]:
    if not isinstance(values, list) or len(values) > MAX_SCOPED_ITEMS:
        raise ValueError(f"invalid {field_name}")
    seen: list[str] = []
    seen_set: set[str] = set()
    for item in values:
        if not isinstance(item, str):
            raise ValueError(f"invalid {field_name}")
        normalized = str(UUID(item))
        if normalized not in seen_set:
            seen_set.add(normalized)
            seen.append(normalized)
    return tuple(seen)


def _normalize_ipv4_list(values, field_name: str) -> tuple[str, ...]:
    if not isinstance(values, list) or len(values) > MAX_SCOPED_ITEMS:
        raise ValueError(f"invalid {field_name}")
    seen: list[str] = []
    seen_set: set[str] = set()
    for item in values:
        if not isinstance(item, str):
            raise ValueError(f"invalid {field_name}")
        normalized = str(ipaddress.IPv4Address(item.strip()))
        if normalized not in seen_set:
            seen_set.add(normalized)
            seen.append(normalized)
    return tuple(seen)


def parse_web_admin_access(payload: dict) -> WebAdminProfile:
    """Validate and normalize a Web administrator role & device scope payload."""
    if not isinstance(payload, dict):
        raise ValueError("invalid access profile")
    allowed_keys = {
        "role_preset",
        "features",
        "scope_mode",
        "device_group_ids",
        "device_addresses",
    }
    if not set(payload) <= allowed_keys:
        raise ValueError("unexpected access fields")

    role_preset = payload.get("role_preset", "super_admin")
    if not isinstance(role_preset, str) or role_preset not in VALID_PRESETS:
        raise ValueError("invalid role preset")

    if role_preset == "super_admin":
        features_set = set(ALL_FEATURES)
    elif role_preset == "custom":
        raw_features = payload.get("features")
        if (
            not isinstance(raw_features, list)
            or not raw_features
            or any(
                not isinstance(f, str) or f not in VALID_FEATURES for f in raw_features
            )
        ):
            raise ValueError("invalid features")
        features_set = set(raw_features)
    else:
        if "features" in payload:
            raw_features = payload["features"]
            if (
                not isinstance(raw_features, list)
                or not raw_features
                or any(
                    not isinstance(f, str) or f not in VALID_FEATURES
                    for f in raw_features
                )
            ):
                raise ValueError("invalid features")
            features_set = set(raw_features)
        else:
            features_set = set(ROLE_PRESETS[role_preset])

    for prefix in ("network", "identity", "device_access"):
        if f"{prefix}.manage" in features_set:
            features_set.add(f"{prefix}.view")

    if "system.manage" in features_set and role_preset != "super_admin":
        raise ValueError("system.manage requires super_admin preset")

    scope_mode = payload.get("scope_mode", "all")
    if not isinstance(scope_mode, str) or scope_mode not in VALID_SCOPE_MODES:
        raise ValueError("invalid scope mode")

    if role_preset == "super_admin":
        scope_mode = "all"

    if scope_mode == "all":
        group_ids: tuple[str, ...] = ()
        device_addresses: tuple[str, ...] = ()
    else:
        group_ids = _normalize_uuid_list(
            payload.get("device_group_ids", []), "device_group_ids"
        )
        device_addresses = _normalize_ipv4_list(
            payload.get("device_addresses", []), "device_addresses"
        )

    return WebAdminProfile(
        role_preset=role_preset,
        features=frozenset(features_set),
        scope_mode=scope_mode,
        device_group_ids=group_ids,
        device_addresses=device_addresses,
    )


def load_web_admin_profile(
    connection, tenant: UUID, user_id: UUID
) -> WebAdminProfile | None:
    """Load the live access profile for a Web administrator or Web-enabled user."""
    row = connection.execute(
        "SELECT a.role_preset, a.features, a.scope_mode, a.device_group_ids, a.device_addresses, "
        "       (w.user_id IS NOT NULL) "
        "FROM users u "
        "LEFT JOIN web_administrators w "
        "  ON w.tenant_id = u.tenant_id AND w.user_id = u.id "
        "LEFT JOIN web_admin_access a "
        "  ON a.tenant_id = u.tenant_id AND a.user_id = u.id "
        "WHERE u.tenant_id = %s AND u.id = %s AND NOT u.deleted "
        "  AND (w.user_id IS NOT NULL OR a.user_id IS NOT NULL)",
        (tenant, user_id),
    ).fetchone()
    if row is None:
        return None
    if len(row) < 5 or row[0] is None:
        return DEFAULT_SUPER_ADMIN
    return WebAdminProfile(
        role_preset=row[0],
        features=frozenset(row[1] or ()),
        scope_mode=row[2],
        device_group_ids=tuple(str(g) for g in (row[3] or ())),
        device_addresses=tuple(str(ip) for ip in (row[4] or ())),
    )


def resolve_scoped_devices(
    connection, tenant: UUID, profile: WebAdminProfile
) -> set[str]:
    """Resolve allowed device IPv4 addresses for a scoped profile."""
    if not profile.is_scoped:
        return set()
    if not profile.device_group_ids and not profile.device_addresses:
        return set()
    rows = connection.execute(
        "SELECT host(d.address) "
        "FROM network_devices d "
        "WHERE d.tenant_id = %s AND NOT d.deleted AND ("
        "  host(d.address) = ANY(%s::text[]) "
        "  OR d.access_group_id = ANY(%s::uuid[])"
        ")",
        (
            tenant,
            list(profile.device_addresses),
            [UUID(g) for g in profile.device_group_ids],
        ),
    ).fetchall()
    return {str(r[0]) for r in rows}


class WebAdminRbac:
    """Pool-backed helper for enforcing WebAdminProfile in AdminApi."""

    def __init__(self, pool, tenant_id: str):
        self._pool = pool
        self._tenant = UUID(str(tenant_id))

    def profile(self, user_id: str) -> WebAdminProfile | None:
        try:
            uid = UUID(str(user_id))
        except ValueError:
            return None
        with self._pool.connection() as conn:
            return load_web_admin_profile(conn, self._tenant, uid)

    def resolved_scope(
        self, user_id: str
    ) -> tuple[WebAdminProfile | None, set[str] | None]:
        """Return (profile, allowed_ips_or_None)."""
        try:
            uid = UUID(str(user_id))
        except ValueError:
            return None, None
        with self._pool.connection() as conn:
            prof = load_web_admin_profile(conn, self._tenant, uid)
            if prof is None or not prof.is_scoped:
                return prof, None
            dev_ips = resolve_scoped_devices(conn, self._tenant, prof)
            return prof, dev_ips
