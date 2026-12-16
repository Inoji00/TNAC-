"""HTTPS-only WSGI administration boundary with session-bound CSRF.

Password/TOTP is the default. Explicit password-only configuration may use
password-only ephemeral sessions; TLS and CSRF remain enforced.
"""

import hashlib
import hmac
import ipaddress
import json
import logging
import re
from .rate_limit import SourceRateLimiter
from .web_audit_network import audit_ip
from http.cookies import SimpleCookie, CookieError
from urllib.parse import parse_qs

COOKIE_NAME = "__Host-tacacs_session"
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}\Z")


def lan_admin_origin(address, domain=None):
    if address is None:
        if domain is not None:
            raise ValueError("administration DNS requires a LAN binding")
        return None
    ip = ipaddress.IPv4Address(address)
    if (
        ip.is_loopback
        or ip.is_unspecified
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_link_local
    ):
        raise ValueError("unicast administration IPv4 required")
    if domain is not None:
        from .admin_endpoint import admin_domain

        return f"https://{admin_domain(domain)}:8443"
    return f"https://{ip}:8443"


def _read_body(environ, limit):
    length = int(environ.get("CONTENT_LENGTH", ""))
    if not 1 <= length <= limit:
        raise ValueError("invalid body size")
    raw = environ["wsgi.input"].read(length)
    if len(raw) != length:
        raise ValueError("incomplete body")
    return raw


def _unique_json_fields(pairs):
    fields = {}
    for key, value in pairs:
        if key in fields:
            raise ValueError("duplicate field")
        fields[key] = value
    return fields


def _read_json(environ, limit):
    return json.loads(_read_body(environ, limit), object_pairs_hook=_unique_json_fields)


