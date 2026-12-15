# TNAC+ v1.6.3

**English** · [Tiếng Việt](README.vi.md)

[MIT License](LICENSE) · [Responsible use and disclaimer](DISCLAIMER.md)

TNAC+ gives network engineers a web console to manage device access, back up and diff switch configurations, review administrator sessions and search operational Syslog. Operators can send alerts to Slack or Mattermost.

**[Artex Pentest & Security Assurance](ARTEX-PENTEST.md)** · **[Security validation](SECURITY-VALIDATION.md)** · [CI results by commit](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) · [Reproduce tests and image scans](TESTING.md)

> [!TIP]
> **Continuous CI Security Verification:** Every commit and release is automatically verified in [GitHub Actions](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) using **Gitleaks** (secret scan), **Semgrep** (SAST Python/JS/TS/OWASP Top 10), **Ruff Bandit (`S`)**, **pip-audit**, **Trivy** (0 Critical / 0 High container CVEs), and **560+ real PostgreSQL & security tests** (public scan artifacts uploaded per run). An additional autonomous **[ARTEX](https://github.com/BaaRai/ARTEX)** pentest report covers **`v1.4.2`** in **[ARTEX-PENTEST.md](ARTEX-PENTEST.md)**; features added from `v1.5.0+` (Web RBAC, Switch Config SSH Backup) are verified via the continuous CI scanners and regression suite above. Always deploy TNAC+ inside an isolated Management VLAN / OOB network — do not expose TCP/49 or HTTPS/8443 directly to the public Internet.

### What's New in v1.6.0
- **Switch Config Auto-Backup & Diff (`041_config_backups.sql`):** Scheduled daily SSH backups and automatic on-change snapshots triggered by TACACS+ command accounting (`configure terminal`, `write memory`, `commit`) with operator attribution, AES-256-GCM encrypted SSH credentials, automatic `<REDACTED>` secret masking, SHA-256 deduplication, and an interactive `+`/`-` Diff & `.cfg` viewer.
- **Full End-to-End Device Scope RBAC:** Device-scoped Web Console accounts are now strictly filtered across **Overview Dashboard**, **Devices**, **Device Groups**, **Config Backups**, **AAA Logs**, **Accounting**, **Reports**, and **Device Syslog**.
- **Custom Neumorphism Soft UI (Light & Dark Mode):** Line-free Overview Dashboard with `24h / 7d / 30d` synchronized AAA Activity and Top Failed Auth, seamless animated accordion sidebar, and unified compact enterprise list pages.

> [!IMPORTANT]
> **Cisco switch integration verified.** TNAC+ has been tested on a Cisco Catalyst 2960X in the lab for TACACS+ sign-in, EXEC authorization, session and command accounting, and receipt of operational Syslog. Compatibility depends on the switch model, OS, firmware and configuration.
>
> **Need help integrating another vendor?** If you cannot get it working, email **[lehoangtuansang@gmail.com](mailto:lehoangtuansang@gmail.com)** with the vendor, model, OS/firmware, desired feature and a redacted error or log sample. These reports help resolve integration issues, broaden tested coverage and improve TNAC+ for everyone.

> [!WARNING]
> **TACACS+ TCP/49 Deployment Hardening:** Legacy TACACS+ (TCP/49, [RFC 8907 §10](https://www.rfc-editor.org/rfc/rfc8907.html#section-10)) uses MD5/XOR obfuscation rather than TLS. Always run TCP/49 inside an isolated **Management VLAN / OOB network** (or **IPsec / WireGuard** over WAN), restrict TCP/49 and HTTPS/8443 on your firewall, and use **16–24+ char random secrets** separated by security zone. See [SECURITY.md](SECURITY.md) for details.

## Fresh installation on Ubuntu

Clone the default branch below for the current installer.

Use an amd64 Ubuntu VM (**Ubuntu 24.04 LTS** recommended, which includes Python 3.12) with Python 3.12 or later and `venv`, Docker Engine, Buildx, Compose v2, and a management IPv4 address. The VM needs Internet access to fetch base images and dependencies.

<details>
<summary><strong>Missing prerequisites?</strong> Click to install Python 3.12+ (<code>venv</code>), <code>git</code>, and Docker Engine / Buildx / Compose v2 on Ubuntu</summary>

```bash
# 1. Install base packages (Python 3.12+, venv, git, unzip, iproute2, curl)
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git unzip iproute2 python3 python3-venv python3-pip

# 2. Add Docker's official APT repository and install Docker Engine + Buildx + Compose v2
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

# 3. Verify all prerequisites (Python must be >= 3.12)
python3 --version
docker --version
docker buildx version
docker compose version
```

> If you are on Ubuntu 22.04 LTS (which ships with Python 3.10), upgrade to **Ubuntu 24.04 LTS** or install Python 3.12 (`python3.12` + `python3.12-venv`) before running `install.sh`.

</details>

```bash
git clone https://github.com/Inoji00/TNAC-.git 'TNAC+'
cd 'TNAC+'
sudo bash install.sh
sudo bash tnac status
```

When prompted, enter the CIDR containing the VM's IPv4 address. Open the HTTPS URL shown by the installer. Run `sudo bash tnac credentials` in a private terminal to retrieve the initial credentials, then change the password after signing in.

## Deployment architecture

Three endpoints on the management IP serve different clients. Web Admin reads Syslog through a read-only volume mount.

```mermaid
flowchart LR
    Browser -->|HTTPS 8443| Proxy -->|Unix socket| Admin["Web Admin"]
    Device -->|TACACS+ TCP 49| AAA
    Device -->|Syslog UDP 514| Collector
    AAA --> PG[(PostgreSQL)]
    Admin --> PG
    Collector --> Logs[(Syslog volume)]
    Admin -->|read only| Logs
```

## Verify the installation

Check container health with `sudo bash tnac status`, then sign in to Web Admin. Use a test account to open a new SSH session to a registered device and check its authentication result in AAA logs. Enable command accounting on the device to see individual commands. For Syslog, send an event and search for its source IP in **Device Syslog**.

```mermaid
flowchart TD
    S["Device AAA requests"] --> A["Authentication: check credentials"]
    S --> E["EXEC authorization: resolve group mapping"]
    S --> C["Command authorization: evaluate active policy"]
    S --> R["Accounting: record session or command"]
```

Device configuration determines which requests are sent. EXEC access through a group mapping can operate independently of command authorization.

## Guides

- [Installation and HTTPS verification](INSTALL.md)
- [Operations CLI and troubleshooting](OPERATIONS.md)
- [Security controls, CVE patch status, and test coverage](SECURITY.md)
- [Upgrade an existing v1.0 appliance](UPGRADE.md)
- [Release history](CHANGELOG.md)
- [Connect a Cisco switch to TNAC+ (English / Tiếng Việt)](CISCO-AAA.md)
- [Device Syslog deployment and rollback](DEVICE-SYSLOG.md)
