# Changelog

**English** · [Tiếng Việt](CHANGELOG.vi.md)

## v1.6.5 — 2026-12-16

- **Scheduled & On-Demand Compliance Reports (CSV / HTML / Webhook):** Add `compliance_report.py` and `GET /api/compliance-report?window=7d|30d&format=json|csv|html` plus `POST /api/compliance-report/send` to summarize weekly/monthly authentication pass/fail rates, top failed logins, redacted switch configuration-change commands, config backup results (`ok` + `unchanged`), and locked/disabled accounts (strictly isolated by Device Scope and RBAC feature flags), with spreadsheet-safe CSV export, XSS-escaped standalone HTML export, manual Slack/Mattermost Webhook delivery, and optional scheduled weekly/monthly digests (`Alerts & Webhooks`, preserving deduplication state across config revisions).
- **Level-0 Security & Scope Hardening:** Block cross-scope `access_group_id` mutations on `POST /api/devices`; filter `GET /api/logs?kind=issues` and `/api/reports?kind=issues` to `source='tacacs'` when `logs.audit.view` is absent; enforce `allowed_addresses` filtering on `GET /api/identities/list` without fail-open fallback; cap distinct syslog archive source directories at `MAX_ARCHIVE_SOURCES = 4096`; align `repeat_minutes` validation (`5–1440` min) with backend thresholds.
- **100% Strict TypeScript Across All Frontend Addons:** Remove all `// @ts-nocheck` directives from `alerts.ts`, `config-backups.ts`, `overview-dashboard.ts`, `web-admins.ts`, and `theme-runtime.ts`, add `compliance-report.ts` with request-cancellation guards and full EN/VI translations, and verify zero `tsc --noEmit` strict errors plus byte-for-byte bundle parity.

## v1.6.4 — 2026-12-16

- **Web RBAC & Device Scope Hardening:** Enforce `_web_gate("system.manage")` across all policy lifecycle & simulation endpoints (`_get_policy`, `_handle_simulation_reports`, `_handle_policies`) and `/api/identities/console-access`; block scoped operators from adding out-of-scope switch IPs via `/api/device-access-groups` (`add_device`, `remove_device`, `device_addresses`) or modifying global `/api/config-backups/settings`; enforce per-`kind` log stream permissions on `/api/logs` & `/api/reports`; push `allowed_addresses` into SQL `WHERE` on `GET /api/devices` and `GET /api/audit`; gate `/api/inventory`, `POST /api/devices` (`network.manage`), and filter `/api/device-syslog/profiles` by scope.
- **SSH Config Backup, TACACS+ Rate-Limiter & Syslog Hardening:** Enforce `MAX_SSH_CONFIG_BYTES` (2 MiB) on FortiGate streaming pulls and `64 KiB` caps on PTY banner/prompt reads; reject control characters (`\r`/`\n`) in SSH/enable passwords and verify password prompts before sending `enable_password`; expand switch secret redaction (FortiGate `set key ENC`, Cisco `key 6`, `pre-shared-key address`, SNMPv3 `auth` + `priv aes`, NTP, OSPF, BGP); add per-device locks, rate-limiting, and non-blocking `202 Accepted` background execution for `Backup All`; fix TACACS+ TCP/49 rate-limiter short-circuit order in `server.py`; add UDP Syslog ingestion rate limits, `500,000` row cap, and empty archive directory pruning; preserve existing `access_mappings` when `null` is submitted during device edits.
- **100% Unified Frontend Source & UI Fixes:** Unify `src/tacacs_appliance/console/console.js` directly into `frontend/src/main.tsx` (adding `frontend/src/slack-alerts.tsx`, syncing 212 Vietnamese strings, restoring `#/devices?status=enabled` deep link, `TnacConnectionGuide`, `Session ID` accounting filter, and missing profile/activity-log CSS rules), fix `resetHostKey()` (`loadAll()`) and hide global Backup Settings from scoped operators in `config-backups.ts`, enforce byte-for-byte esbuild parity for both `console.js` and `web-admins.js` in `frontend/test-addons.mjs`, and expand Ruff CI lint/format checks across `src`, `scripts`, and `tests`.

## v1.6.3 — 2026-12-15

