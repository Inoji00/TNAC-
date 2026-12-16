# Install TNAC+ on Ubuntu

**English** · [Tiếng Việt](INSTALL.vi.md) · [Back to README](../README.md)

The installer requires an `amd64` Linux VM (`Ubuntu 24.04 LTS` recommended) with Python 3.12+ and `venv`, Docker Engine, Buildx, the Compose v2 plugin, `git`, `unzip`, and `iproute2`. Assign a dedicated Management IPv4 address to the VM and allow outbound Internet access during build to pull base images and Python packages. (`192.0.2.0/24` below is an RFC 5737 example subnet.)

## 1. Check prerequisites

```bash
dpkg --print-architecture
python3 --version
docker --version
docker buildx version
docker compose version
ip -br -4 addr
```

If Docker Engine or its plugins are missing, follow the [Docker Engine installation guide for Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Install `python3-venv`, `git`, `unzip`, and `iproute2` via `apt` as needed.

Fresh installs also enable **Device Syslog** on `UDP/514` bound to the selected Management IPv4. Ensure `TCP/49`, `UDP/514`, and `HTTPS/8443` are free on the VM and restricted by firewall rules to your management networks.

## 2. Download and install (`v1.6.5`)

**Option A — Clone the tagged release:**

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git TNAC
cd TNAC
sudo bash install.sh
```

**Option B — Use the verified Release ZIP & SHA-256 checksum:**

```bash
sha256sum -c TNAC-v1.6.5.zip.sha256 && unzip TNAC-v1.6.5.zip
cd 'TNAC+'
sudo bash install.sh
```

*(You can pass your Management CIDR directly as an argument, e.g. `sudo bash install.sh 192.0.2.0/24`. If multiple addresses match the CIDR, pass the exact address with `/32`.)*

The installer validates prerequisites, binds TACACS+ (`TCP/49`), Device Syslog (`UDP/514`), and Web Admin (`HTTPS/8443`) to the selected Management IPv4, keeps the database internal, builds the container images locally, runs all database migrations, and enables background host monitoring.

## 3. Retrieve initial credentials & sign in

```bash
sudo bash tnac status
sudo bash tnac credentials
```

1. Run `credentials` in a private terminal and never share the output.
2. Open the printed `https://<mgmt-ip>:8443/` URL in your browser.
3. Change the initial administrator password immediately (strong password required: uppercase, lowercase, digits, and symbols).
4. Register your network devices under **Network Devices → Devices** using each device's management source IPv4 and a unique shared secret.
5. Configure your first switch using **Integrations → Documentation** inside the console or [Cisco IOS AAA Guide](CISCO-AAA.md).

## Next steps

- [Configure Cisco IOS AAA](CISCO-AAA.md)
- [Configure Device Syslog](DEVICE-SYSLOG.md)
- [Day-2 Operations, Trusted TLS Certificate & Webhook Alerts](OPERATIONS.md)
- [Upgrade an Existing Deployment](UPGRADE.md)
