"""Switch configuration auto-backup, secret redaction, versioning, and diff engine."""

from __future__ import annotations

import asyncio
import difflib
import hashlib
import ipaddress
import logging
import os
import re
import threading
import time
from datetime import datetime, timezone
from uuid import UUID, uuid4

from cryptography.exceptions import InvalidTag

from .accounting import accounting_details
from .postgres_audit import PostgresAuditWriter

LOG = logging.getLogger(__name__)

VALID_VENDORS = ("cisco_ios", "fortigate", "aruba_oscx", "generic")
CRON_RE = re.compile(r"^[0-9*,/-]+(\s+[0-9*,/-]+){4}$")

# Secret-redaction patterns for Cisco IOS, FortiGate, and Aruba configs.
_REDACT_PATTERNS = (
    re.compile(r"(?i)^(\s*(?:enable\s+)?(?:secret|password)\s+(?:\d+\s+)?)(\S+)(.*)$"),
    re.compile(
        r"(?i)^(\s*username\s+\S+.*?\s+(?:secret|password)\s+(?:\d+\s+)?)(\S+)(.*)$"
    ),
    re.compile(
        r"(?i)^(\s*(?:tacacs-server|radius-server).*?\bkey\s+(?:\d+\s+)?)(\S+)(.*)$"
    ),
    re.compile(r"(?i)^(\s*key(?:-string)?\s+(?:\d+\s+)?)(\S+)(.*)$"),
    re.compile(r"(?i)^(\s*snmp-server\s+community\s+)(\S+)(.*)$"),
    re.compile(
        r"(?i)^(\s*snmp-server\s+host\s+\S+(?:\s+(?:vrf\s+\S+|informs|traps|version\s+\S+|noauth|auth|priv))*\s+)(\S+)(.*)$"
    ),
    re.compile(
        r"(?i)^(\s*snmp-server\s+user\s+.*?\bauth\s+\S+\s+(?:encrypted\s+)?)(\S+)(.*)$"
    ),
    re.compile(
        r"(?i)^(\s*snmp-server\s+user\s+.*?\bpriv\s+(?:aes\s+\d+|\S+)\s+(?:encrypted\s+)?)(\S+)(.*)$"
    ),
    re.compile(
        r"(?i)^(\s*set\s+(?:password|secret|psksecret|passwd|key)\s+(?:ENC\s+)?)(\S+)(.*)$"
    ),
    re.compile(r"(?i)^(\s*pre-shared-key\s+address\s+\S+\s+(?:\d+\s+)?)(\S+)(.*)$"),
    re.compile(r"(?i)^(\s*pre-shared-key\s+(?!address\b)(?:\d+\s+)?)(\S+)(.*)$"),
    re.compile(r"(?i)^(\s*ntp\s+authentication-key\s+\d+\s+\S+\s+)(\S+)(.*)$"),
    re.compile(
        r"(?i)^(\s*ip\s+ospf\s+(?:message-digest-key\s+\d+\s+\S+|authentication-key)\s+(?:\d+\s+)?)(\S+)(.*)$"
    ),
    re.compile(r"(?i)^(\s*neighbor\s+\S+\s+password\s+(?:\d+\s+)?)(\S+)(.*)$"),
)

_VOLATILE_LINES = (
    re.compile(
        r"(?i)^!\s*(?:Last configuration change|NVRAM config last updated|No configuration change)"
    ),
    re.compile(r"(?i)^Current configuration\s*:\s*\d+\s+bytes"),
    re.compile(r"(?i)^ntp\s+clock-period\s+\d+"),
)

_CONFIG_CHANGE_RE = re.compile(
    r"(?i)^(?:wr(?:ite)?(?:\s+mem(?:ory)?)?|copy\s+run(?:ning-config)?\s+start(?:up-config)?|conf(?:igure)?\s+t(?:erminal)?|commit|save)\b"
)


def redact_switch_config(text: str) -> str:
    """Mask passwords, TACACS keys, SNMP communities, and PSKs before storage."""
    if not text:
        return ""
    out = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        masked = line
        for pat in _REDACT_PATTERNS:
            m = pat.match(masked)
            if m and m.group(2) != "<REDACTED>":
                masked = f"{m.group(1)}<REDACTED>{m.group(3)}"
        out.append(masked)
    return "\n".join(out)


def normalize_for_hash(text: str) -> str:
    """Strip volatile switch headers so identical configs keep the same hash."""
    lines = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if any(p.match(line.strip()) for p in _VOLATILE_LINES):
            continue
        lines.append(line.rstrip())
    return "\n".join(lines).strip()


def config_sha256(text: str) -> str:
    return hashlib.sha256(normalize_for_hash(text).encode("utf-8")).hexdigest()


def is_config_change_command(arguments) -> bool:
    """Return True if TACACS+ accounting arguments represent a config change/save."""
    details = accounting_details(arguments or [])
    cmd = (details.get("command") or "").strip()
    if cmd and _CONFIG_CHANGE_RE.search(cmd):
        return True
    if isinstance(arguments, (list, tuple)):
        joined = " ".join(str(a) for a in arguments)
        if re.search(
            r"(?i)\b(?:cmd=write|cmd=wr|cmd=configure|cmd=copy\b.*running-config)\b",
            joined,
        ):
            return True
    return False


