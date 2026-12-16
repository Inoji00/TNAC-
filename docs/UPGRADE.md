# Upgrade Guide (`v1.6.5`)

**English** · [Tiếng Việt](UPGRADE.vi.md) · [Back to README](../README.md)

`v1.6.5` uses **42 database migrations** (`001` through `042_config_backup_hostkeys.sql`). Upgrading from `v1.6.1`, `v1.6.2`, `v1.6.3`, or `v1.6.4` requires **no new database migrations**.

## 1. Before you upgrade (required)

1. Take a verified backup of PostgreSQL (and test restoring it in a disposable container) plus a snapshot/backup of your deployment directory and alert volume.
2. Record your currently running Docker image IDs for rollback.
3. Perform upgrades during a short maintenance window while keeping a switch console/OOB recovery session verified.

## 2. Build the verified `v1.6.5` image from a clean checkout

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-v165
cd tnac-v165
sudo docker build --pull -t tnac:v1.6.5 .
```

## 3. Apply the upgrade matching your current version

Replace `"$HOME/TNAC+"` with your actual deployment directory if different:

| Current deployment version | Upgrade command (from `tnac-v165`) |
| --- | --- |
| **`v1.6.1` – `v1.6.4`** *(42 migrations already applied)* | `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.5.x` – `v1.6.0`** *(adds migrations `041`–`042` for Config Backup & SSH TOFU)* | `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.4.3` – `v1.4.x`** *(adds `040` RBAC first, then `041`–`042`)* | Run `sudo python3 scripts/update_web_admin_rbac.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` then `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.4.2` or earlier** | Apply in order: `update_web_admins.py` (`038`) → `update_device_groups.py` (`039`) → `update_web_admin_rbac.py` (`040`) → `update_config_backups.py` (`041`–`042`), or perform a clean `v1.6.5` install. |

## 4. Refresh host monitoring & alert worker

After updating the application containers, refresh the host monitoring/alert services so scheduled Compliance Reports and Webhook delivery use the `v1.6.5` scripts:

```bash
cd "$HOME/TNAC+"
sudo bash tnac enable-monitoring
sudo bash tnac status
sudo systemctl is-active tnac-alerts.service
```

*(If you installed from a separate checkout `tnac-v165`, sync the updated `scripts/` and `src/` files into your deployment directory or re-run `enable-monitoring` from the updated directory.)*

## 5. Post-upgrade verification checklist

- Confirm all containers report `healthy` via `sudo bash tnac status`.
- Sign in to the Web console (`https://<mgmt-ip>:8443/`), verify **Overview** displays **`v1.6.5`**, and check **Logs & Monitoring → Reports** for **Compliance Report** (`Weekly 7d` / `Monthly 30d`).
- Verify switch TACACS+ login, EXEC privilege level, command accounting, Config Backup, and Webhook delivery.
- See [Device Syslog Guide](DEVICE-SYSLOG.md) if upgrading an older installation that did not have Device Syslog enabled yet.