class AdminApi:
    def __init__(
        self,
        sessions,
        permissions,
        csrf_key: bytes,
        origin: str,
        *,
        login=None,
        policies=None,
        audit=None,
        simulation=None,
        password_only=False,
        password_change=None,
        inventory=None,
        identities=None,
        devices=None,
        device_audit=None,
        accounting=None,
        deployment=None,
        lan_ip=None,
        dashboard=None,
        logs=None,
        device_operator=None,
        lan_domain=None,
        web_audit=None,
        alerts=None,
        compliance_reports=None,
        web_rbac=None,
        config_backups=None,
    ):
        from urllib.parse import urlsplit

        url = urlsplit(origin)
        if (
            url.scheme != "https"
            or not url.hostname
            or url.username
            or url.password
            or url.path
            or url.query
            or url.fragment
        ):
            raise ValueError("canonical HTTPS origin required")
        if len(csrf_key) < 32:
            raise ValueError("CSRF key must be at least 32 bytes")
        self._sessions, self._permissions = sessions, permissions
        self._device_operator = device_operator
        self._web_rbac = web_rbac
        self._config_backups = config_backups
        if type(password_only) is not bool or (
            password_only
            and origin
            not in ("https://localhost:8443", lan_admin_origin(lan_ip, lan_domain))
        ):
            raise ValueError(
                "password-only mode requires a configured administration origin"
            )
        self.password_only = password_only
        self._key, self._origin = csrf_key, origin
        self._login = login
        self._web_audit = web_audit
        self._web_destination = audit_ip(lan_ip) or audit_ip(url.hostname)
        if self._web_destination is None and url.hostname == "localhost":
            self._web_destination = "127.0.0.1"
        self._policies = policies
        self._audit = audit
        self._simulation = simulation
        self._password_change = password_change
        self._inventory = inventory
        self._devices, self._device_audit = devices, device_audit
        self._accounting, self._deployment = accounting, deployment
        self._dashboard = dashboard
        self._logs = logs
        self._alerts = alerts
        self._compliance_reports = compliance_reports
        self._identities = identities
        self._admin_write_limiter = SourceRateLimiter(5, 1 / 60, idle_seconds=600)
        self._device_write_limiter = SourceRateLimiter(5, 1 / 60, idle_seconds=600)
        self._password_limiter = SourceRateLimiter(3, 1 / 60, idle_seconds=600)
        self._login_limiter = SourceRateLimiter(5, 1 / 60, idle_seconds=600)

    def _record_web_access(
        self, environ, action, result, *, username=None, token=None, actor=None
    ):
        if self._web_audit is None:
            return
        source_ip = audit_ip(environ.get("tnac.source_ip"))
        destination_ip = (
            self._web_destination
            if environ.get("tnac.via_proxy")
            else audit_ip(environ.get("tnac.destination_ip"))
        )
        details = {
            key: value
            for key, value in (
                ("source_ip", source_ip),
                ("destination_ip", destination_ip),
            )
            if value is not None
        }
        if isinstance(username, str) and re.fullmatch(
            r"[A-Za-z0-9_.@-]{1,64}", username
        ):
            details["attempted_username"] = username
        try:
            if token is not None:
                actor = self._sessions.resolve(token)
            self._web_audit(
                actor=actor or "anonymous",
                source="admin-web",
                action=action,
                target=destination_ip or "web-ui",
                result=result,
                security_context=details,
            )
        except Exception:
            # Audit availability must never prevent a user from signing out.
            logging.getLogger(__name__).error('{"event":"WEB_ACCESS_AUDIT_FAILED"}')

    def csrf_token(self, session_token: str) -> str:
        return hmac.new(
            self._key,
            b"admin-csrf-v1\0" + session_token.encode("ascii"),
            hashlib.sha256,
        ).hexdigest()

    @staticmethod
    def session_cookie(token: str) -> str:
        if not TOKEN_PATTERN.fullmatch(token):
            raise ValueError("invalid session token")
        return f"{COOKIE_NAME}={token}; Path=/; Secure; HttpOnly; SameSite=Strict"

    def __call__(self, environ, start_response):
        def respond(status, body, extra=()):
            encoded = json.dumps(body, separators=(",", ":")).encode()
            start_response(
                status,
                [
                    ("Content-Type", "application/json"),
                    ("Content-Length", str(len(encoded))),
                    ("Cache-Control", "no-store"),
                    ("X-Content-Type-Options", "nosniff"),
                    ("X-Frame-Options", "DENY"),
                    ("Referrer-Policy", "no-referrer"),
                    (
                        "Permissions-Policy",
                        "camera=(), microphone=(), geolocation=(), payment=()",
                    ),
                    (
                        "Content-Security-Policy",
                        "default-src 'none'; frame-ancestors 'none'",
                    ),
                    ("Strict-Transport-Security", "max-age=31536000"),
                    *extra,
                ],
            )
            return [encoded]

        def respond_download(content_type, filename, payload_bytes):
            start_response(
                "200 OK",
                [
                    ("Content-Type", content_type),
                    ("Content-Length", str(len(payload_bytes))),
                    ("Content-Disposition", f'attachment; filename="{filename}"'),
                    ("Cache-Control", "no-store"),
                    ("X-Content-Type-Options", "nosniff"),
                    ("X-Frame-Options", "DENY"),
                    ("Referrer-Policy", "no-referrer"),
                    (
                        "Permissions-Policy",
                        "camera=(), microphone=(), geolocation=(), payment=()",
                    ),
                    (
                        "Content-Security-Policy",
                        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
                    ),
                    ("Strict-Transport-Security", "max-age=31536000"),
                ],
            )
            return [payload_bytes]

        # Do not trust forwarded headers to assert TLS or same-origin status.
        if environ.get("wsgi.url_scheme") != "https":
            return respond("400 Bad Request", {"error": "HTTPS required"})
        method, path = environ.get("REQUEST_METHOD"), environ.get("PATH_INFO")
        if "HTTP_X_TACACS_TENANT" in environ:
            return respond("400 Bad Request", {"error": "tenant selection unavailable"})
        if path == "/api/login-options" and method == "GET":
            return respond("200 OK", {"mfa_required": not self.password_only})
        if path == "/api/login" and method == "POST" and self._login is not None:
            return self._handle_login(environ, respond)
        cookie_raw = environ.get("HTTP_COOKIE", "")
        if len(cookie_raw) > 4096:
            return respond("401 Unauthorized", {"error": "authentication required"})
        # Reject duplicate session cookie names rather than choose arbitrarily.
        if (
            sum(
                part.strip().split("=", 1)[0] == COOKIE_NAME
                for part in cookie_raw.split(";")
            )
            != 1
        ):
            return respond("401 Unauthorized", {"error": "authentication required"})
        cookies = SimpleCookie()
        try:
            cookies.load(cookie_raw)
            token = cookies[COOKIE_NAME].value
            if not TOKEN_PATTERN.fullmatch(token):
                raise ValueError("invalid cookie")
        except (CookieError, KeyError, ValueError):
            return respond("401 Unauthorized", {"error": "authentication required"})
        try:
            user_id = self._sessions.resolve(token)
            if user_id is None:
                return respond("401 Unauthorized", {"error": "authentication required"})
            if method not in ("GET", "HEAD", "OPTIONS"):
                supplied = environ.get("HTTP_X_CSRF_TOKEN", "")
                if (
                    environ.get("HTTP_ORIGIN") != self._origin
                    or not isinstance(supplied, str)
                    or len(supplied) != 64
                    or not supplied.isascii()
                    or not hmac.compare_digest(supplied, self.csrf_token(token))
                ):
                    return respond(
                        "403 Forbidden", {"error": "request verification failed"}
                    )
            if (
                self._device_operator is not None
                and path
                not in {
                    "/api/session",
                    "/api/inventory",
                    "/api/logout",
                    "/api/password",
                    "/api/devices",
                    "/api/devices/delete",
                    "/api/devices/secret",
                    "/api/device-groups",
                    "/api/logs",
                    "/api/accounting",
                }
                and self._device_operator(user_id)
            ):
                return respond("403 Forbidden", {"error": "permission denied"})
            if path == "/api/session" and method == "GET":
                if not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                session = {"user_id": user_id, "csrf_token": self.csrf_token(token)}
                if self._device_operator is not None:
                    session["device_operator"] = self._device_operator(user_id)
                    if session["device_operator"]:
                        session["device_aaa_logs"] = self._permissions(
                            user_id, "devices.aaa.read"
                        )
                if self._web_rbac is not None:
                    prof = self._web_rbac.profile(user_id)
                    if prof is not None:
                        session["web_access"] = prof.to_dict()
                return respond("200 OK", session)
            if (
                path == "/api/web-admins"
                and self._identities is not None
                and self.password_only
            ):
                return self._web_admins(environ, method, user_id, respond)
            if path == "/api/device-syslog/profiles":
                return self._handle_syslog_profiles(environ, method, user_id, respond)
            if path == "/api/device-syslog":
                return self._handle_syslog_search(environ, method, user_id, respond)
            if path in ("/api/alerts", "/api/alerts/test") and self._alerts is not None:
                return self._handle_alerts(environ, method, path, user_id, respond)
            if (
                path in ("/api/compliance-report", "/api/compliance-report/send")
                and self._compliance_reports is not None
            ):
                return self._handle_compliance_report(
                    environ, method, path, user_id, respond, respond_download
                )
            if (
                path == "/api/inventory"
                and method == "GET"
                and self._inventory is not None
            ):
                if not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                if environ.get("QUERY_STRING", ""):
                    return respond("400 Bad Request", {"error": "unexpected query"})
                allowed_inv, _, _, _ = self._web_gate(
                    user_id, "identity.view", "device_access.view"
                )
                if not allowed_inv or (
                    self._device_operator is not None and self._device_operator(user_id)
                ):
                    return respond("200 OK", self._inventory.read(only_user=user_id))
                return respond("200 OK", self._inventory.read())
            if (
                path in ("/api/logs", "/api/reports")
                and method == "GET"
                and self._logs is not None
            ):
                return self._handle_logs(environ, path, user_id, respond)
            if (
                path == "/api/dashboard"
                and method == "GET"
                and self._dashboard is not None
            ):
                allowed_web, profile, _, allowed_ips = self._web_gate(
                    user_id, "overview.view"
                )
                if not allowed_web or not self._permissions(user_id, "audit.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                qs = environ.get("QUERY_STRING", "")
                dash_window = "24h"
                if qs:
                    params = parse_qs(qs, keep_blank_values=True)
                    if (
                        set(params) != {"window"}
                        or len(params["window"]) != 1
                        or params["window"][0] not in ("24h", "7d", "30d")
                    ):
                        return respond("400 Bad Request", {"error": "unexpected query"})
                    dash_window = params["window"][0]
                try:
                    can_view_audit = profile is None or profile.has("logs.audit.view")
                    dash_kwargs = {}
                    if dash_window != "24h":
                        dash_kwargs["window"] = dash_window
                    if allowed_ips is not None:
                        dash_kwargs["allowed_addresses"] = allowed_ips
                    if not can_view_audit:
                        dash_kwargs["include_recent"] = False
                    payload = self._dashboard.read(user_id, **dash_kwargs)
                    return respond("200 OK", payload)
                except PermissionError:
                    return respond("403 Forbidden", {"error": "permission denied"})
            if (
                path == "/api/deployment"
                and method == "GET"
                and self._deployment is not None
            ):
                allowed_web, _, _, _ = self._web_gate(
                    user_id, "overview.view", "system.manage"
                )
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                if environ.get("QUERY_STRING", ""):
                    return respond("400 Bad Request", {"error": "unexpected query"})
                return respond("200 OK", self._deployment.read())
            if (
                path == "/api/accounting"
                and method == "GET"
                and self._accounting is not None
            ):
                return self._handle_accounting(environ, user_id, respond)
            if path in (
                "/api/devices",
                "/api/devices/delete",
                "/api/devices/secret",
                "/api/device-groups",
                "/api/device-access-groups",
            ) and method in ("GET", "POST"):
                return self._handle_devices(environ, method, path, user_id, respond)
            if (
                path in ("/api/identity-groups", "/api/identities/list")
                and method == "GET"
                and self._identities is not None
            ):
                return self._list_identities(environ, path, user_id, respond)
            if (
                path
                in (
                    "/api/identity-groups",
                    "/api/identities",
                    "/api/identities/state",
                    "/api/identities/update",
                    "/api/identities/delete",
                    "/api/identities/unlock",
                    "/api/identities/console-access",
                )
                and method == "POST"
                and self._identities is not None
            ):
                return self._handle_identities(environ, path, user_id, respond)
            if (
                path == "/api/password"
                and method == "POST"
                and self._password_change is not None
            ):
                return self._handle_password(environ, user_id, respond)
            if method == "GET" and (
                (path == "/api/policies" and self._policies is not None)
                or (path == "/api/audit" and self._audit is not None)
            ):
                return self._list_policies_or_audit(environ, path, user_id, respond)
            if (
                method == "GET"
                and self._simulation is not None
                and path.startswith("/api/policies/")
            ):
                result = self._handle_simulation_reports(
                    environ, path, user_id, respond
                )
                if result is not None:
                    return result
            if (
                method == "GET"
                and self._policies is not None
                and path.startswith("/api/policies/")
            ):
                return self._get_policy(environ, path, user_id, respond)
            if (
                method == "POST"
                and self._policies is not None
                and (path == "/api/policies" or path.startswith("/api/policies/"))
            ):
                return self._handle_policies(environ, path, user_id, respond)
            if self._config_backups is not None and path.startswith(
                "/api/config-backups/"
            ):
                return self._handle_config_backups(
                    environ, method, path, user_id, respond
                )
            if path == "/api/logout" and method == "POST":
                self._sessions.revoke(token)
                self._record_web_access(environ, "web.logout", "success", actor=user_id)
                return respond(
                    "200 OK",
                    {"status": "logged_out"},
                    [
                        (
                            "Set-Cookie",
                            f"{COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0",
                        )
                    ],
                )
            return respond("404 Not Found", {"error": "not found"})
        except Exception:
            # Never return exception text, DB diagnostics or bearer credentials.
            return respond("503 Service Unavailable", {"error": "service unavailable"})

    def _web_gate(self, user_id, *required_features):
        """Return (allowed, profile, allowed_ips, allowed_ips).

        If web_rbac is not configured or the user is not a web_administrators
        member, returns (True, None, None, None) so legacy/device-operator
        flows keep their existing authorization rules.
        """
        if self._web_rbac is None:
            return True, None, None, None
        profile, dev_ips = self._web_rbac.resolved_scope(user_id)
        if profile is None:
            return True, None, None, None
        if not required_features:
            return True, profile, dev_ips, dev_ips
        return profile.has(*required_features), profile, dev_ips, dev_ips

    def _web_admins(self, environ, method, user_id, respond):
        from uuid import UUID
        from .web_admins import WebAdmins

        allowed_web, _, _, _ = self._web_gate(user_id, "system.manage")
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        if environ.get("QUERY_STRING", ""):
            return respond("400 Bad Request", {"error": "unexpected query"})
        admins = WebAdmins(self._identities)
        try:
            actor = UUID(str(user_id))
            if method == "GET":
                return respond("200 OK", admins.members(actor))
            if method != "POST":
                return respond(
                    "405 Method Not Allowed", {"error": "method not allowed"}
                )
            if not self._admin_write_limiter.allow(user_id):
                return respond("429 Too Many Requests", {"error": "retry later"})
            if environ.get("CONTENT_TYPE") != "application/json":
                return respond("415 Unsupported Media Type", {"error": "JSON required"})
            fields = _read_json(environ, 16384)
            if not isinstance(fields, dict):
                raise ValueError("invalid request")
            if set(fields) in (
                {"username", "password"},
                {"username", "password", "access"},
            ):
                admins.create(actor, **fields)
            elif set(fields) == {"subject", "operation"}:
                admins.change(actor, **fields)
            elif set(fields) == {"subject", "access"}:
                admins.update_access(actor, **fields)
            elif set(fields) in (
                {"subject", "enabled"},
                {"subject", "enabled", "access"},
            ):
                admins.set_user_access(actor, **fields)
            else:
                raise ValueError("invalid request")
            return respond("200 OK", {"status": "committed"})
        except PermissionError:
            return respond("403 Forbidden", {"error": "protected administrator"})
        except (ValueError, TypeError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid request"})

    def _handle_login(self, environ, respond):
        if environ.get("HTTP_ORIGIN") != self._origin:
            return respond("403 Forbidden", {"error": "request verification failed"})
        # Use trusted socket or relay metadata, never X-Forwarded-For.
        peer = environ.get("REMOTE_ADDR")
        if environ.get("tnac.via_proxy") is True:
            peer = audit_ip(environ.get("tnac.source_ip")) or peer
        if not isinstance(peer, str) or not peer or not self._login_limiter.allow(peer):
            return respond("429 Too Many Requests", {"error": "retry later"})
        if environ.get("CONTENT_TYPE") != "application/json":
            return respond("415 Unsupported Media Type", {"error": "JSON required"})
        try:
            body = _read_json(environ, 8192)
            fields = (
                {"username", "password"}
                if self.password_only
                else {"username", "password", "factor_id", "code"}
            )
            if not isinstance(body, dict) or set(body) != fields:
                raise ValueError("invalid login schema")
        except (ValueError, KeyError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid request"})
        try:
            new_token = self._login.login(**body)
            if new_token is None:
                self._record_web_access(
                    environ, "web.login", "fail", username=body["username"]
                )
                return respond("401 Unauthorized", {"error": "invalid credentials"})
            response = {
                "status": "authenticated",
                "csrf_token": self.csrf_token(new_token),
            }
            cookie = self.session_cookie(new_token)
            self._record_web_access(
                environ,
                "web.login",
                "success",
                username=body["username"],
                token=new_token,
            )
            return respond("200 OK", response, [("Set-Cookie", cookie)])
        except Exception:
            return respond("503 Service Unavailable", {"error": "service unavailable"})

    def _handle_syslog_profiles(self, environ, method, user_id, respond):
        req = (
            ("logs.syslog.view", "system.manage")
            if method == "GET"
            else ("system.manage",)
        )
        allowed_web, _, _, allowed_ips = self._web_gate(user_id, *req)
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        if environ.get("QUERY_STRING"):
            return respond("400 Bad Request", {"error": "unexpected query"})
        from .syslog_profiles import (
            change_profile,
            read_profiles,
            validate_change,
        )

        if method == "GET":
            profiles = read_profiles()
            if allowed_ips is not None:
                if isinstance(profiles, dict):
                    profiles = {k: v for k, v in profiles.items() if k in allowed_ips}
                elif isinstance(profiles, list):
                    profiles = [
                        item
                        for item in profiles
                        if isinstance(item, dict)
                        and item.get("source_ip") in allowed_ips
                    ]
            return respond("200 OK", {"profiles": profiles})
        if method != "POST":
            return respond("405 Method Not Allowed", {"error": "method not allowed"})
        try:
            if environ.get("CONTENT_TYPE") != "application/json":
                raise ValueError("invalid body")
            raw = _read_body(environ, 1024)
            change = validate_change(json.loads(raw))
            if self._web_audit is None:
                raise RuntimeError("profile audit unavailable")
            self._web_audit(
                actor=user_id,
                source="admin-syslog",
                action="syslog.profile." + change[0],
                target=change[1],
                result="requested",
                security_context={},
            )
            change_profile(change)
        except ValueError:
            return respond("400 Bad Request", {"error": "invalid syslog profile"})
        return respond("200 OK", {"profiles": read_profiles()})

    def _handle_syslog_search(self, environ, method, user_id, respond):
        allowed_web, _, _, allowed_ips = self._web_gate(user_id, "logs.syslog.view")
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        if method != "GET":
            return respond("405 Method Not Allowed", {"error": "method not allowed"})
        from .device_syslog import search

        query = environ.get("QUERY_STRING", "")
        if len(query) > 2048:
            return respond("400 Bad Request", {"error": "invalid syslog filters"})
        try:
            extra = {"allowed_sources": allowed_ips} if allowed_ips is not None else {}
            return respond("200 OK", search(query, **extra))
        except (ValueError, OverflowError):
            return respond("400 Bad Request", {"error": "invalid syslog filters"})

    def _handle_alerts(self, environ, method, path, user_id, respond):
        allowed_web, _, _, _ = self._web_gate(user_id, "system.manage")
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        if environ.get("QUERY_STRING", ""):
            return respond("400 Bad Request", {"error": "unexpected query"})
        if path == "/api/alerts" and method == "GET":
            return respond("200 OK", self._alerts.public())
        if method != "POST":
            return respond("405 Method Not Allowed", {"error": "method not allowed"})
        try:
            if environ.get("CONTENT_TYPE") != "application/json":
                raise ValueError("invalid body")
            values = _read_json(environ, 4096)
            if path == "/api/alerts/test" and values != {}:
                raise ValueError("invalid test request")
            if self._web_audit is None:
                raise RuntimeError("alert audit unavailable")
            self._web_audit(
                actor=user_id,
                source="admin-alerts",
                action="slack.alerts.test"
                if path.endswith("/test")
                else "slack.alerts.configure",
                target="slack",
                result="requested",
                security_context={},
            )
            if path.endswith("/test"):
                return respond("202 Accepted", self._alerts.request_test())
            return respond("200 OK", self._alerts.save(values))
        except (ValueError, TypeError, KeyError, UnicodeError):
            return respond(
                "400 Bad Request",
                {"error": "invalid alert settings or test cooldown"},
            )

    def _handle_logs(self, environ, path, user_id, respond):
        allowed_web, profile, _, allowed_ips = self._web_gate(
            user_id, "logs.aaa.view", "logs.audit.view"
        )
        if not allowed_web or not (
            self._permissions(user_id, "audit.read")
            or (path == "/api/logs" and self._permissions(user_id, "devices.aaa.read"))
        ):
            return respond("403 Forbidden", {"error": "permission denied"})
        from urllib.parse import parse_qs

        try:
            query = environ.get("QUERY_STRING", "")
            if len(query) > 4096:
                raise ValueError()
            fields = parse_qs(
                query,
                keep_blank_values=True,
                strict_parsing=True,
                max_num_fields=12,
            )
            if set(fields) - {
                "kind",
                "search",
                "action",
                "result",
                "device",
                "session",
                "actor",
                "since",
                "until",
                "before",
                "limit",
            } or any(len(v) != 1 for v in fields.values()):
                raise ValueError()
            values = {key: items[0] for key, items in fields.items()}
            if profile is not None:
                has_aaa = profile.has("logs.aaa.view")
                has_audit = profile.has("logs.audit.view")
                req_kind = values.get("kind", "all")
                if req_kind == "activity":
                    if not has_audit:
                        return respond("403 Forbidden", {"error": "permission denied"})
                elif req_kind in ("aaa", "issues"):
                    if not has_aaa:
                        return respond("403 Forbidden", {"error": "permission denied"})
                elif req_kind == "all":
                    if has_aaa and not has_audit:
                        values["kind"] = "aaa"
                    elif has_audit and not has_aaa:
                        values["kind"] = "activity"
            if "limit" in values:
                if (
                    not values["limit"].isascii()
                    or not values["limit"].isdecimal()
                    or len(values["limit"]) > 3
                ):
                    raise ValueError()
                values["limit"] = int(values["limit"])
            extra = (
                {"allowed_addresses": allowed_ips} if allowed_ips is not None else {}
            )
            if (
                profile is not None
                and values.get("kind") == "issues"
                and not profile.has("logs.audit.view")
            ):
                extra["aaa_only"] = True
            return respond(
                "200 OK",
                self._logs.read(
                    user_id, report=path == "/api/reports", **extra, **values
                ),
            )
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, TypeError, KeyError, OverflowError):
            return respond("400 Bad Request", {"error": "invalid log query"})

    def _handle_compliance_report(
        self, environ, method, path, user_id, respond, respond_download
    ):
        from .compliance_report import (
            VALID_WINDOWS,
            format_webhook_summary,
            render_csv,
            render_html,
        )

        if path == "/api/compliance-report/send":
            if method != "POST":
                return respond(
                    "405 Method Not Allowed", {"error": "method not allowed"}
                )
            allowed_web, _, _, allowed_ips = self._web_gate(user_id, "system.manage")
            if (
                not allowed_web
                or allowed_ips is not None
                or not self._permissions(user_id, "users.manage")
                or not self._permissions(user_id, "audit.read")
            ):
                return respond("403 Forbidden", {"error": "permission denied"})
            if self._alerts is None:
                return respond(
                    "503 Service Unavailable", {"error": "service unavailable"}
                )
            if environ.get("CONTENT_TYPE") != "application/json":
                return respond("415 Unsupported Media Type", {"error": "JSON required"})
            if not self._admin_write_limiter.allow(user_id):
                return respond("429 Too Many Requests", {"error": "retry later"})
            try:
                body = _read_json(environ, 1024)
                if not isinstance(body, dict) or set(body) - {"window"}:
                    raise ValueError("invalid request")
                window = body.get("window", "7d")
                if window not in VALID_WINDOWS:
                    raise ValueError("invalid request")
                report = self._compliance_reports.generate(user_id, window=window)
                install_name = self._alerts.public().get("name", "TNAC+")
                summary_text = format_webhook_summary(
                    report, installation_name=install_name
                )
                result = self._alerts.request_compliance_report(summary_text)
                self._record_web_access(
                    environ,
                    "web.compliance_report.send",
                    "success",
                    actor=user_id,
                )
                return respond("200 OK", result)
            except PermissionError:
                return respond("403 Forbidden", {"error": "permission denied"})
            except (ValueError, TypeError, KeyError, UnicodeError):
                return respond("400 Bad Request", {"error": "invalid request"})

        if method != "GET":
            return respond("405 Method Not Allowed", {"error": "method not allowed"})
        allowed_web, profile, _, allowed_ips = self._web_gate(user_id, "logs.aaa.view")
        if not allowed_web or not self._permissions(user_id, "audit.read"):
            return respond("403 Forbidden", {"error": "permission denied"})
        try:
            query = environ.get("QUERY_STRING", "")
            if len(query) > 256:
                raise ValueError("invalid request")
            fields = parse_qs(
                query, keep_blank_values=False, strict_parsing=False, max_num_fields=4
            )
            if set(fields) - {"window", "format"} or any(
                len(v) != 1 for v in fields.values()
            ):
                raise ValueError("invalid request")
            window = (fields.get("window") or ["7d"])[0]
            fmt = (fields.get("format") or ["json"])[0]
            if window not in VALID_WINDOWS or fmt not in ("json", "csv", "html"):
                raise ValueError("invalid request")
            extra = (
                {"allowed_addresses": allowed_ips} if allowed_ips is not None else {}
            )
            if profile is not None:
                if not profile.has("identity.view"):
                    extra["include_accounts"] = False
                if not profile.has("logs.audit.view"):
                    extra["include_admin_audit"] = False
            report = self._compliance_reports.generate(user_id, window=window, **extra)
            if fmt == "csv":
                return respond_download(
                    "text/csv; charset=utf-8",
                    f"tnac-compliance-{window}.csv",
                    render_csv(report).encode("utf-8"),
                )
            if fmt == "html":
                return respond_download(
                    "text/html; charset=utf-8",
                    f"tnac-compliance-{window}.html",
                    render_html(report).encode("utf-8"),
                )
            return respond("200 OK", report)
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, TypeError, KeyError):
            return respond("400 Bad Request", {"error": "invalid request"})

    def _handle_accounting(self, environ, user_id, respond):
        allowed_web, _, _, allowed_ips = self._web_gate(user_id, "logs.aaa.view")
        if not allowed_web or not (
            self._permissions(user_id, "audit.read")
            or self._permissions(user_id, "devices.aaa.read")
        ):
            return respond("403 Forbidden", {"error": "permission denied"})
        from urllib.parse import parse_qs

        try:
            query = environ.get("QUERY_STRING", "")
            if len(query) > 2048:
                raise ValueError()
            fields = parse_qs(
                query,
                keep_blank_values=True,
                strict_parsing=True,
                max_num_fields=9,
            )
            if set(fields) - {
                "username",
                "device",
                "session",
                "action",
                "command",
                "since",
                "until",
                "before",
                "limit",
            } or any(len(v) != 1 for v in fields.values()):
                raise ValueError()
            values = {key: items[0] for key, items in fields.items()}
            if "limit" in values:
                if (
                    not values["limit"].isascii()
                    or not values["limit"].isdecimal()
                    or len(values["limit"]) > 3
                ):
                    raise ValueError()
                values["limit"] = int(values["limit"])
            extra = (
                {"allowed_addresses": allowed_ips} if allowed_ips is not None else {}
            )
            return respond(
                "200 OK", self._accounting.list_events(user_id, **extra, **values)
            )
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, TypeError, KeyError):
            return respond("400 Bad Request", {"error": "invalid accounting query"})

    def _handle_devices(self, environ, method, path, user_id, respond):
        if method == "GET":
            allowed_web, profile, allowed_device_ids, allowed_ips = self._web_gate(
                user_id,
                "network.view",
                "network.manage",
                "device_access.view",
                "device_access.manage",
            )
        else:
            allowed_web, profile, allowed_device_ids, allowed_ips = self._web_gate(
                user_id,
                "network.manage",
                "device_access.manage",
            )
        if not allowed_web or not self._permissions(user_id, "devices.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        if self._devices is None:
            return respond(
                "503 Service Unavailable",
                {"error": "device registry not provisioned"},
            )
        if method == "GET":
            if path in ("/api/devices/delete", "/api/devices/secret"):
                return respond(
                    "405 Method Not Allowed",
                    {"error": "invalid device request; check fields and group"},
                )
            if path == "/api/device-groups":
                if environ.get("QUERY_STRING", ""):
                    return respond("400 Bad Request", {"error": "invalid device query"})
                from .device_groups import DeviceGroups

                try:
                    return respond(
                        "200 OK",
                        DeviceGroups(self._devices.pool, self._devices.tenant).list(
                            actor=user_id
                        ),
                    )
                except PermissionError:
                    return respond("403 Forbidden", {"error": "permission denied"})
            if path == "/api/device-access-groups":
                if environ.get("QUERY_STRING", ""):
                    return respond("400 Bad Request", {"error": "invalid device query"})
                from .device_access_groups import DeviceAccessGroups

                try:
                    result = DeviceAccessGroups(self._devices).list(actor=user_id)
                    if profile is not None and profile.is_scoped:
                        allowed_gids = set(profile.device_group_ids)
                        result["groups"] = [
                            item
                            for item in result.get("groups", [])
                            if item.get("id") in allowed_gids
                        ]
                    return respond("200 OK", result)
                except PermissionError:
                    return respond("403 Forbidden", {"error": "permission denied"})
            from urllib.parse import parse_qs

            try:
                query = environ.get("QUERY_STRING", "")
                if len(query) > 512:
                    raise ValueError()
                fields = parse_qs(
                    query,
                    keep_blank_values=True,
                    strict_parsing=True,
                    max_num_fields=6,
                )
                if set(fields) - {
                    "search",
                    "after",
                    "limit",
                    "status",
                    "location_id",
                    "device_type_id",
                } or any(len(v) != 1 for v in fields.values()):
                    raise ValueError()
                values = {key: items[0] for key, items in fields.items()}
                if "limit" in values:
                    if (
                        not values["limit"].isascii()
                        or not values["limit"].isdecimal()
                        or len(values["limit"]) > 3
                    ):
                        raise ValueError()
                    values["limit"] = int(values["limit"])
                if allowed_ips is not None:
                    try:
                        result = self._devices.list_devices(
                            actor=user_id, allowed_addresses=allowed_ips, **values
                        )
                    except TypeError:
                        result = self._devices.list_devices(actor=user_id, **values)
                        result["devices"] = [
                            item
                            for item in result.get("devices", [])
                            if item.get("address") in allowed_ips
                        ]
                        result["next_after"] = None
                        result["truncated"] = False
                else:
                    result = self._devices.list_devices(actor=user_id, **values)
                return respond("200 OK", result)
            except PermissionError:
                return respond("403 Forbidden", {"error": "permission denied"})
            except (ValueError, TypeError, KeyError):
                return respond("400 Bad Request", {"error": "invalid device query"})
        try:
            limited = path == "/api/devices/secret" or not self._permissions(
                user_id, "users.manage"
            )
            if limited and not self._device_write_limiter.allow(user_id):
                return respond("429 Too Many Requests", {"error": "retry later"})
            if environ.get("CONTENT_TYPE") != "application/json" or environ.get(
                "QUERY_STRING", ""
            ):
                raise ValueError()
            payload = _read_json(environ, 16384)
            if path == "/api/devices/delete":
                if not isinstance(payload, dict) or set(payload) != {"address"}:
                    raise ValueError()
                if profile is not None and (
                    not profile.has("network.manage")
                    or (
                        profile.is_scoped
                        and payload["address"] not in (allowed_ips or set())
                    )
                ):
                    raise PermissionError("permission denied")
                return respond(
                    "200 OK",
                    self._devices.delete(
                        user_id, payload["address"], self._device_audit
                    ),
                )
            if path == "/api/devices/secret":
                if not isinstance(payload, dict) or set(payload) != {
                    "address",
                    "password",
                }:
                    raise ValueError()
                if profile is not None and (
                    not profile.has("network.manage")
                    or (
                        profile.is_scoped
                        and payload["address"] not in (allowed_ips or set())
                    )
                ):
                    raise PermissionError("permission denied")
                password = payload["password"]
                if not isinstance(password, str) or not 1 <= len(password) <= 1024:
                    raise ValueError()
                return respond(
                    "200 OK",
                    self._devices.reveal_secret(
                        user_id,
                        payload["address"],
                        self._device_audit,
                        password=password,
                    ),
                )
            if path == "/api/device-groups":
                if profile is not None and (
                    not profile.has("network.manage") or profile.is_scoped
                ):
                    raise PermissionError("permission denied")
                from .device_groups import DeviceGroups

                return respond(
                    "200 OK",
                    DeviceGroups(self._devices.pool, self._devices.tenant).save(
                        user_id, payload, self._device_audit
                    ),
                )
            if path == "/api/device-access-groups":
                if profile is not None:
                    op = payload.get("operation") if isinstance(payload, dict) else None
                    if profile.is_scoped:
                        import ipaddress

                        target_id = (
                            payload.get("id") if isinstance(payload, dict) else None
                        )
                        if op in ("create", "delete") or target_id not in set(
                            profile.device_group_ids
                        ):
                            raise PermissionError("permission denied")
                        allowed_set = allowed_ips or set()
                        if op in ("add_device", "remove_device"):
                            raw_addr = (
                                payload.get("address")
                                if isinstance(payload, dict)
                                else None
                            )
                            if (
                                not isinstance(raw_addr, str)
                                or str(ipaddress.IPv4Address(raw_addr.strip()))
                                not in allowed_set
                            ):
                                raise PermissionError("permission denied")
                        if isinstance(payload, dict) and "device_addresses" in payload:
                            addrs = payload.get("device_addresses")
                            if not isinstance(addrs, list) or any(
                                not isinstance(a, str)
                                or str(ipaddress.IPv4Address(a.strip()))
                                not in allowed_set
                                for a in addrs
                            ):
                                raise PermissionError("permission denied")
                    if op == "reveal" and not profile.has("network.manage"):
                        raise PermissionError("permission denied")
                if (
                    isinstance(payload, dict)
                    and payload.get("operation") == "reveal"
                    and not limited
                    and not self._device_write_limiter.allow(user_id)
                ):
                    return respond("429 Too Many Requests", {"error": "retry later"})
                from .device_access_groups import DeviceAccessGroups

                return respond(
                    "200 OK",
                    DeviceAccessGroups(self._devices).save(
                        user_id, payload, self._device_audit
                    ),
                )
            if profile is not None and not profile.has("network.manage"):
                raise PermissionError("permission denied")
            if profile is not None and profile.is_scoped:
                addr = payload.get("address") if isinstance(payload, dict) else None
                if addr not in (allowed_ips or set()):
                    raise PermissionError("permission denied")
                if isinstance(payload, dict) and "access_group_id" in payload:
                    agid = payload.get("access_group_id")
                    if agid is not None and str(agid) not in set(
                        profile.device_group_ids
                    ):
                        raise PermissionError("permission denied")
            return respond(
                "200 OK",
                self._devices.save(user_id, payload, self._device_audit),
            )
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, TypeError, KeyError, UnicodeError):
            return respond(
                "400 Bad Request",
                {"error": "invalid device request; check fields and group"},
            )

    def _list_identities(self, environ, path, user_id, respond):
        allowed_web, _, _, allowed_ips = self._web_gate(
            user_id,
            "identity.view",
            "identity.manage",
            "device_access.view",
            "device_access.manage",
        )
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        try:
            from urllib.parse import parse_qs

            query = environ.get("QUERY_STRING", "")
            if len(query) > 100:
                raise ValueError()
            fields = parse_qs(
                query,
                strict_parsing=True,
                max_num_fields=1,
                keep_blank_values=True,
            )
            if set(fields) - {"after"} or any(len(v) != 1 for v in fields.values()):
                raise ValueError()
            if path == "/api/identity-groups":
                from .identity_groups import IdentityGroups

                return respond(
                    "200 OK",
                    IdentityGroups(self._identities).list(
                        user_id, fields.get("after", [None])[0]
                    ),
                )
            if allowed_ips is not None:
                return respond(
                    "200 OK",
                    self._identities.list_users(
                        user_id,
                        fields.get("after", [None])[0],
                        allowed_addresses=allowed_ips,
                    ),
                )
            return respond(
                "200 OK",
                self._identities.list_users(user_id, fields.get("after", [None])[0]),
            )
        except (ValueError, TypeError):
            return respond("400 Bad Request", {"error": "invalid identity request"})

    def _handle_identities(self, environ, path, user_id, respond):
        from .admin_identities import (
            IdentityProtectedError,
            IdentityNameUnavailable,
        )

        req_feature = (
            "system.manage"
            if path == "/api/identities/console-access"
            else "identity.manage"
        )
        allowed_web, _, _, _ = self._web_gate(user_id, req_feature)
        if not allowed_web or not self._permissions(user_id, "users.manage"):
            return respond("403 Forbidden", {"error": "permission denied"})
        try:
            if environ.get("CONTENT_TYPE") != "application/json" or environ.get(
                "QUERY_STRING", ""
            ):
                raise ValueError()
            payload = _read_json(environ, 16384)
            if path == "/api/identity-groups":
                from .identity_groups import IdentityGroups

                return respond(
                    "200 OK",
                    IdentityGroups(self._identities).save(user_id, payload),
                )
            if path == "/api/identities/console-access":
                if not isinstance(payload, dict) or set(payload) not in (
                    {"user_id", "enabled"},
                    {"user_id", "enabled", "access"},
                ):
                    raise ValueError()
                return respond(
                    "200 OK",
                    self._identities.set_console_access(user_id, **payload),
                )
            actions = {
                "/api/identities": (
                    {"username", "password", "group_name"},
                    self._identities.create,
                ),
                "/api/identities/state": (
                    {"user_id", "enabled"},
                    self._identities.set_enabled,
                ),
                "/api/identities/update": (
                    {
                        "user_id",
                        "username",
                        "password",
                        "group_name",
                        "enabled",
                    },
                    self._identities.update,
                ),
                "/api/identities/delete": (
                    {"user_id"},
                    self._identities.delete,
                ),
                "/api/identities/unlock": (
                    {"user_id"},
                    self._identities.unlock,
                ),
            }
            fields, action = actions[path]
            if not isinstance(payload, dict) or set(payload) != fields:
                raise ValueError()
            return respond(
                "201 Created" if path == "/api/identities" else "200 OK",
                action(user_id, **payload),
            )
        except IdentityProtectedError:
            return respond("400 Bad Request", {"error": "identity protected"})
        except IdentityNameUnavailable:
            return respond("400 Bad Request", {"error": "username unavailable"})
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, KeyError, TypeError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid identity request"})

    def _handle_password(self, environ, user_id, respond):
        if not self._password_limiter.allow(user_id):
            return respond("429 Too Many Requests", {"error": "retry later"})
        try:
            if environ.get("CONTENT_TYPE") != "application/json" or environ.get(
                "QUERY_STRING", ""
            ):
                raise ValueError()
            payload = _read_json(environ, 16384)
            if not isinstance(payload, dict) or set(payload) != {
                "current_password",
                "new_password",
            }:
                raise ValueError()
            self._password_change.change(user_id, **payload)
            return respond(
                "200 OK",
                {"status": "password changed; sign in again"},
                [
                    (
                        "Set-Cookie",
                        f"{COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0",
                    )
                ],
            )
        except PermissionError:
            return respond("403 Forbidden", {"error": "password verification failed"})
        except (ValueError, KeyError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid password change"})

    def _list_policies_or_audit(self, environ, path, user_id, respond):
        from urllib.parse import parse_qs

        try:
            query = environ.get("QUERY_STRING", "")
            if len(query) > 128:
                raise ValueError("query too large")
            fields = parse_qs(
                query,
                keep_blank_values=True,
                strict_parsing=True,
                max_num_fields=2,
            )
            if set(fields) - {"before", "limit"} or any(
                len(value) != 1 for value in fields.values()
            ):
                raise ValueError("invalid pagination")
            values = {}
            for name, entries in fields.items():
                value = entries[0]
                if not value.isascii() or not value.isdecimal() or len(value) > 19:
                    raise ValueError("invalid pagination")
                values[name] = int(value)
            req = ("logs.audit.view",) if path == "/api/audit" else ("system.manage",)
            allowed_web, _, _, allowed_ips = self._web_gate(user_id, *req)
            if not allowed_web:
                return respond("403 Forbidden", {"error": "permission denied"})
            if path == "/api/audit":
                if allowed_ips is not None:
                    return respond(
                        "200 OK",
                        self._audit.list_events(
                            user_id, allowed_addresses=allowed_ips, **values
                        ),
                    )
                return respond("200 OK", self._audit.list_events(user_id, **values))
            return respond("200 OK", self._policies.list_versions(user_id, **values))
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except ValueError:
            return respond("400 Bad Request", {"error": "invalid pagination"})

    def _handle_simulation_reports(self, environ, path, user_id, respond):
        allowed_web, _, _, _ = self._web_gate(user_id, "system.manage")
        if not allowed_web:
            return respond("403 Forbidden", {"error": "permission denied"})
        parts = path.split("/")
        if len(parts) in (5, 6) and parts[4] == "simulation-records":
            from urllib.parse import parse_qs

            try:
                query = environ.get("QUERY_STRING", "")
                if len(query) > 128:
                    raise ValueError("query too large")
                if len(parts) == 6:
                    if query:
                        raise ValueError("unexpected detail query")
                    result = self._simulation.inspect_record(
                        parts[3], user_id, parts[5]
                    )
                else:
                    fields = parse_qs(
                        query,
                        keep_blank_values=True,
                        strict_parsing=True,
                        max_num_fields=2,
                    )
                    if set(fields) - {"before", "limit"} or any(
                        len(value) != 1 for value in fields.values()
                    ):
                        raise ValueError("invalid evidence pagination")
                    values = {name: entries[0] for name, entries in fields.items()}
                    if "limit" in values:
                        limit = values["limit"]
                        if (
                            not limit.isascii()
                            or not limit.isdecimal()
                            or len(limit) > 2
                        ):
                            raise ValueError("invalid evidence page limit")
                        values["limit"] = int(limit)
                    if "before" in values and not values["before"]:
                        raise ValueError("empty evidence cursor")
                    result = self._simulation.list_records(parts[3], user_id, **values)
                if result is None:
                    return respond("404 Not Found", {"error": "not found"})
                return respond("200 OK", result)
            except PermissionError:
                return respond("403 Forbidden", {"error": "permission denied"})
            except ValueError:
                return respond("400 Bad Request", {"error": "invalid evidence request"})

    def _get_policy(self, environ, path, user_id, respond):
        allowed_web, _, _, _ = self._web_gate(user_id, "system.manage")
        if not allowed_web:
            return respond("403 Forbidden", {"error": "permission denied"})
        parts = path.split("/")
        if len(parts) != 4:
            return respond("404 Not Found", {"error": "not found"})
        try:
            policy = self._policies.inspect(parts[3], user_id)
            if policy is None:
                return respond("404 Not Found", {"error": "not found"})
            return respond("200 OK", policy)
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except ValueError:
            return respond("400 Bad Request", {"error": "invalid policy request"})

    def _handle_policies(self, environ, path, user_id, respond):
        allowed_web, _, _, _ = self._web_gate(user_id, "system.manage")
        if not allowed_web:
            return respond("403 Forbidden", {"error": "permission denied"})
        if environ.get("CONTENT_TYPE") != "application/json":
            return respond("415 Unsupported Media Type", {"error": "JSON required"})
        try:
            payload = _read_json(environ, 65536)
            if not isinstance(payload, dict):
                raise ValueError("object required")
            if path == "/api/policies":
                if set(payload) != {"rules"}:
                    raise ValueError("invalid draft schema")
                version = self._policies.draft(user_id, payload["rules"])
                return respond("201 Created", {"version_id": version})
            parts = path.split("/")
            if (
                len(parts) == 7
                and parts[4] == "simulation-records"
                and parts[6] == "verify"
                and self._simulation is not None
            ):
                if set(payload) != {"samples"} or environ.get("QUERY_STRING", ""):
                    raise ValueError("simulation samples required")
                result = self._simulation.verify_record(
                    parts[3], user_id, parts[5], payload["samples"]
                )
                return (
                    respond("404 Not Found", {"error": "not found"})
                    if result is None
                    else respond("200 OK", result)
                )
            if len(parts) != 5:
                raise ValueError("invalid policy route")
            version, action = parts[3:]
            if action == "simulate" and self._simulation is not None:
                if set(payload) != {"samples"}:
                    raise ValueError("simulation samples required")
                return respond(
                    "200 OK",
                    self._simulation.compare(version, user_id, payload["samples"]),
                )
            if action == "simulation-records" and self._simulation is not None:
                if set(payload) != {"samples"}:
                    raise ValueError("simulation samples required")
                return respond(
                    "201 Created",
                    self._simulation.record(version, user_id, payload["samples"]),
                )
            if action == "test":
                if set(payload) != {"cases"}:
                    raise ValueError("test cases required")
                report = self._policies.test_version(version, user_id, payload["cases"])
                return respond(
                    "200 OK",
                    {
                        "total": report.total,
                        "rules_digest": report.rules_digest,
                        "cases_digest": report.cases_digest,
                    },
                )
            if payload:
                raise ValueError("empty transition object required")
            if action == "discard":
                self._policies.discard(version, user_id)
                return respond("200 OK", {"status": "committed"})
            if action == "rollback":
                return respond(
                    "201 Created",
                    {"version_id": self._policies.rollback_draft(version, user_id)},
                )
            if action not in ("submit", "approve", "activate"):
                raise ValueError("unsupported action")
            self._policies.transition(version, user_id, action)
            return respond("200 OK", {"status": "committed"})
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except (ValueError, KeyError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid policy request"})

    def _handle_config_backups(self, environ, method, path, user_id, respond):
        qs = parse_qs(environ.get("QUERY_STRING", ""), keep_blank_values=True)
        try:
            if path == "/api/config-backups/settings":
                if method == "GET":
                    allowed_web, profile, _, _ = self._web_gate(user_id, "network.view")
                    if not allowed_web or not self._permissions(
                        user_id, "console.read"
                    ):
                        return respond("403 Forbidden", {"error": "permission denied"})
                    can_manage = profile is None or (
                        profile.has("network.manage") and not profile.is_scoped
                    )
                    return respond(
                        "200 OK",
                        self._config_backups.get_settings(
                            include_credentials_meta=can_manage
                        ),
                    )
                if method == "POST":
                    allowed_web, profile, _, _ = self._web_gate(
                        user_id, "network.manage"
                    )
                    if (
                        not allowed_web
                        or (profile is not None and profile.is_scoped)
                        or not self._permissions(user_id, "console.read")
                    ):
                        return respond("403 Forbidden", {"error": "permission denied"})
                    if environ.get("CONTENT_TYPE") != "application/json":
                        return respond(
                            "415 Unsupported Media Type", {"error": "JSON required"}
                        )
                    if not self._device_write_limiter.allow(user_id):
                        return respond(
                            "429 Too Many Requests", {"error": "retry later"}
                        )
                    payload = _read_json(environ, 8192)
                    return respond(
                        "200 OK",
                        self._config_backups.save_settings(user_id, payload),
                    )
                return respond(
                    "405 Method Not Allowed", {"error": "method not allowed"}
                )

            if path == "/api/config-backups/devices" and method == "GET":
                allowed_web, profile, _, allowed_addrs = self._web_gate(
                    user_id, "network.view"
                )
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                can_manage = profile is None or (
                    profile.has("network.manage") and not profile.is_scoped
                )
                extra = {"include_credentials_meta": False} if not can_manage else {}
                return respond(
                    "200 OK",
                    self._config_backups.list_devices(
                        allowed_addresses=allowed_addrs, **extra
                    ),
                )

            if path == "/api/config-backups/snapshots" and method == "GET":
                allowed_web, _, _, allowed_addrs = self._web_gate(
                    user_id, "network.view"
                )
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                device = (qs.get("device") or [""])[0]
                limit = int((qs.get("limit") or ["50"])[0])
                return respond(
                    "200 OK",
                    self._config_backups.list_snapshots(
                        device, allowed_addresses=allowed_addrs, limit=limit
                    ),
                )

            if path == "/api/config-backups/diff" and method == "GET":
                allowed_web, _, _, allowed_addrs = self._web_gate(
                    user_id, "network.view"
                )
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                device = (qs.get("device") or [""])[0]
                from_id = (qs.get("from") or [None])[0] or None
                to_id = (qs.get("to") or [None])[0] or None
                return respond(
                    "200 OK",
                    self._config_backups.get_diff(
                        device,
                        from_id=from_id,
                        to_id=to_id,
                        allowed_addresses=allowed_addrs,
                    ),
                )

            if path == "/api/config-backups/run" and method == "POST":
                allowed_web, _, _, allowed_addrs = self._web_gate(
                    user_id, "network.manage"
                )
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                if environ.get("CONTENT_TYPE") != "application/json":
                    return respond(
                        "415 Unsupported Media Type", {"error": "JSON required"}
                    )
                if not self._device_write_limiter.allow(user_id):
                    return respond("429 Too Many Requests", {"error": "retry later"})
                payload = _read_json(environ, 4096)
                if not isinstance(payload, dict):
                    raise ValueError("invalid backup trigger")
                if payload.get("all"):
                    start_async = getattr(
                        self._config_backups, "start_backup_all_async", None
                    )
                    if callable(start_async):
                        return respond(
                            "202 Accepted",
                            start_async(
                                trigger_source="manual",
                                triggered_by="admin",
                                actor=user_id,
                                allowed_addresses=allowed_addrs,
                            ),
                        )
                    return respond(
                        "200 OK",
                        self._config_backups.backup_all(
                            trigger_source="manual",
                            triggered_by="admin",
                            actor=user_id,
                            allowed_addresses=allowed_addrs,
                        ),
                    )
                device = str(payload.get("device") or "").strip()
                if not device:
                    raise ValueError("device address required")
                return respond(
                    "200 OK",
                    self._config_backups.backup_device(
                        device,
                        trigger_source="manual",
                        triggered_by="admin",
                        actor=user_id,
                        allowed_addresses=allowed_addrs,
                    ),
                )

            if path == "/api/config-backups/hostkey":
                feature = "network.view" if method == "GET" else "network.manage"
                if method not in ("GET", "POST"):
                    return respond(
                        "405 Method Not Allowed", {"error": "method not allowed"}
                    )
                allowed_web, _, _, allowed_addrs = self._web_gate(user_id, feature)
                if not allowed_web or not self._permissions(user_id, "console.read"):
                    return respond("403 Forbidden", {"error": "permission denied"})
                if method == "GET":
                    device = (qs.get("device") or [""])[0]
                    return respond(
                        "200 OK",
                        self._config_backups.get_host_key(
                            device, allowed_addresses=allowed_addrs
                        ),
                    )
                if environ.get("CONTENT_TYPE") != "application/json":
                    return respond(
                        "415 Unsupported Media Type", {"error": "JSON required"}
                    )
                if not self._device_write_limiter.allow(user_id):
                    return respond("429 Too Many Requests", {"error": "retry later"})
                payload = _read_json(environ, 1024)
                if not isinstance(payload, dict) or payload.get("action") != "reset":
                    raise ValueError("invalid host key action")
                return respond(
                    "200 OK",
                    self._config_backups.reset_host_key(
                        str(payload.get("device") or "").strip(),
                        actor=user_id,
                        allowed_addresses=allowed_addrs,
                    ),
                )

            return respond("404 Not Found", {"error": "not found"})
        except PermissionError:
            return respond("403 Forbidden", {"error": "permission denied"})
        except LookupError:
            return respond("404 Not Found", {"error": "not found"})
        except (ValueError, KeyError, TypeError, UnicodeError):
            return respond("400 Bad Request", {"error": "invalid backup request"})