def compute_config_diff(old_text: str, new_text: str, *, max_lines: int = 1200) -> dict:
    """Compute unified diff, structured line rows, and exact +/- counts."""
    old_lines = old_text.replace("\r\n", "\n").splitlines()
    new_lines = new_text.replace("\r\n", "\n").splitlines()
    diff_iter = list(
        difflib.unified_diff(
            old_lines,
            new_lines,
            fromfile="previous",
            tofile="current",
            lineterm="",
            n=3,
        )
    )
    added = 0
    removed = 0
    rows = []
    old_no = 0
    new_no = 0
    hunk_re = re.compile(r"^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@")
    for line in diff_iter[2:]:
        if line.startswith("@@"):
            m = hunk_re.match(line)
            if m:
                old_no = int(m.group(1))
                new_no = int(m.group(2))
            if len(rows) < max_lines:
                rows.append(
                    {"type": "hunk", "old_line": None, "new_line": None, "text": line}
                )
        elif line.startswith("+"):
            added += 1
            if len(rows) < max_lines:
                rows.append(
                    {
                        "type": "add",
                        "old_line": None,
                        "new_line": new_no,
                        "text": line[1:],
                    }
                )
            new_no += 1
        elif line.startswith("-"):
            removed += 1
            if len(rows) < max_lines:
                rows.append(
                    {
                        "type": "del",
                        "old_line": old_no,
                        "new_line": None,
                        "text": line[1:],
                    }
                )
            old_no += 1
        else:
            if len(rows) < max_lines:
                rows.append(
                    {
                        "type": "ctx",
                        "old_line": old_no,
                        "new_line": new_no,
                        "text": line[1:] if line.startswith(" ") else line,
                    }
                )
            old_no += 1
            new_no += 1
    return {
        "lines_added": added,
        "lines_removed": removed,
        "rows": rows,
        "truncated": len(diff_iter) > max_lines + 2,
        "unified": "\n".join(diff_iter),
    }


_PROMPT_RE = re.compile(r"(?m)^[^\r\n]{1,64}[#>]\s*$")
MAX_SSH_PROMPT_BYTES = 64 * 1024


async def _read_until_prompt(stream, timeout: float = 5.0) -> str:
    buf = ""
    deadline = asyncio.get_running_loop().time() + timeout
    while True:
        rem = deadline - asyncio.get_running_loop().time()
        if rem <= 0:
            break
        try:
            chunk = await asyncio.wait_for(stream.read(4096), timeout=min(rem, 0.5))
        except asyncio.TimeoutError:
            if _PROMPT_RE.search(buf.replace("\r\n", "\n")):
                break
            continue
        if not chunk:
            break
        buf += str(chunk)
        if len(buf) > MAX_SSH_PROMPT_BYTES:
            raise RuntimeError("Switch prompt/banner output exceeded 64 KiB limit")
        norm = buf.replace("\r\n", "\n")
        if _PROMPT_RE.search(norm) and norm.rstrip().endswith(("#", ">")):
            # Brief drain so any trailing bytes settle before we send the next command
            try:
                extra = await asyncio.wait_for(stream.read(4096), timeout=0.2)
                if extra:
                    buf += str(extra)
                    if len(buf) > MAX_SSH_PROMPT_BYTES:
                        raise RuntimeError(
                            "Switch prompt/banner output exceeded 64 KiB limit"
                        )
            except asyncio.TimeoutError:
                pass
            break
    return buf


async def _read_until(stream, markers: tuple[str, ...], timeout: float) -> str:
    buf = ""
    deadline = asyncio.get_running_loop().time() + timeout
    while True:
        rem = deadline - asyncio.get_running_loop().time()
        if rem <= 0:
            break
        try:
            chunk = await asyncio.wait_for(stream.read(4096), timeout=min(rem, 1.0))
        except asyncio.TimeoutError:
            if buf and any(m in buf for m in markers):
                break
            continue
        if not chunk:
            break
        buf += str(chunk)
        if len(buf) > MAX_SSH_PROMPT_BYTES:
            raise RuntimeError("Switch prompt/banner output exceeded 64 KiB limit")
        if any(m in buf[-160:] for m in markers):
            break
    return buf


_CISCO_END_RE = re.compile(r"(?m)^end\s*$")
_MORE_RE = re.compile(r"(?:\x08+\s*\x08+|--More--(?:\s|\x08)*)")


def _clean_cisco_output(raw: str) -> str:
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    text = _MORE_RE.sub("", text)
    marker = text.find("Building configuration...")
    if marker != -1:
        text = text[marker:]
    else:
        v_idx = text.find("\nversion ")
        if v_idx != -1:
            text = text[v_idx + 1 :]
    # Trim trailing switch prompt after the final standalone `end` line
    matches = list(_CISCO_END_RE.finditer(text))
    if matches:
        text = text[: matches[-1].end()]
    return text.strip()


# Modern algorithms only by default. diffie-hellman-group14-sha1 stays because
# Cisco IOS 15.x (e.g. Catalyst 2960X) offers nothing stronger; RFC 9142 keeps it.
SECURE_KEX_ALGS = (
    "curve25519-sha256",
    "curve25519-sha256@libssh.org",
    "ecdh-sha2-nistp256",
    "ecdh-sha2-nistp384",
    "diffie-hellman-group16-sha512",
    "diffie-hellman-group14-sha256",
    "diffie-hellman-group14-sha1",
)
SECURE_CIPHERS = (
    "chacha20-poly1305@openssh.com",
    "aes256-gcm@openssh.com",
    "aes128-gcm@openssh.com",
    "aes256-ctr",
    "aes192-ctr",
    "aes128-ctr",
)
# Opt-in only (per tenant setting) for very old switch firmware.
LEGACY_KEX_ALGS = (
    "diffie-hellman-group-exchange-sha1",
    "diffie-hellman-group1-sha1",
)
LEGACY_CIPHERS = ("aes256-cbc", "aes192-cbc", "aes128-cbc")
_FINGERPRINT_RE = re.compile(r"^SHA256:[A-Za-z0-9+/]{43}$")
MAX_SSH_CONFIG_BYTES = 2 * 1024 * 1024


class HostKeyMismatchError(RuntimeError):
    """The device presented a different SSH host key than the pinned one."""


def ssh_algorithms(allow_legacy: bool = False) -> tuple[list[str], list[str]]:
    kex = list(SECURE_KEX_ALGS)
    ciphers = list(SECURE_CIPHERS)
    if allow_legacy:
        kex += list(LEGACY_KEX_ALGS)
        ciphers += list(LEGACY_CIPHERS)
    return kex, ciphers