- **SSH Backup Memory-Exhaustion Guard:** Enforce a strict `2 MiB` output cap (`MAX_SSH_CONFIG_BYTES`) while reading switch configuration streams in `config_backup.py` and map limit violations to a fixed non-leaking error summary.
- **Continuous CI SAST & Secret Scanning:** Integrate checksum-verified **Gitleaks `8.30.1`** (`.gitleaks.toml`) and **Semgrep OWASP SAST** (`p/python`, `p/javascript`, `p/typescript`, `p/owasp-top-ten`) directly into `.github/workflows/ci.yml` with public JSON scan artifacts on every run.
- **Transparent Security Documentation:** Clarify exact verification scope in `README.md` and `README.vi.md` (separating the `v1.4.2` ARTEX pentest report from continuous CI scanners and reiterating isolated Management VLAN / OOB deployment guidance).

## v1.6.2 — 2026-12-14

- **OWASP Security Hardening & Zero Hidden-DOM Leakage:** Remove all hidden off-screen page/fieldset mounts from the DOM in `console.js` and `frontend/src/workspace.tsx` (strict conditional rendering gated by RBAC); hide `ssh_username` from Read-Only (`network.view`) callers; sanitize Config Backup API & SSH errors against CWE-209 raw exception leakage; add `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` headers across both `admin_api.py` and `admin_console.py`.
- **Reorganized Sidebar & Standalone Device Syslog:** Restructure navigation into clear operational groups (`Overview`, `Network Devices`, `Identity & Access`, `Logs & Monitoring`, standalone top-level `Device Syslog`, `System Settings`, and `Integrations`), removing the redundant `System Health` page from the sidebar.
- **Integrations → Documentation:** Add an in-console bilingual operator guide with 5 tabs (Quick Start, live dynamic Switch CLI generator for Cisco IOS / Aruba OS-CX / FortiGate using safe RFC 5737 example IPs, Config Backup & SSH TOFU guide, Slack/Mattermost & Syslog guide, and RBAC & Troubleshooting table) plus quick search.
- **Full Bilingual EN/VI Coverage & Compact Info Tooltips:** Add 155+ missing Vietnamese translations across Sidebar, Overview, Alerts, and Config Backups, and introduce a shared `TnacInfoTip` (`i`) tooltip across configuration screens.
- **Modular TypeScript Frontend Architecture:** Refactor `web-admins.js` into modular TypeScript sources under `frontend/src/addons/` (`types.ts`, `info-tip.ts`, `documentation.ts`, `sidebar-enhancer.ts`, `config-backups.ts`, `alerts.ts`, `overview-dashboard.ts`, `web-admins.ts`, `theme-runtime.ts`) bundled via `npm run build:addons` and verified by `frontend/test-addons.mjs`.

## v1.6.1 — 2026-12-14

- Harden **Switch Config Backup SSH** (`042_config_backup_hostkeys.sql`): enforce Trust-On-First-Use (TOFU) SSH host-key pinning in `device_ssh_host_keys` during key exchange before credentials are sent, block MITM/key changes with `HostKeyMismatchError`, and add `/api/config-backups/hostkey` plus a **Trust new key** button in the console.
- Disable legacy SSH algorithms (`diffie-hellman-group1-sha1`, `aes-cbc`) by default and expose an opt-in **Allow legacy SSH algorithms** toggle in Backup Settings for older switch firmware.
- Update `scripts/update_config_backups.py` to upgrade both `v1.5.x` and `v1.6.0` deployments atomically through migrations `041` and `042`.
- Add PostgreSQL integration and RBAC API tests for Config Backup host-key pinning, diffing, and scope enforcement; add `.gitattributes` to enforce LF line endings; clarify ARTEX pentest scope in `README*.md`.

## v1.6.0 — 2026-12-11

- Add **Switch Configuration Auto-Backup & Diff** (`041_config_backups.sql` + `scripts/update_config_backups.py`): scheduled daily SSH running-config pulls, automatic on-change capture triggered by TACACS+ command accounting (`configure terminal`, `write memory`, `copy running-config startup-config`, `commit`) with operator attribution, AES-256-GCM encrypted SSH credentials, automatic secret redaction (`<REDACTED>`), volatile-header SHA-256 deduplication, and retention pruning.
- Add **Network Devices → Config Backups** console view: KPI filter chips, per-device manual backup, global Backup Settings modal (`Cisco IOS / IOS-XE`, `Aruba OS-CX`, `FortiGate`, `Generic`), and a **Config History & Diff** viewer with side-by-side line numbers, unified `+`/`-` diff, Full Config tab, Copy, and `.cfg` Download.
- Fix Cisco Catalyst IOS single-channel SSH PTY capture (`terminal length 0` + `--More--` handling on channel 0) and verified full running-config capture on lab Cisco Catalyst 2960X switches.
- Extend **Device Scope RBAC** to the **Overview Dashboard** (`/api/dashboard`): device-scoped administrators now see KPI metrics, `24h / 7d / 30d` AAA Activity, Top Failed Auth, and Inventory filtered strictly to their permitted devices, while global Administrative changes are hidden when `logs.audit.view` is not granted.

