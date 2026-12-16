# Connect a Cisco IOS Switch to TNAC+

**English** · [Tiếng Việt](CISCO-AAA.vi.md) · [Back to README](../README.md)

This guide covers Cisco IOS / IOS-XE switches. Always verify syntax for your exact hardware model and firmware, test on a lab switch or during an approved maintenance window, and keep an independent local console/OOB recovery account active.

> [!TIP]
> TNAC+ also includes an interactive **Switch CLI Generator** for **Cisco IOS / IOS-XE**, **Aruba OS-CX**, and **FortiGate** directly inside the Web console under **Integrations → Documentation**.

## 1. Configure TNAC+ Web Console

1. **Identity & Access → Users → Create device user:** Create a user (e.g. `netops-lab`) and assign it to an identity group (e.g. `lab-operators`).
2. **Network Devices → Devices:** Add and enable your switch (e.g. `SW-EXAMPLE-01`), entering the exact source IPv4 that TNAC+ sees (e.g. `198.51.100.10`) and a strong TACACS+ shared secret (or assign it to a **Device Group** with a shared key).
3. **Identity & Access → Device Permissions:** Map `lab-operators` to EXEC Privilege `1` (Read-Only) or `15` (Full Admin) on that device or its Device Group.

## 2. Switch prerequisites & safety checks

- Replace example RFC 5737 addresses: `192.0.2.20` = TNAC+ server, `198.51.100.10` = switch management IP, `<SHARED_KEY>` = matching private TACACS+ key.
- Ensure firewall/ACL rules permit `TCP/49` from the switch management IP to TNAC+.
- Back up the current switch configuration and keep your existing SSH/console session open until the new login is verified.

| Read-only check command | Purpose |
| --- | --- |
| `show version` | Confirm platform and IOS version. |
| `show running-config \| include ^aaa` | Inspect existing AAA lists before editing. |
| `show running-config \| section ^line con` | Verify console recovery login behavior. |
| `show running-config \| section ^line vty` | Verify VTY SSH transport, ACLs, and AAA bindings. |

## 3. Cisco IOS TACACS+ configuration

### Recommended modern syntax (IOS 15.x / IOS-XE)

```ios
configure terminal
aaa new-model

tacacs server TNAC-PRIMARY
 address ipv4 192.0.2.20
 key <SHARED_KEY>
 timeout 5
exit

aaa group server tacacs+ TNAC-GROUP
 server name TNAC-PRIMARY
 ! Optional on L3 switches with multiple SVIs:
 ! ip tacacs source-interface Vlan10
exit

aaa authentication login default group TNAC-GROUP local
aaa authorization exec default group TNAC-GROUP local
aaa accounting exec default start-stop group TNAC-GROUP
aaa accounting commands 1 default start-stop group TNAC-GROUP
aaa accounting commands 15 default start-stop group TNAC-GROUP
aaa accounting system default start-stop group TNAC-GROUP
aaa session-id common
end
```

*(Note: Command accounting at level `1` and `15` enables TNAC+ to record operational/configuration commands and automatically trigger **Switch Config Auto-Backup** on changes such as `write memory` or `copy running-config startup-config`. On older IOS firmware that does not support named `tacacs server`, use `tacacs-server host 192.0.2.20 key <SHARED_KEY>` and `server 192.0.2.20` inside the group.)*

## 4. Verify and save

Open a **second** SSH terminal (keep your current session open as safety fallback):

```bash
ssh netops-lab@198.51.100.10
```

On the switch:
1. Run `show privilege` → verify it matches the level granted in TNAC+ **Device Permissions**.
2. Run `show clock` → verify a command accounting entry appears in **Logs & Monitoring → Command History** and **AAA Logs**.
3. Run `exit` → verify `aaa.accounting` stop is logged.
4. Once both TACACS+ login and local fallback are verified, save with `copy running-config startup-config`.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No AAA events appear in TNAC+ | Verify `TCP/49` reachability, VTY AAA binding, and that the switch source IP matches **Source IPv4** in TNAC+ (pin `ip tacacs source-interface` on multi-SVI switches). |
| Request arrives but auth fails | Verify the shared key matches on both sides, username/password are correct, and the account is enabled and not locked. |
| Auth succeeds but EXEC is denied | Confirm the device is enabled and the user's identity group has an EXEC privilege mapping on the device or its Device Group. |
| Missing command accounting logs | Confirm `aaa accounting commands` is configured for the user's privilege level (e.g. `1` and `15`). |

Reference: [Cisco IOS AAA Command Reference](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/security/a1/sec-a1-cr-book/sec-cr-a1.html)
