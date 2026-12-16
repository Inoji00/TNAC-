# Security Policy & Architecture

**English** · [Tiếng Việt](SECURITY.vi.md)

## Supported Versions

| Version | Security Updates |
| --- | --- |
| `v1.6.x` (latest: `v1.6.5`) | Actively maintained |
| `< v1.6.0` | Upgrade to the latest `v1.6.x` release |

---

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Please report security issues privately using **[GitHub Private Vulnerability Reporting](https://github.com/Inoji00/TNAC-/security/advisories/new)**.

Include:
- Affected release version or commit SHA.
- Clear steps to reproduce and estimated impact.
- Redacted sample logs or configuration (never include real passwords, TACACS+ shared keys, webhook URLs, private certificates, or internal network addresses).

---

## Deployment Hardening Requirements

TNAC+ is designed for **isolated Management VLAN / Out-of-Band (OOB)** environments:

1. **Network Isolation:** Restrict inbound `TCP/49` (TACACS+) and `UDP/514` (Device Syslog) strictly to managed network device subnets, and restrict `HTTPS/8443` (Web Admin) strictly to administrator management workstations or VPNs. Never expose any TNAC+ port directly to the public Internet.
2. **Protocol Considerations (RFC 8907):** Classic TACACS+ uses MD5-based body obfuscation rather than TLS. Keep `TCP/49` traffic inside a trusted management network, IPsec tunnel, or OOB segment, and assign unique high-entropy shared keys per device or device group.
3. **Web Admin TLS:** Replace the default installation certificate with a certificate issued by your internal PKI / trusted CA using `sudo bash tnac rebind` (see [Operations](docs/OPERATIONS.md)).
4. **Device Recovery:** Always maintain a verified local console/OOB recovery account on every switch, router, and firewall before enabling TACACS+ authentication or authorization.
5. **Backups & Secrets:** Protect PostgreSQL backups and alert configuration volumes with restricted access and encryption at rest.

---

## Security Controls Overview (`v1.6.5`)

- **Authentication & Sessions:** Argon2id password hashing, strong password policy enforcement, automatic temporary lockout on repeated failed attempts, constant-time token checks, `HttpOnly` + `Secure` + `SameSite=Strict` session cookies, strict same-origin and CSRF token verification on state-changing requests, and rate limiting.
- **Authorization & Tenant / Scope Isolation:** Least-privilege database roles, server-side RBAC feature gates on every Web API, strict **Device Group / Device IP scoping** across Devices, Config Backups, Dashboard, AAA Logs, Syslog, and Compliance Reports, and conditional UI rendering with zero hidden privileged DOM elements.
- **Secrets & Config Backup Protection:** AES-256-GCM encryption for stored TACACS+ keys and SSH backup credentials, write-only secret handling on standard list APIs, **SSH Trust-On-First-Use (TOFU)** host-key pinning with MITM rejection, legacy weak SSH algorithms disabled by default, bounded memory stream limits, and automatic secret redaction (`<REDACTED>`) prior to snapshot storage.
- **Web & Export Defenses:** TLS 1.3 Web Admin, strict HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), XSS-escaped HTML reports, and spreadsheet formula-injection neutralization on all CSV exports.
- **Outbound Webhook Safety:** Strict HTTPS-only webhook validation, no HTTP redirects, host allowlisting for self-hosted Mattermost instances, redacted error summaries, and non-blocking delivery isolation.

---

## Automated Security Verification

Every commit and tagged release is verified through the [Tests and image security](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) workflow:

- **Static & Secret Analysis:** **Gitleaks** secret scanning, **Semgrep** OWASP Top 10 SAST (Python & TypeScript), and **Ruff Security (`S`)** linting.
- **Dependency & Container Scanning:** **pip-audit** for Python dependencies and **Trivy** vulnerability scanning on both built application and PostgreSQL container images with a strict **`0 Critical / 0 High`** release gate.
- **Functional & Security Regression Tests:** Automated unit, real PostgreSQL integration, Docker Compose smoke, TypeScript strict, and Console UI regression suites.

See [Reproduce Tests & Scans](docs/TESTING.md) to run these checks locally against any commit or release.