## v1.5.0 — 2026-12-10

- Add **Granular Web Console RBAC & Device Scope** (`040_web_admin_rbac.sql` + `scripts/update_web_admin_rbac.py`): unified single-account model for both TACACS+ device SSH login and optional Web Console access (`Admin`, `Read-Only`, `Custom`), per-module feature permissions, and Device Group / Device IP visibility scoping across Devices, Device Groups, AAA Logs, Accounting, and Device Syslog.
- Redesign the full admin console with **Custom Neumorphism Soft UI (Light & Dark Mode)**: line-free Overview Dashboard fitted for 100% zoom with synchronized `24h / 7d / 30d` AAA Activity and Top Failed Auth, borderless animated accordion sidebar, unified compact enterprise list pages with high-contrast clickable KPI filter chips, redesigned single-page Alerts console, neural-network Login page, and single-line CLI Connection guide.
- Enrich Dashboard **Administrative changes** with real PostgreSQL `actor`, `source`, `target_name`, and `source_ip` columns and strict allowlist validation on `/api/dashboard?window=24h|7d|30d`.
- Harden front-end stability and security: remove unused legacy scripts and all dynamic `innerHTML` sinks, isolate the login background `<canvas>` outside React `#root`, and debounce DOM observers for instant post-login navigation.

## v1.4.3 — 2026-12-09

- Add `scripts/update_device_groups.py` for atomic `v1.3.x → v1.4.x` upgrades (migration `039` + `provision_admin_role` / `provision_aaa_role` with advisory lock) and include it in the release installer ZIP.
- Make Device Group member assignment atomic inside `DeviceAccessGroups.save()` via `device_addresses` (single DB transaction and single HTTP request).
- Add a `No key` warning badge on `Registered devices` for devices that have neither an own TACACS+ key nor an assigned Device Group.
- Add real PostgreSQL integration test `test_device_access_groups_inheritance_override_and_integrity` (547/547 tests passing) and prominent TCP/49 deployment hardening guidance in `README*.md` and `SECURITY*.md`.

## v1.4.2 — 2026-12-08

- Scope `pip-audit` in `.github/workflows/ci.yml` to TNAC+'s installed runtime dependency set (`argon2-cffi`, `cryptography`, `psycopg`, and their transitive runtime packages) so CI does not fail on `pip-audit`'s own or runner-preinstalled tooling packages.

## v1.4.1 — 2026-12-08

- Pass `--skip-editable` to `pip-audit` in `.github/workflows/ci.yml` so strict dependency auditing skips the local editable `local-tacacs-appliance` package while auditing all third-party PyPI dependencies.

## v1.4.0 — 2026-12-08

- Add **Device Access Groups** (`039_device_access_groups.sql`) allowing network devices to inherit a shared AES-256-GCM encrypted TACACS+ key and EXEC privilege mappings by group while retaining per-device overrides and default-deny IPv4 ACLs.
- Separate **Network Resources → Device Groups** (Name, Description, shared TACACS+ Key, and `+ Add Devices` / `+ New` workflow) from **Device Access → Device access mappings** (Group Access Mappings & Device Overrides).
- Harden `/api/device-access-groups` with mandatory rate limiting on `reveal`, strict scope blocking for limited `deviceOperator` accounts, referential integrity checks in `identity_groups.py`, inherited device-access projection in `admin_identities.py`, and Activity Log `target_name` support in `admin_logs.py`.
- Upgrade console UX across the entire project: centered confirmation modals (replacing browser `confirm`/`prompt`), password-masked group key reveal modal, redesigned **Administrators** page, top-right 2.5s auto-dismissing toast notifications, and unified minimal SOC-style webhook alerts (`🟢`, `🔴`, `🟡`, `•`).
- Add `HEALTHCHECK` to `Dockerfile` and `Dockerfile.postgres`, add `.trivyignore` / `.semgrepignore` / `# gitleaks:allow` annotations, and publish the dedicated **[Artex Pentest & Security Assurance report](ARTEX-PENTEST.md)** (0 exploitable vulns, 0 leaked secrets, 0 Critical/High CVEs, 546/546 PostgreSQL tests passing).

## v1.3.1 — 2026-12-07