def host_key_matches(expected: str | None, observed: str) -> bool:
    """Trust-on-first-use: no pin accepts any key, otherwise exact match."""
    if not _FINGERPRINT_RE.fullmatch(observed or ""):
        return False
    return expected is None or expected == observed


async def _ssh_pull_async(
    address: str,
    username: str,
    password: str,
    *,
    port: int = 22,
    vendor: str = "cisco_ios",
    enable_password: str = "",
    timeout: float = 30.0,
    expected_fingerprint: str | None = None,
    allow_legacy: bool = False,
    host_key_sink: dict | None = None,
) -> str:
    try:
        import asyncssh
    except ImportError as exc:
        raise RuntimeError("asyncssh is not installed in this environment") from exc

    observed: dict = {}

    class _PinnedClient(asyncssh.SSHClient):
        # Called during key exchange, before any credential is sent.
        def validate_host_public_key(self, host, addr, port, key):
            fingerprint = key.get_fingerprint("sha256")
            observed["key_type"] = key.get_algorithm()
            observed["fingerprint"] = fingerprint
            return host_key_matches(expected_fingerprint, fingerprint)

    kex_algs, ciphers = ssh_algorithms(allow_legacy)
    try:
        conn, _ = await asyncio.wait_for(
            asyncssh.create_connection(
                _PinnedClient,
                address,
                port=port,
                username=username,
                password=password,
                # Empty trust store forces validate_host_public_key for every key.
                known_hosts=([], [], []),
                kex_algs=kex_algs,
                encryption_algs=ciphers,
                connect_timeout=min(timeout, 10.0),
                login_timeout=min(timeout, 10.0),
            ),
            timeout=min(timeout, 10.0),
        )
    except asyncssh.HostKeyNotVerifiable as exc:
        seen = observed.get("fingerprint", "unknown")
        raise HostKeyMismatchError(
            f"SSH host key changed (pinned {expected_fingerprint}, got {seen}); "
            "verify the switch and use Trust new key"
        ) from exc
    if host_key_sink is not None:
        host_key_sink.update(observed)
    try:
        if vendor == "fortigate":
            proc = await conn.create_process("show full-configuration")
            fg_raw = ""
            fg_deadline = asyncio.get_running_loop().time() + timeout
            while True:
                rem = fg_deadline - asyncio.get_running_loop().time()
                if rem <= 0:
                    raise TimeoutError("Timed out reading FortiGate configuration")
                chunk = await asyncio.wait_for(proc.stdout.read(16384), timeout=rem)
                if not chunk:
                    break
                fg_raw += str(chunk)
                if len(fg_raw) > MAX_SSH_CONFIG_BYTES:
                    raise RuntimeError(
                        "Switch configuration output exceeded 2 MiB limit"
                    )
            return fg_raw.strip()

        # Interactive PTY on channel 0 (Cisco IOS only supports a single SSH channel per connection;
        # opening an exec channel first causes Cisco IOS to close/EOF a subsequent PTY channel).
        proc = await conn.create_process(term_type="vt100", term_size=(200, 48))
        banner = await _read_until_prompt(proc.stdout, timeout=6.0)
        if vendor == "aruba_oscx":
            proc.stdin.write("no page\n")
            await proc.stdin.drain()
            await _read_until_prompt(proc.stdout, timeout=3.0)
        else:
            if banner.rstrip().endswith(">") and enable_password:
                if any(ord(c) < 32 or ord(c) == 127 for c in enable_password):
                    raise ValueError("invalid enable password")
                proc.stdin.write("enable\n")
                await proc.stdin.drain()
                pw_prompt = await _read_until(
                    proc.stdout, ("Password:", "password:"), timeout=3.0
                )
                if any(m in pw_prompt for m in ("Password:", "password:")):
                    proc.stdin.write(enable_password + "\n")
                    await proc.stdin.drain()
                    await _read_until_prompt(proc.stdout, timeout=3.0)
            proc.stdin.write("terminal length 0\n")
            await proc.stdin.drain()
            await _read_until_prompt(proc.stdout, timeout=3.0)

        proc.stdin.write("show running-config\n")
        await proc.stdin.drain()
        raw = ""
        deadline = asyncio.get_running_loop().time() + timeout
        idle_after_end = 0
        while True:
            rem = deadline - asyncio.get_running_loop().time()
            if rem <= 0:
                break
            try:
                chunk = await asyncio.wait_for(
                    proc.stdout.read(16384), timeout=min(rem, 2.5)
                )
            except asyncio.TimeoutError:
                norm = raw.replace("\r\n", "\n")
                if (
                    _CISCO_END_RE.search(norm)
                    or "% Invalid input" in norm
                    or "% Authorization failed" in norm
                    or (raw and _PROMPT_RE.search(norm[-120:]))
                ):
                    idle_after_end += 1
                    if idle_after_end >= 1:
                        break
                continue
            if not chunk:
                break
            raw += str(chunk)
            if len(raw) > MAX_SSH_CONFIG_BYTES:
                raise RuntimeError("Switch configuration output exceeded 2 MiB limit")
            tail = raw[-80:]
            if "--More--" in tail:
                proc.stdin.write(" ")
                await proc.stdin.drain()
                continue
            normalized = raw.replace("\r\n", "\n")
            if _CISCO_END_RE.search(normalized) and _PROMPT_RE.search(
                normalized[-120:]
            ):
                break
        try:
            proc.stdin.write("exit\n")
            await proc.stdin.drain()
            proc.stdin.write_eof()
        except Exception:
            pass
        if "% Invalid input" in raw or "% Authorization failed" in raw:
            raise RuntimeError(
                "Switch rejected 'show running-config' (ensure backup SSH account has privilege 15)"
            )
        cleaned = _clean_cisco_output(raw)
        if not cleaned:
            raise RuntimeError(
                f"SSH connected but switch returned empty configuration output (banner={len(banner)}B, raw={len(raw)}B)"
            )
        return cleaned
    finally:
        conn.close()
        await conn.wait_closed()


