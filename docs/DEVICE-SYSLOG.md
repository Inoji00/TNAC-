# Device Syslog Guide

**English** · [Tiếng Việt](DEVICE-SYSLOG.vi.md) · [Back to README](../README.md)

TNAC+ collects operational Syslog messages from network devices over IPv4 `UDP/514`, including devices that are not registered in TACACS+. Fresh installations automatically enable **Device Syslog** bound to the VM's management IPv4.

## 1. Network boundary

- Restrict inbound `UDP/514` at your management firewall strictly to trusted device management subnets.
- Standard UDP Syslog is unencrypted and unauthenticated; deploy exclusively inside a protected Management VLAN / OOB network.
- Treat collected Syslog messages as sensitive operational data.

## 2. Enable on an older deployment (optional)

If you are upgrading an older deployment that predates Device Syslog:

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-syslog-src
cd tnac-syslog-src
sudo docker build -t tnac:syslog .
read -r -p 'Management IPv4: ' listen_ip
sudo bash scripts/enable_device_syslog.sh "$HOME/TNAC+" "$listen_ip"
```

Keep the backup path printed by the script and verify services with `sudo bash tnac status`.

## 3. Point a Cisco switch at TNAC+

Replace `192.0.2.20` with your TNAC+ management IPv4:

```ios
configure terminal
logging host 192.0.2.20
end
show logging
```

Generate a harmless lab event (such as toggling an unused test port), then open **Device Syslog** in the TNAC+ sidebar to filter by source IP, profile, receive time, severity, or keyword. Once confirmed, save on the switch with `copy running-config startup-config`.

## 4. Device profiles & classification

Open **Device Syslog → Manage device profiles** to assign a friendly name and device type (**Switch**, **Router**, or **Firewall**) to any observed source IPv4 — even if the device does not use TACACS+.

- Filtering by **Profile** updates immediately across retained events.
- Removing a profile returns its events to **Unclassified** without deleting stored logs.
- Device profile labels and Syslog data are stored in persistent Docker volumes — include both in your regular backups.

## 5. Retention, daily archives & diagnostics

- **Retention:** Events are automatically pruned after **30 days** by receive time.
- **Daily Archives:** Retained logs are periodically exported into daily text log files grouped by source IP and date (`UTC+07:00`).
- **Scope Enforcement:** Scoped Web administrators only see Syslog events and profiles matching their permitted devices.

### Quick verification on the Ubuntu host

Check container health and verify incoming `UDP/514` packets from a switch (replace `192.0.2.10` with your switch IP):

```bash
sudo bash tnac status
sudo timeout 60 tcpdump -ni any -nn -c 3 'src host 192.0.2.10 and udp dst port 514'
```

If packets arrive at the VM but do not appear in the Web console, inspect the Syslog container logs:

```bash
sudo docker logs --tail 50 tnac-syslog
```

## 6. Rollback

- To stop sending from a switch, remove only `no logging host <tnac-ip>` on that switch.
- To roll back an upgraded collector, restore the Compose backup file printed by `enable_device_syslog.sh` and recreate the Web/Syslog services while preserving the Syslog data volume.

References: [Cisco System Message Logging](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst2960x/software/15-2_2_e/consolidated_guide/configuration_guide/b_1522e_consolidated_guide_2960x_cg/m_sm_log_cg.html) · [RFC 5424](https://www.rfc-editor.org/rfc/rfc5424.html)