- Scope `WebAdmins.change()` row locking to `FOR UPDATE OF u` so the restricted `tacacs_admin` role can lock `users` without requiring `UPDATE` privilege on `web_administrators`.
- Add the missing Vietnamese translation for `protected administrator` in `frontend/src/locales-vi.ts`.
- Upgrade Alpine packages in both `Dockerfile` and `Dockerfile.postgres` to require `busybox>=1.37.0-r31`, `libcrypto3>=3.5.10-r0`, and `libssl3>=3.5.10-r0` (remediating `CVE-2026-140044`, `CVE-2026-107494`, and `CVE-2026-124709`).

## v1.3.0 — 2026-12-07

- Add dedicated Web Administrators (`038_web_administrators.sql`) for password-only deployments, managed through `/api/web-admins` and the `Administrators` console view while keeping device identity groups separate.
- Add `tnac enable-admin` to reactivate or unlock the installation administrator from a private root terminal, and rotate console grant generations when accounts are disabled or locked so revoked password-only sessions stay invalid.
- Add `scripts/update_web_admins.py` for atomic upgrades from 37 to 38 migrations, enforce database immutability checks on `web_administrators`, and record target usernames in Activity Log events.
- Add request cancellation, filter reset, event counts and severity badges to the Device Syslog console, and point repository links to `Inoji00/TNAC-`.

## v1.2.2 — 2026-12-01

- Require Alpine libxml2 2.13.9-r2 or later when building the PostgreSQL image.
- The lab image with r2 passed the Compose smoke test and restored a live database backup with 37 matching migrations. Trivy reported zero High or Critical findings on that image. Device authentication, authorization and accounting were observed after deployment.

## v1.2.1 — 2026-11-26

- Split Admin API request dispatch into dedicated handlers for login, devices, identities, policies, logs, Syslog and alerts.
- Centralize duplicate-key rejection for six JSON request handlers while retaining their body limits and the existing session, CSRF and authorization checks.
- Local verification: 33 Admin API tests passed, including duplicate keys and incomplete bodies. Ruff and frontend source tests passed.

## v1.1.9 — 2026-11-26

- Add the original React source and dependency lockfile. GitHub Actions type-checks, tests and builds it separately while the installer continues to use the currently shipped console.
- Apply Ruff lint and formatting checks to all Python files in src/ and scripts/.
- Lab verification on a disposable stack: React build and source tests, Compose TLS and mount isolation, PostgreSQL backup/restore and migration checks, and 534 regression tests passed with no skips.

## v1.1.8 — 2026-11-26

- Apply Web login rate limits to each verified HTTPS relay source IP. Direct connections use the socket peer.
- Skip PostgreSQL device admission lookups when an existing TCP/49 source has exhausted its rate limit. Unknown sources still require ACL approval before obtaining a bucket.
- Name the CI source archive TNAC-source-<tag>.zip to distinguish it from the installer and its checksum.

## v1.1.7 — 2026-11-26

- Move PostgreSQL-backed device admission into bounded listener workers and deny unauthorized sources before allocating rate-limit buckets.
- Require device-group membership for TACACS+ password authentication. Web-only users are excluded from device lockout updates. Dual-use users still share their counters.
- Wait up to 1.5 seconds for a password-work slot. Saturation returns TACACS+ ERROR or HTTP 503 without updating credential counters.
- Simplify Admin API body handling, name TACACS+ challenge fields and lint maintained modules with Ruff.
- Reject browser profile databases in the release privacy check and create versioned ZIPs from tracked Git content.
- VM lab evidence for the runtime patch: 531 Python and PostgreSQL integration tests passed, including TCP/49 with the restricted database role. Switch fallback remains site-dependent.

## v1.1.6 — 2026-11-26

- Reuse the Docker dependency layer when rebuilding after source or console changes.
- Skip incremental SQLite vacuum when the Device Syslog database has no free pages.
- Preserve the published console, service layout and all database migrations.

## v1.1.5 — 2026-11-20

- Add Mattermost as an alternative webhook destination to Slack. The Linux worker sends Mattermost alerts only to an administrator-approved DNS hostname.

- Simplify Device Syslog to four columns. Expand a log message in place to read the original text without a per-row scrollbar.
- Validate Mattermost destinations, reject redirects and neutralize mentions from log content.

## v1.1.4 — 2026-11-20

- Add inline icons by event type. Limit TACACS+ activity queued for Slack to five events per device IP and event type per rolling 60 seconds. Audit records remain available.
- Shorten the default Syslog update image tag to `tnac:syslog`.
- Update PostgreSQL regression fixtures for the stronger password policy.