def fetch_device_config(
    address: str,
    username: str,
    password: str,
    *,
    port: int = 22,
    vendor: str = "cisco_ios",
    enable_password: str = "",
    timeout: float = 30.0,
    expected_fingerprint: str | None = None,
    allow_legacy: bool = False,
    host_key_sink: dict | None = None,
) -> str:
    """Synchronously pull running-config from a network device over SSH."""
    ipaddress.IPv4Address(address)
    if not username or not password:
        raise ValueError("Backup SSH credentials are not configured")
    return asyncio.run(
        _ssh_pull_async(
            address,
            username,
            password,
            port=port,
            vendor=vendor,
            enable_password=enable_password,
            timeout=timeout,
            expected_fingerprint=expected_fingerprint,
            allow_legacy=allow_legacy,
            host_key_sink=host_key_sink,
        )
    )


def _safe_backup_error(exc: Exception) -> str:
    """Map SSH/runtime exceptions to fixed, non-leaking summaries (OWASP CWE-209)."""
    if isinstance(exc, HostKeyMismatchError):
        return "HostKeyMismatchError: SSH host key changed; verify the switch and use Trust new key"
    if isinstance(exc, (TimeoutError, asyncio.TimeoutError)):
        return "TimeoutError: SSH connection timed out"
    if isinstance(exc, ValueError):
        return "SSH backup credentials are not configured"
    if isinstance(exc, ConnectionRefusedError):
        return "SSH connection refused on target port"
    if isinstance(exc, OSError):
        return "SSH network connection failed"
    name = type(exc).__name__
    if name in ("PermissionDenied", "PasswordChangeRequired"):
        return "SSH authentication failed"
    if isinstance(exc, RuntimeError):
        msg = str(exc)
        if "privilege 15" in msg:
            return "Switch rejected 'show running-config' (ensure backup SSH account has privilege 15)"
        if "empty configuration output" in msg:
            return "SSH connected but switch returned empty configuration output"
        if "exceeded 2 MiB limit" in msg:
            return "Switch configuration output exceeded 2 MiB safety limit"
    return "SSH backup failed"


