# TNAC+

**English** · [Tiếng Việt](README.vi.md)

[![Release](https://img.shields.io/github/v/release/Inoji00/TNAC-?style=flat-square&color=4f6bed)](https://github.com/Inoji00/TNAC-/releases)
[![CI & Security Gate](https://img.shields.io/github/actions/workflow/status/Inoji00/TNAC-/ci.yml?branch=main&style=flat-square&label=CI%20%26%20Security)](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Ubuntu-24.04%20LTS%20%7C%20Docker%20Compose%20v2-38bdf8?style=flat-square)](#quick-start-ubuntu-2404-lts)

**TNAC+** is a self-hosted **TACACS+ AAA**, **Switch Config Auto-Backup**, **Compliance Reporting**, and **Device Syslog** appliance for network infrastructure teams. It runs locally on Ubuntu via Docker Compose with a bilingual (English / Vietnamese) HTTPS administration console.

> [!IMPORTANT]
> **Deployment Boundary & Interoperability:** Deploy TNAC+ strictly inside an isolated **Management VLAN** or **Out-of-Band (OOB)** network — never expose TACACS+ (`TCP/49`), Syslog (`UDP/514`), or Web Admin (`HTTPS/8443`) directly to the public Internet. Verified on lab **Cisco Catalyst 2960X** hardware; always validate AAA policies and retain an independent local console/OOB recovery account before production cutover.

---

## Core Capabilities (`v1.6.5`)

| Area | What TNAC+ Provides |
| --- | --- |
| **TACACS+ AAA & Policy Engine** | Authentication, EXEC & Command Authorization, and Command Accounting (`TCP/49`) with versioned policies, approval workflow, offline simulation, and **Device Access Groups** (encrypted shared secrets & inherited privilege mappings). |
| **Granular Web RBAC & Device Scope** | Unified account model (`Admin`, `Read-Only`, `Custom`) with per-module feature permissions and strict **Device Group / Device IP isolation** enforced across Dashboard, Devices, Config Backups, AAA Logs, Syslog, and Compliance Reports. |
| **Switch Config Auto-Backup & Diff** | Scheduled daily snapshots and automatic **on-change backups** triggered by TACACS+ config commands, with **SSH TOFU host-key pinning**, automatic secret redaction (`<REDACTED>`), deduplication, and interactive line-by-line **Config Diff** (`Cisco IOS/IOS-XE`, `Aruba OS-CX`, `FortiGate`, `Generic`). |
| **Compliance Reports (CSV / HTML / Webhook)** | Weekly (`7d`) and Monthly (`30d`) compliance summaries covering auth pass/fail rates, top failed logins, redacted configuration changes, backup health, and restricted accounts — exportable as spreadsheet-safe **CSV**, standalone **HTML**, or scheduled **Slack / Mattermost** digests. |
| **Standalone Device Syslog** | Operational IPv4 Syslog collection (`UDP/514`) for managed and unmanaged switches, routers, and firewalls with device profiles, searchable Web console view, 30-day retention, and daily archives. |
| **Slack & Mattermost Alerts** | Near-realtime notifications for logins, redacted commands, account lockouts, auth failure bursts, and host/service health thresholds over verified outbound HTTPS. |
| **Modern Bilingual Console** | Light & Dark Neumorphism Web UI (`HTTPS/8443`), full **English / Tiếng Việt** support, contextual `i` help tips, and a built-in **Integrations → Documentation** hub with a live Switch CLI generator. |

---

## Architecture & Traffic Boundaries

```mermaid
flowchart LR
    Admin["Network Admin Browser"] -- "HTTPS :8443" --> Appliance
    Devices["Switches / Routers / Firewalls"] <-- "TACACS+ TCP :49 (AAA)" --> Appliance
    Devices -- "Syslog UDP :514" --> Appliance
    Appliance -- "SSH TCP :22 (TOFU Backup)" --> Devices
    Appliance -- "Outbound HTTPS" --> Webhook["Slack / Mattermost"]

    subgraph Appliance ["TNAC+ Appliance (Management VLAN / OOB)"]
        Console["Web Console & RBAC"]
        AAA["TACACS+ AAA & Policy Engine"]
        Backup["Config Backup & Diff"]
        Syslog["Device Syslog Collector"]
        Store[("Encrypted Database & Log Archive")]
        Console --- Store
        AAA --- Store
        Backup --- Store
        Syslog --- Store
    end
```

### Change, Backup & Compliance Loop

```mermaid
flowchart LR
    Login["Engineer SSH Login"] --> Auth["TACACS+ AuthN & AuthZ"]
    Auth --> Cmd["Config Change Recorded (Accounting)"]
    Cmd --> Snap["Auto SSH Config Backup (TOFU + Redact + Diff)"]
    Snap --> Audit["Audit Trail & Compliance Report (CSV / HTML)"]
    Audit --> Notify["Slack / Mattermost Alert & Scheduled Digest"]
```

---

## Quick Start (Ubuntu 24.04 LTS)

**Requirements:** `amd64` Linux VM (`Ubuntu 24.04 LTS`), `Python 3.12+` with `venv`, `Docker Engine` + `Buildx` + `Compose v2`, `git`, `unzip`, `iproute2`, and a dedicated Management IPv4 address.

<details>
<summary>Install prerequisites on a fresh Ubuntu 24.04 LTS VM</summary>

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git unzip iproute2 python3 python3-venv
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

</details>

### 1. Clone and install

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git TNAC
cd TNAC
sudo bash install.sh
```

*(You can also pass your management subnet directly, e.g. `sudo bash install.sh 192.0.2.0/24`, or download the verified `TNAC-v1.6.5.zip` archive from [GitHub Releases](https://github.com/Inoji00/TNAC-/releases).)*

### 2. Verify services & sign in

```bash
sudo bash tnac status
sudo bash tnac credentials
```

Run `credentials` in a private terminal, open `https://<your-mgmt-ip>:8443/`, change the initial password, and verify all services report healthy on **Overview**.

### 3. Onboard your first switch

1. Open **Network Devices → Devices** to register the switch source IPv4 and TACACS+ shared secret.
2. Open **Identity & Access → Users** to create a device user and assign EXEC privileges under **Device Permissions**.
3. Open **Integrations → Documentation** (or [Cisco IOS AAA Guide](docs/CISCO-AAA.md)) to copy the CLI template for your switch, then verify logins in **Logs & Monitoring → AAA Logs**.

---

## Security & Continuous Assurance

- **Defense-in-Depth:** Server-side RBAC & Device Scope enforcement on every API, encrypted secrets at rest (`AES-256-GCM`), Argon2id password hashing, TLS 1.3 Web Admin with strict security headers & CSRF protection, SSH TOFU host-key pinning for switch backups, and spreadsheet/XSS-safe report exports.
- **Automated CI Verification:** Every push and release runs automated Python, real PostgreSQL, Docker Compose, TypeScript strict, and UI tests alongside **Gitleaks**, **Semgrep OWASP SAST**, **Ruff Security (`S`)**, **pip-audit**, and **Trivy** (`0 Critical / 0 High`).
- See [SECURITY.md](SECURITY.md) for deployment hardening, security architecture, and private vulnerability reporting.

---

## Documentation Hub

| Category | English | Tiếng Việt |
| --- | --- | --- |
| **Installation** | [Install on Ubuntu](docs/INSTALL.md) | [Cài đặt trên Ubuntu](docs/INSTALL.vi.md) |
| **Switch AAA Setup** | [Cisco IOS AAA Guide](docs/CISCO-AAA.md) | [Hướng dẫn Cisco IOS AAA](docs/CISCO-AAA.vi.md) |
| **Device Syslog** | [Device Syslog Guide](docs/DEVICE-SYSLOG.md) | [Hướng dẫn Device Syslog](docs/DEVICE-SYSLOG.vi.md) |
| **Day-2 Operations** | [Operations, Alerts & Recovery](docs/OPERATIONS.md) | [Vận hành, Cảnh báo & Khôi phục](docs/OPERATIONS.vi.md) |
| **Upgrading** | [Upgrade Guide (`v1.6.5`)](docs/UPGRADE.md) | [Hướng dẫn nâng cấp (`v1.6.5`)](docs/UPGRADE.vi.md) |
| **Security Policy** | [Security & Hardening](SECURITY.md) | [Chính sách & Bảo mật](SECURITY.vi.md) |
| **Verification & CI** | [Reproduce Tests & Scans](docs/TESTING.md) | [Tái lập kiểm thử & Quét bảo mật](docs/TESTING.vi.md) |
| **Releases & Legal** | [Changelog](CHANGELOG.md) · [Disclaimer](docs/DISCLAIMER.md) · [MIT License](LICENSE) | [Lịch sử thay đổi](CHANGELOG.vi.md) · [Miễn trừ trách nhiệm](docs/DISCLAIMER.vi.md) |

---

## Feedback & Issue Reporting

- Bug reports & feature requests: [GitHub Issues](https://github.com/Inoji00/TNAC-/issues) *(always redact IPs, shared keys, passwords, and logs before posting)*.
- Security vulnerabilities: Report privately via [GitHub Security Advisories](https://github.com/Inoji00/TNAC-/security/advisories/new) — see [SECURITY.md](SECURITY.md).
