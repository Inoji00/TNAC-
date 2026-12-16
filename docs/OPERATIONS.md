# TNAC+ Day-2 Operations

**English** · [Tiếng Việt](OPERATIONS.vi.md) · [Back to README](../README.md)

Run CLI commands from your TNAC+ installation directory on the Ubuntu host.

## 1. Service CLI reference

| Command | Purpose |
| --- | --- |
| `sudo bash tnac status` | Show container status, health, and published endpoints. |
| `sudo bash tnac start` | Start the existing appliance stack. |
| `sudo bash tnac stop` | Stop the stack while retaining the database and log volumes. |
| `sudo bash tnac snapshot` | Refresh the service and resource status snapshot. |
| `sudo bash tnac enable-monitoring` | Install or refresh host monitoring and fast alert delivery services. |
| `sudo bash tnac credentials` | Display initial installation credentials (run in a private terminal only). |
| `sudo bash tnac reset-admin` | Reset the installation administrator password and revoke active Web sessions. |
| `sudo bash tnac enable-admin` | Re-enable or unlock the installation administrator from a root terminal. |
| `sudo bash tnac rebind` | Apply a new management IP, DNS hostname, or trusted TLS certificate. |

## 2. Troubleshooting services

```bash
sudo bash tnac status
sudo docker ps -a --filter name=tnac- --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
sudo docker logs --tail 50 tnac-admin
sudo docker logs --tail 50 tnac-proxy
sudo docker logs --tail 50 tnac-app
sudo docker logs --tail 50 tnac-syslog
```

Always redact hostnames, IPs, and sensitive fields before sharing logs externally. For TACACS+ issues, verify `TCP/49` reachability and confirm the switch's source IP matches its entry in **Network Devices → Devices**.

## 3. Use a trusted CA certificate for Web Admin

Point internal DNS to the VM's management IPv4 address. Prepare a PEM certificate chain (`fullchain.pem`), private key (`privkey.pem`, mode `0600`), and CA bundle (`ca-bundle.pem`), then run during a short maintenance window:

```bash
sudo bash tnac rebind --admin-domain tnac.example.net \
  --cert-file /path/to/fullchain.pem \
  --key-file /path/to/privkey.pem \
  --ca-file /path/to/ca-bundle.pem
sudo bash tnac status
```

Once healthy, sign in at `https://tnac.example.net:8443/`.

## 4. Web Console RBAC & Device Scope

From `v1.5.0` onward, Web Console permissions are managed directly alongside TACACS+ accounts under **Identity & Access → Users** (column **Web Console → Grant / Edit**):

- **Role Presets:** Choose **Admin** (full access), **Read-Only** (view-only, no key reveal or edits), or **Custom** (granular per-module View/Manage toggles).
- **Device Scope:** Choose **All devices** or **Restricted scope** (by **Device Groups** and/or individual **Devices**). Scoped accounts only see permitted switches across Overview, Devices, Config Backups, AAA Logs, Command History, Device Syslog, and Compliance Reports.
- Permission changes take effect immediately and automatically invalidate affected sessions where required.

## 5. Switch Config Auto-Backup & SSH TOFU

Configure global backup credentials and schedules under **Integrations → Config Backups → Backup Settings**:

- Choose the matching vendor profile (`Cisco IOS / IOS-XE`, `Aruba OS-CX`, `FortiGate`, or `Generic`), schedule cron, and retention count.
- Keep **Redact passwords, TACACS keys & SNMP communities** enabled so secrets are masked as `<REDACTED>` before storage.
- **SSH TOFU Host-Key Pinning:** On first successful backup, TNAC+ pins each switch's SSH host-key fingerprint. If a switch's SSH key later changes (hardware swap or key regeneration), TNAC+ blocks the connection until an authorized operator verifies the new key on the switch console and clicks **Trust new key**.
- Keep **Allow legacy SSH algorithms** disabled unless connecting to older switch firmware that lacks modern ciphers.

## 6. Compliance Reports (Weekly / Monthly)

Open **Logs & Monitoring → Reports** to view the **Compliance Report** summary (`Weekly · 7d` or `Monthly · 30d`):

- Summarizes authentication pass/fail rates, top failed logins, redacted configuration-change commands, config backup status, and locked/disabled accounts (filtered according to the caller's RBAC & Device Scope).
- Click **Export CSV** or **Export HTML** to download audit-ready reports.
- Full administrators can click **Send to Webhook** for immediate delivery, or enable automatic **Weekly** / **Monthly** delivery under **Integrations → Alerts & Webhooks → Scheduled compliance digest**.

## 7. Slack & Mattermost Alerts

Open **Integrations → Alerts & Webhooks** as a full administrator:

1. Create an Incoming Webhook in Slack or Mattermost.
2. *(Mattermost only)* Set `TNAC_MATTERMOST_HOST=<your-mattermost-fqdn>` in systemd drop-ins for the host monitoring/alert units and reload systemd so only your approved Mattermost hostname is permitted.
3. Paste the HTTPS webhook URL in TNAC+, enable desired event groups (infrastructure health, security lockouts/bursts, or near-realtime user activity), optionally set a **Scheduled compliance digest**, click **Save changes**, and test with **Send test alert**.

The webhook secret is stored privately outside PostgreSQL and never returned in read API responses. Outbound HTTPS access from the Ubuntu host to your webhook endpoint is required; no extra inbound port is needed.

Check host monitoring/alert status when needed:

```bash
sudo bash tnac enable-monitoring
sudo systemctl status tnac-alerts.service --no-pager -n 10
sudo systemctl list-timers --all tnac-snapshot.timer
```

*(Reference: [Slack Incoming Webhooks Documentation](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/))*

## 8. Account lockout & administrator recovery

- Repeated consecutive failed password attempts automatically lock an account across both TACACS+ and Web sign-in. Authorized administrators can unlock accounts under **Identity & Access → Users → Unlock**.
- To recover the installation administrator password from a private root terminal on the Ubuntu host:

```bash
cd "$HOME/TNAC+"
sudo bash tnac reset-admin
```

Type `RESET` to confirm and enter a new strong password twice. If the installation administrator was disabled, run `sudo bash tnac enable-admin` and type `ENABLE` to reactivate it while preserving existing settings.

## Related guides

- [Install on Ubuntu](INSTALL.md)
- [Device Syslog Guide](DEVICE-SYSLOG.md)
- [Upgrade Guide (`v1.6.5`)](UPGRADE.md)
- [Security & Hardening](../SECURITY.md)