class ConfigBackupService:
    """Tenant-scoped Switch Config Backup, Versioning, and Diff service."""

    def __init__(self, registry, *, fetcher=None):
        self.registry = registry
        self.pool = registry.pool
        self.tenant = registry.tenant
        self.cipher = registry.cipher
        self._fetcher = fetcher or fetch_device_config
        self._audit = PostgresAuditWriter(self.pool, str(self.tenant))
        self._last_acct_time: datetime | None = None
        self._last_sched_day: str | None = None
        self._stop_event = threading.Event()
        self._worker_thread: threading.Thread | None = None
        self._locks_guard = threading.Lock()
        self._device_locks: dict[str, threading.Lock] = {}
        self._backup_all_lock = threading.Lock()
        self._backup_all_running = False

    def _device_lock(self, addr: str) -> threading.Lock:
        with self._locks_guard:
            lock = self._device_locks.get(addr)
            if lock is None:
                lock = threading.Lock()
                self._device_locks[addr] = lock
            return lock

    def _cred_aad(self, kind: str) -> bytes:
        return f"{self.tenant}:backup:{kind}".encode("ascii")

    def _encrypt_secret(self, plaintext: str, kind: str) -> tuple[bytes, bytes]:
        nonce = os.urandom(12)
        ciphertext = self.cipher.encrypt(
            nonce, plaintext.encode("utf-8"), self._cred_aad(kind)
        )
        return nonce, ciphertext

    def _decrypt_secret(
        self, nonce: bytes | None, ciphertext: bytes | None, kind: str
    ) -> str:
        if not nonce or not ciphertext:
            return ""
        try:
            return self.cipher.decrypt(
                bytes(nonce), bytes(ciphertext), self._cred_aad(kind)
            ).decode("utf-8")
        except (InvalidTag, ValueError, UnicodeDecodeError):
            return ""

    def get_settings(self, *, include_credentials_meta: bool = True) -> dict:
        with self.pool.connection() as conn:
            row = conn.execute(
                "SELECT enabled, ssh_username, ssh_password_cipher IS NOT NULL, "
                "enable_password_cipher IS NOT NULL, ssh_port, vendor_profile, "
                "schedule_cron, auto_on_change, retention_count, redact_secrets, updated_at, "
                "allow_legacy_ssh "
                "FROM device_backup_configs WHERE tenant_id=%s",
                (self.tenant,),
            ).fetchone()
        if row is None:
            return {
                "enabled": False,
                "ssh_username": "",
                "has_ssh_password": False,
                "has_enable_password": False,
                "ssh_port": 22,
                "vendor_profile": "cisco_ios",
                "schedule_cron": "0 2 * * *",
                "auto_on_change": True,
                "retention_count": 30,
                "redact_secrets": True,
                "updated_at": None,
                "allow_legacy_ssh": False,
            }
        return {
            "enabled": bool(row[0]),
            "ssh_username": (row[1] or "") if include_credentials_meta else "",
            "has_ssh_password": bool(row[2]),
            "has_enable_password": bool(row[3]),
            "ssh_port": int(row[4]),
            "vendor_profile": row[5],
            "schedule_cron": row[6],
            "auto_on_change": bool(row[7]),
            "retention_count": int(row[8]),
            "redact_secrets": bool(row[9]),
            "updated_at": row[10].isoformat() if row[10] else None,
            "allow_legacy_ssh": bool(row[11]),
        }

    def save_settings(self, actor: str, payload: dict) -> dict:
        if not isinstance(payload, dict):
            raise ValueError("invalid backup settings payload")
        enabled = bool(payload.get("enabled", False))
        ssh_username = str(payload.get("ssh_username", "")).strip()
        if len(ssh_username) > 64 or any(ord(c) < 32 for c in ssh_username):
            raise ValueError("invalid SSH username")
        ssh_port = int(payload.get("ssh_port", 22))
        if not 1 <= ssh_port <= 65535:
            raise ValueError("SSH port must be between 1 and 65535")
        vendor = str(payload.get("vendor_profile", "cisco_ios")).strip()
        if vendor not in VALID_VENDORS:
            raise ValueError("invalid vendor profile")
        schedule_cron = str(payload.get("schedule_cron", "0 2 * * *")).strip()
        if not CRON_RE.fullmatch(schedule_cron) or len(schedule_cron) > 64:
            raise ValueError("invalid cron schedule expression")
        auto_on_change = bool(payload.get("auto_on_change", True))
        retention_count = int(payload.get("retention_count", 30))
        if not 1 <= retention_count <= 365:
            raise ValueError("retention count must be between 1 and 365")
        redact_secrets = bool(payload.get("redact_secrets", True))
        allow_legacy_ssh = payload.get("allow_legacy_ssh", False)
        if not isinstance(allow_legacy_ssh, bool):
            raise ValueError("allow_legacy_ssh must be a boolean")

        new_ssh_pw = payload.get("ssh_password")
        new_en_pw = payload.get("enable_password")
        if new_ssh_pw is not None and (
            not isinstance(new_ssh_pw, str)
            or len(new_ssh_pw) > 256
            or any(ord(c) < 32 or ord(c) == 127 for c in new_ssh_pw)
        ):
            raise ValueError("invalid SSH password")
        if new_en_pw is not None and (
            not isinstance(new_en_pw, str)
            or len(new_en_pw) > 256
            or any(ord(c) < 32 or ord(c) == 127 for c in new_en_pw)
        ):
            raise ValueError("invalid enable password")

        with self.pool.connection() as conn:
            with conn.transaction():
                existing = conn.execute(
                    "SELECT ssh_password_nonce, ssh_password_cipher, "
                    "enable_password_nonce, enable_password_cipher "
                    "FROM device_backup_configs WHERE tenant_id=%s",
                    (self.tenant,),
                ).fetchone()
                ssh_nonce = existing[0] if existing else None
                ssh_cipher = existing[1] if existing else None
                en_nonce = existing[2] if existing else None
                en_cipher = existing[3] if existing else None

                if isinstance(new_ssh_pw, str) and new_ssh_pw:
                    ssh_nonce, ssh_cipher = self._encrypt_secret(new_ssh_pw, "ssh")
                if isinstance(new_en_pw, str):
                    if new_en_pw:
                        en_nonce, en_cipher = self._encrypt_secret(new_en_pw, "enable")
                    elif payload.get("clear_enable_password"):
                        en_nonce, en_cipher = None, None

                conn.execute(
                    """
                    INSERT INTO device_backup_configs (
                        tenant_id, enabled, ssh_username,
                        ssh_password_nonce, ssh_password_cipher,
                        enable_password_nonce, enable_password_cipher,
                        ssh_port, vendor_profile, schedule_cron,
                        auto_on_change, retention_count, redact_secrets,
                        allow_legacy_ssh, updated_at
                    ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,now())
                    ON CONFLICT (tenant_id) DO UPDATE SET
                        enabled=EXCLUDED.enabled,
                        ssh_username=EXCLUDED.ssh_username,
                        ssh_password_nonce=EXCLUDED.ssh_password_nonce,
                        ssh_password_cipher=EXCLUDED.ssh_password_cipher,
                        enable_password_nonce=EXCLUDED.enable_password_nonce,
                        enable_password_cipher=EXCLUDED.enable_password_cipher,
                        ssh_port=EXCLUDED.ssh_port,
                        vendor_profile=EXCLUDED.vendor_profile,
                        schedule_cron=EXCLUDED.schedule_cron,
                        auto_on_change=EXCLUDED.auto_on_change,
                        retention_count=EXCLUDED.retention_count,
                        redact_secrets=EXCLUDED.redact_secrets,
                        allow_legacy_ssh=EXCLUDED.allow_legacy_ssh,
                        updated_at=now()
                    """,
                    (
                        self.tenant,
                        enabled,
                        ssh_username,
                        ssh_nonce,
                        ssh_cipher,
                        en_nonce,
                        en_cipher,
                        ssh_port,
                        vendor,
                        schedule_cron,
                        auto_on_change,
                        retention_count,
                        redact_secrets,
                        allow_legacy_ssh,
                    ),
                )
        self._audit.append(
            source="admin-web",
            actor=str(actor),
            action="config-backup.settings.update",
            target="device_backup_configs",
            result="committed",
            security_context={
                "enabled": enabled,
                "vendor_profile": vendor,
                "auto_on_change": auto_on_change,
                "retention_count": retention_count,
                "allow_legacy_ssh": allow_legacy_ssh,
            },
        )
        return self.get_settings()

    def _load_runtime_credentials(self) -> dict:
        with self.pool.connection() as conn:
            row = conn.execute(
                "SELECT enabled, ssh_username, ssh_password_nonce, ssh_password_cipher, "
                "enable_password_nonce, enable_password_cipher, ssh_port, vendor_profile, "
                "schedule_cron, auto_on_change, retention_count, redact_secrets, "
                "allow_legacy_ssh "
                "FROM device_backup_configs WHERE tenant_id=%s",
                (self.tenant,),
            ).fetchone()
        if row is None:
            return {
                "enabled": False,
                "ssh_username": "",
                "ssh_password": "",
                "enable_password": "",
                "ssh_port": 22,
                "vendor_profile": "cisco_ios",
                "schedule_cron": "0 2 * * *",
                "auto_on_change": True,
                "retention_count": 30,
                "redact_secrets": True,
                "allow_legacy_ssh": False,
            }
        return {
            "enabled": bool(row[0]),
            "ssh_username": row[1] or "",
            "ssh_password": self._decrypt_secret(row[2], row[3], "ssh"),
            "enable_password": self._decrypt_secret(row[4], row[5], "enable"),
            "ssh_port": int(row[6]),
            "vendor_profile": row[7],
            "schedule_cron": row[8],
            "auto_on_change": bool(row[9]),
            "retention_count": int(row[10]),
            "redact_secrets": bool(row[11]),
            "allow_legacy_ssh": bool(row[12]),
        }

    def list_devices(
        self, *, allowed_addresses=None, include_credentials_meta: bool = True
    ) -> dict:
        with self.pool.connection() as conn:
            devices = conn.execute(
                "SELECT host(d.address), d.name, d.enabled, "
                "(SELECT count(*) FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address AND s.status='ok'), "
                "(SELECT s.captured_at FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.status FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.trigger_source FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.triggered_by FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.lines_added FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address AND s.status='ok' "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.lines_removed FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address AND s.status='ok' "
                " ORDER BY s.captured_at DESC LIMIT 1), "
                "(SELECT s.error_summary FROM device_config_snapshots s "
                " WHERE s.tenant_id=d.tenant_id AND s.device_address=d.address "
                " ORDER BY s.captured_at DESC LIMIT 1) "
                "FROM network_devices d "
                "WHERE d.tenant_id=%s AND NOT d.deleted "
                "ORDER BY d.name, d.address",
                (self.tenant,),
            ).fetchall()

        items = []
        for r in devices:
            addr = r[0]
            if allowed_addresses is not None and addr not in allowed_addresses:
                continue
            items.append(
                {
                    "address": addr,
                    "name": r[1],
                    "enabled": bool(r[2]),
                    "version_count": int(r[3] or 0),
                    "last_captured_at": r[4].isoformat() if r[4] else None,
                    "last_status": r[5] or "never",
                    "last_trigger": r[6] or "",
                    "last_changed_by": r[7] or "",
                    "lines_added": int(r[8] or 0),
                    "lines_removed": int(r[9] or 0),
                    "error_summary": r[10] or "",
                }
            )
        return {
            "devices": items,
            "settings": self.get_settings(
                include_credentials_meta=include_credentials_meta
            ),
        }

    def list_snapshots(
        self, device_address: str, *, allowed_addresses=None, limit: int = 50
    ) -> dict:
        addr = str(ipaddress.IPv4Address(device_address))
        if allowed_addresses is not None and addr not in allowed_addresses:
            raise PermissionError("device outside scope")
        bound = max(1, min(200, int(limit)))
        with self.pool.connection() as conn:
            rows = conn.execute(
                "SELECT id, device_name, captured_at, trigger_source, triggered_by, "
                "status, error_summary, config_sha256, line_count, lines_added, lines_removed "
                "FROM device_config_snapshots "
                "WHERE tenant_id=%s AND device_address=%s::inet "
                "ORDER BY captured_at DESC LIMIT %s",
                (self.tenant, addr, bound),
            ).fetchall()
        return {
            "device": addr,
            "snapshots": [
                {
                    "id": str(r[0]),
                    "device_name": r[1],
                    "captured_at": r[2].isoformat(),
                    "trigger_source": r[3],
                    "triggered_by": r[4],
                    "status": r[5],
                    "error_summary": r[6],
                    "config_sha256": r[7],
                    "line_count": int(r[8]),
                    "lines_added": int(r[9]),
                    "lines_removed": int(r[10]),
                }
                for r in rows
            ],
        }

    def get_diff(
        self,
        device_address: str,
        *,
        from_id: str | None = None,
        to_id: str | None = None,
        allowed_addresses=None,
    ) -> dict:
        addr = str(ipaddress.IPv4Address(device_address))
        if allowed_addresses is not None and addr not in allowed_addresses:
            raise PermissionError("device outside scope")

        with self.pool.connection() as conn:
            if to_id:
                to_row = conn.execute(
                    "SELECT id, captured_at, triggered_by, trigger_source, config_text, config_sha256, device_name "
                    "FROM device_config_snapshots "
                    "WHERE tenant_id=%s AND device_address=%s::inet AND id=%s AND status='ok'",
                    (self.tenant, addr, UUID(to_id)),
                ).fetchone()
            else:
                to_row = conn.execute(
                    "SELECT id, captured_at, triggered_by, trigger_source, config_text, config_sha256, device_name "
                    "FROM device_config_snapshots "
                    "WHERE tenant_id=%s AND device_address=%s::inet AND status='ok' "
                    "ORDER BY captured_at DESC LIMIT 1",
                    (self.tenant, addr),
                ).fetchone()

            if to_row is None:
                raise LookupError("no configuration snapshot found")

            if from_id:
                from_row = conn.execute(
                    "SELECT id, captured_at, triggered_by, trigger_source, config_text, config_sha256 "
                    "FROM device_config_snapshots "
                    "WHERE tenant_id=%s AND device_address=%s::inet AND id=%s AND status='ok'",
                    (self.tenant, addr, UUID(from_id)),
                ).fetchone()
            else:
                from_row = conn.execute(
                    "SELECT id, captured_at, triggered_by, trigger_source, config_text, config_sha256 "
                    "FROM device_config_snapshots "
                    "WHERE tenant_id=%s AND device_address=%s::inet AND status='ok' AND captured_at < %s "
                    "ORDER BY captured_at DESC LIMIT 1",
                    (self.tenant, addr, to_row[1]),
                ).fetchone()

        old_text = from_row[4] if from_row else ""
        new_text = to_row[4]
        diff = compute_config_diff(old_text, new_text)
        return {
            "device": addr,
            "device_name": to_row[6],
            "from": (
                {
                    "id": str(from_row[0]),
                    "captured_at": from_row[1].isoformat(),
                    "triggered_by": from_row[2],
                    "trigger_source": from_row[3],
                    "config_sha256": from_row[5],
                }
                if from_row
                else None
            ),
            "to": {
                "id": str(to_row[0]),
                "captured_at": to_row[1].isoformat(),
                "triggered_by": to_row[2],
                "trigger_source": to_row[3],
                "config_sha256": to_row[5],
            },
            "config_text": new_text,
            "diff": diff,
        }

    def get_host_key(self, device_address: str, *, allowed_addresses=None) -> dict:
        addr = str(ipaddress.IPv4Address(device_address))
        if allowed_addresses is not None and addr not in allowed_addresses:
            raise PermissionError("device outside scope")
        with self.pool.connection() as conn:
            row = conn.execute(
                "SELECT key_type, fingerprint_sha256, first_seen, last_seen "
                "FROM device_ssh_host_keys WHERE tenant_id=%s AND device_address=%s::inet",
                (self.tenant, addr),
            ).fetchone()
        if row is None:
            return {"device": addr, "pinned": False}
        return {
            "device": addr,
            "pinned": True,
            "key_type": row[0],
            "fingerprint": row[1],
            "first_seen": row[2].isoformat(),
            "last_seen": row[3].isoformat(),
        }

    def reset_host_key(
        self, device_address: str, *, actor: str, allowed_addresses=None
    ) -> dict:
        """Forget the pinned key so the next backup trusts the device's new key."""
        addr = str(ipaddress.IPv4Address(device_address))
        if allowed_addresses is not None and addr not in allowed_addresses:
            raise PermissionError("device outside scope")
        with self.pool.connection() as conn:
            with conn.transaction():
                old = conn.execute(
                    "DELETE FROM device_ssh_host_keys "
                    "WHERE tenant_id=%s AND device_address=%s::inet "
                    "RETURNING fingerprint_sha256",
                    (self.tenant, addr),
                ).fetchone()
        self._audit.append(
            source="admin-web",
            actor=str(actor),
            action="config-backup.hostkey.reset",
            target=addr,
            result="committed",
            security_context={"previous_fingerprint": old[0] if old else ""},
        )
        return {"device": addr, "pinned": False}

    def backup_device(
        self,
        device_address: str,
        *,
        trigger_source: str = "manual",
        triggered_by: str = "admin",
        actor: str | None = None,
        allowed_addresses=None,
        fetcher=None,
    ) -> dict:
        addr = str(ipaddress.IPv4Address(device_address))
        if allowed_addresses is not None and addr not in allowed_addresses:
            raise PermissionError("device outside scope")
        if trigger_source not in ("manual", "scheduled", "accounting_change"):
            raise ValueError("invalid trigger source")
        with self._device_lock(addr):
            return self._backup_device_locked(
                addr,
                trigger_source=trigger_source,
                triggered_by=triggered_by,
                actor=actor,
                fetcher=fetcher,
            )

    def _backup_device_locked(
        self,
        addr: str,
        *,
        trigger_source: str,
        triggered_by: str,
        actor: str | None,
        fetcher,
    ) -> dict:
        creds = self._load_runtime_credentials()
        with self.pool.connection() as conn:
            dev = conn.execute(
                "SELECT name, enabled FROM network_devices "
                "WHERE tenant_id=%s AND address=%s::inet AND NOT deleted",
                (self.tenant, addr),
            ).fetchone()
            if dev is None:
                raise LookupError("unknown device")
            device_name = dev[0]
            prev = conn.execute(
                "SELECT config_sha256, config_text FROM device_config_snapshots "
                "WHERE tenant_id=%s AND device_address=%s::inet AND status='ok' "
                "ORDER BY captured_at DESC LIMIT 1",
                (self.tenant, addr),
            ).fetchone()
            pin = conn.execute(
                "SELECT fingerprint_sha256 FROM device_ssh_host_keys "
                "WHERE tenant_id=%s AND device_address=%s::inet",
                (self.tenant, addr),
            ).fetchone()
        pinned = pin[0] if pin else None
        host_key: dict = {}

        pull = fetcher or self._fetcher
        snap_id = uuid4()
        try:
            raw = pull(
                addr,
                creds["ssh_username"],
                creds["ssh_password"],
                port=creds["ssh_port"],
                vendor=creds["vendor_profile"],
                enable_password=creds["enable_password"],
                expected_fingerprint=pinned,
                allow_legacy=creds["allow_legacy_ssh"],
                host_key_sink=host_key,
            )
            stored = (
                redact_switch_config(raw)
                if creds["redact_secrets"]
                else raw.replace("\r\n", "\n")
            )
            digest = config_sha256(stored)
            line_count = len(stored.splitlines()) if stored else 0
            if prev is not None and prev[0] == digest:
                status = "unchanged"
                added, removed = 0, 0
                stored_payload = ""
            else:
                status = "ok"
                diff = compute_config_diff(prev[1] if prev else "", stored)
                added = diff["lines_added"]
                removed = diff["lines_removed"]
                stored_payload = stored
            error_summary = ""
        except Exception as exc:
            status = "error"
            digest = ""
            line_count = 0
            added = 0
            removed = 0
            stored_payload = ""
            error_summary = _safe_backup_error(exc)

        with self.pool.connection() as conn:
            with conn.transaction():
                fingerprint = host_key.get("fingerprint", "")
                if host_key_matches(pinned, fingerprint):
                    # First successful contact pins the key; later ones refresh last_seen.
                    conn.execute(
                        "INSERT INTO device_ssh_host_keys "
                        "(tenant_id, device_address, key_type, fingerprint_sha256) "
                        "VALUES (%s,%s::inet,%s,%s) "
                        "ON CONFLICT (tenant_id, device_address) DO UPDATE SET last_seen=now() "
                        "WHERE device_ssh_host_keys.fingerprint_sha256=EXCLUDED.fingerprint_sha256",
                        (
                            self.tenant,
                            addr,
                            str(host_key.get("key_type", ""))[:64] or "unknown",
                            fingerprint,
                        ),
                    )
                conn.execute(
                    """
                    INSERT INTO device_config_snapshots (
                        id, tenant_id, device_address, device_name,
                        trigger_source, triggered_by, status, error_summary,
                        config_sha256, config_text, line_count, lines_added, lines_removed
                    ) VALUES (%s,%s,%s::inet,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                    """,
                    (
                        snap_id,
                        self.tenant,
                        addr,
                        device_name,
                        trigger_source,
                        str(triggered_by)[:128],
                        status,
                        error_summary,
                        digest,
                        stored_payload,
                        line_count,
                        added,
                        removed,
                    ),
                )
                # Prune old snapshots beyond retention_count
                conn.execute(
                    """
                    DELETE FROM device_config_snapshots
                    WHERE tenant_id=%s AND device_address=%s::inet AND id NOT IN (
                        SELECT id FROM device_config_snapshots
                        WHERE tenant_id=%s AND device_address=%s::inet
                        ORDER BY captured_at DESC LIMIT %s
                    )
                    """,
                    (self.tenant, addr, self.tenant, addr, creds["retention_count"]),
                )

        self._audit.append(
            source="admin-web" if trigger_source == "manual" else "config-backup",
            actor=str(actor or triggered_by or "system"),
            action="config-backup.capture",
            target=addr,
            result="success" if status in ("ok", "unchanged") else "error",
            security_context={
                "target_name": device_name,
                "trigger_source": trigger_source,
                "triggered_by": str(triggered_by)[:128],
                "status": status,
                "lines_added": added,
                "lines_removed": removed,
            },
        )
        return {
            "id": str(snap_id),
            "device": addr,
            "device_name": device_name,
            "status": status,
            "error_summary": error_summary,
            "lines_added": added,
            "lines_removed": removed,
            "line_count": line_count,
        }

    def backup_all(
        self,
        *,
        trigger_source: str = "manual",
        triggered_by: str = "admin",
        actor: str | None = None,
        allowed_addresses=None,
        fetcher=None,
    ) -> dict:
        with self.pool.connection() as conn:
            rows = conn.execute(
                "SELECT host(address) FROM network_devices "
                "WHERE tenant_id=%s AND enabled AND NOT deleted ORDER BY address",
                (self.tenant,),
            ).fetchall()
        results = []
        for (addr,) in rows:
            if allowed_addresses is not None and addr not in allowed_addresses:
                continue
            results.append(
                self.backup_device(
                    addr,
                    trigger_source=trigger_source,
                    triggered_by=triggered_by,
                    actor=actor,
                    allowed_addresses=allowed_addresses,
                    fetcher=fetcher,
                )
            )
        return {"results": results, "count": len(results)}

    def start_backup_all_async(
        self,
        *,
        trigger_source: str = "manual",
        triggered_by: str = "admin",
        actor: str | None = None,
        allowed_addresses=None,
    ) -> dict:
        """Dispatch backup_all on a single daemon thread so WSGI workers never block."""
        with self._backup_all_lock:
            if self._backup_all_running:
                return {"status": "already_running", "queued": False}
            self._backup_all_running = True

        def _run():
            try:
                self.backup_all(
                    trigger_source=trigger_source,
                    triggered_by=triggered_by,
                    actor=actor,
                    allowed_addresses=allowed_addresses,
                )
            except Exception:
                pass
            finally:
                with self._backup_all_lock:
                    self._backup_all_running = False

        threading.Thread(target=_run, name="config-backup-all", daemon=True).start()
        return {"status": "queued", "queued": True}

    def poll_accounting_changes(self, *, fetcher=None) -> list[dict]:
        """Inspect recent TACACS+ accounting records and auto-backup changed switches."""
        creds = self._load_runtime_credentials()
        if not creds["enabled"] or not creds["auto_on_change"]:
            return []
        if not creds["ssh_username"] or not creds["ssh_password"]:
            return []

        now = datetime.now(timezone.utc)
        since = self._last_acct_time or now
        with self.pool.connection() as conn:
            rows = conn.execute(
                "SELECT occurred_at, username, device_id, arguments "
                "FROM accounting_records "
                "WHERE tenant_id=%s AND occurred_at > %s "
                "ORDER BY occurred_at ASC LIMIT 200",
                (self.tenant, since),
            ).fetchall()
        self._last_acct_time = now
        if not rows:
            return []

        to_backup: dict[str, str] = {}
        for occurred_at, username, device_id, arguments in rows:
            if occurred_at and (
                self._last_acct_time is None or occurred_at > self._last_acct_time
            ):
                self._last_acct_time = occurred_at
            if is_config_change_command(arguments):
                try:
                    ip = str(ipaddress.IPv4Address(str(device_id).strip()))
                except ValueError:
                    continue
                to_backup[ip] = str(username or "tacacs-user")

        outcomes = []
        for ip, user in to_backup.items():
            try:
                outcomes.append(
                    self.backup_device(
                        ip,
                        trigger_source="accounting_change",
                        triggered_by=user,
                        fetcher=fetcher,
                    )
                )
            except Exception as exc:
                LOG.warning(
                    "Auto-backup on accounting change failed for %s: %s", ip, exc
                )
        return outcomes

    def start_background_worker(self) -> None:
        """Start lightweight background daemon for event-driven + daily backups."""
        if self._worker_thread is not None and self._worker_thread.is_alive():
            return
        self._last_acct_time = datetime.now(timezone.utc)

        def _loop():
            while not self._stop_event.wait(30.0):
                try:
                    self.poll_accounting_changes()
                    creds = self._load_runtime_credentials()
                    if (
                        creds["enabled"]
                        and creds["ssh_username"]
                        and creds["ssh_password"]
                    ):
                        # Simple daily cron hour check (UTC+07:00)
                        parts = creds["schedule_cron"].split()
                        if (
                            len(parts) == 5
                            and parts[0].isdigit()
                            and parts[1].isdigit()
                        ):
                            now_vn = datetime.fromtimestamp(
                                time.time() + 7 * 3600, timezone.utc
                            )
                            today_key = now_vn.strftime("%Y-%m-%d")
                            if (
                                self._last_sched_day != today_key
                                and now_vn.hour == int(parts[1])
                                and now_vn.minute >= int(parts[0])
                            ):
                                self._last_sched_day = today_key
                                self.backup_all(
                                    trigger_source="scheduled",
                                    triggered_by="scheduler",
                                )
                except Exception as exc:
                    LOG.debug("Config backup worker cycle skipped: %s", exc)

        self._worker_thread = threading.Thread(
            target=_loop, name="tnac-config-backup", daemon=True
        )
        self._worker_thread.start()