- Format Slack notifications as concise English lines. Send login, logout, account lock and operational alerts separately. Group other TACACS+ activity for the same user and device within one poll.

- Recover the installation administrator from a private root terminal with `tnac reset-admin`. Password reset invalidates existing Web sessions and preserves MFA.

- Require new account passwords to have at least 12 characters, including an uppercase letter, a lowercase letter, a digit and an ASCII punctuation symbol. Existing passwords remain valid until changed.
- Apply the policy to device-user creation and password resets, Web password changes, and administrator bootstrap. Show the requirements in both console languages.
- Align Syslog filters in a responsive grid while retaining single-line log rows.
- Document runtime boundaries, deployment impact and the frontend source and bundle alignment gap. See the [architecture review](ARCHITECTURE-REVIEW.md).

## v1.1.3 — 2026-11-20

- Enable Device Syslog automatically on fresh VM installations after checking UDP/514.
- Label Syslog sources by IPv4 as Switch, Router or Firewall, with separate admin-managed profiles and filters for retained events.
- Keep each Syslog record on one line, with horizontal scrolling for long messages.
- Add a bilingual CLI guide for inspecting and filtering daily files.

- Export retained Device Syslog into daily text files by source IPv4 and UTC+07 receive date. Use a short collector name and preserve the full Compose status table. Fresh installs use the `tnac-syslog` volume; upgrades retain existing logs.

## v1.1.2 — 2026-11-19

- Add Device Syslog for operational messages over UDP/514, including devices without a TACACS+ registration. Administrators can filter by source IP, receive time, severity and message.
- Keep logs in a separate volume for 30 days. Prune expired rows in batches and limit each page to 100 entries.
- Add offline English and Vietnamese Cisco connection guidance with copyable example CLI on the Devices page.
- Package operational files and documentation in the installer ZIP. The full Git checkout retains tests and workflows.

## v1.1.1 — 2026-11-19

- Run TNAC on Python 3.12 with Alpine 3.23.
- Remove the superseded Go `gosu` binary from published PostgreSQL layers and retain `su-exec` with UID 70.
- Add reproducible PostgreSQL regression, Compose smoke, dump/restore, Trivy, and release privacy checks to CI.
- Preserve the 37 migrations. A default clone tracks `main`; the versioned ZIP pins the release.

## v1.1.0 — 2026-11-18

- Add Slack Incoming Webhook configuration, queued test messages, delivery status and selectable notification groups in Web Admin.
- Forward successful device authentication, failed authentication and other recorded AAA outcomes, recorded commands, and audited Web actions.
- Add the three-second host activity worker. Account lock/unlock notifications use the same fast worker and take priority over routine activity. Normal delivery targets about 3–5 seconds, subject to network availability, backlog and Slack limits.
- Keep Docker health, endpoint checks, resource thresholds and aggregate authentication-burst monitoring on the one-minute snapshot schedule.
- Persist a bounded notification queue and committed audit cursor. Retry failed delivery, honor webhook-wide cooldowns and preserve unread activity when the queue is full.
- Correlate new accounting audit entries with their exact accounting record ID in the same transaction. Apply command redaction before sending notifications.
- Lock device accounts at the fourth consecutive wrong password. Counters persist across SSH connections. The Web authentication provider retains its existing threshold and shares the account lock state.
- Declare launcher-created configuration and secret volumes external. Add backup-and-validate helpers for upgrading existing Compose configuration.
- Make Inventory tiles navigable, preserve the complete Users list and its Status column, and align Dashboard update timestamps.
- Separate fast activity processing from health observations, preventing false recovery/unlock messages from uncollected data.
- Minify the packaged UI without identifier renaming. Keep temporary patch archives, local deployment state, credentials and test-site data outside the installation package.

### Validation scope

Local automated validation covers repository/API authorization, CSRF, command redaction, queue recovery, cursor backpressure, cooldowns, fast worker scheduling and English/Vietnamese UI rendering. The release validation summary is recorded in SECURITY.md.

Operator-provided acceptance confirmed Slack test delivery, device authentication PASS/FAIL, EXEC authorization allow, accounting start and account-lock notifications. The operator accepted the final fast activity and lock updates. These observations do not certify every device/firmware or every command-accounting configuration. No fresh CVE scan of the v1.1.0 images was performed during publication.

## v1.0

Initial online installation package, bilingual installation/operations/security documentation, account unlock, delegated AAA log scopes, and management API rate-limit adjustments.
