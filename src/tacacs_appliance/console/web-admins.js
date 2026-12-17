"use strict";
(() => {
  // src/addons/info-tip.ts
  function TnacInfoTip({ hooks, jsx, jsxs, text, label }) {
    const [open, setOpen] = hooks.useState(false);
    const [pos, setPos] = hooks.useState({ left: 16, top: 16 });
    const timerRef = hooks.useRef(null);
    const id = hooks.useId ? hooks.useId() : "tnac-tip";
    const clearTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    const closeLater = () => {
      clearTimer();
      timerRef.current = setTimeout(() => setOpen(false), 120);
    };
    const show = (el) => {
      if (!el) return;
      clearTimer();
      const r = el.getBoundingClientRect();
      const w = Math.min(280, window.innerWidth - 32);
      setPos({
        left: Math.max(16, Math.min(r.left, window.innerWidth - w - 16)),
        top: Math.max(16, Math.min(r.bottom + 8, window.innerHeight - 140))
      });
      setOpen(true);
    };
    return jsxs("span", {
      className: "info-anchor",
      onMouseLeave: closeLater,
      children: [
        jsx("button", {
          type: "button",
          className: "info-button",
          "aria-label": label || text,
          "aria-describedby": open ? id : void 0,
          onMouseEnter: (e) => show(e.currentTarget),
          onFocus: (e) => show(e.currentTarget),
          onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (open) setOpen(false);
            else show(e.currentTarget);
          },
          onBlur: () => setOpen(false),
          onKeyDown: (e) => {
            if (e.key === "Escape") {
              setOpen(false);
              e.stopPropagation();
            }
          },
          children: "i"
        }),
        open && jsx("span", {
          id,
          role: "tooltip",
          className: "info-tooltip",
          style: {
            position: "fixed",
            left: `${pos.left}px`,
            top: `${pos.top}px`,
            zIndex: 9999,
            maxWidth: "280px"
          },
          onMouseEnter: clearTimer,
          onMouseLeave: closeLater,
          children: text
        })
      ]
    });
  }

  // src/addons/documentation.ts
  function TnacDocumentationPanel({ hooks, jsx, jsxs, vietnamese }) {
    const { useState } = hooks;
    const tr = (en, vi) => vietnamese ? vi : en;
    const detectedHost = (() => {
      try {
        const h = (window.location?.hostname || "").trim();
        if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) && h !== "127.0.0.1") return h;
      } catch (_) {
      }
      return "192.0.2.10";
    })();
    const [tab, setTab] = useState("quickstart");
    const [query, setQuery] = useState("");
    const [vendor, setVendor] = useState("cisco");
    const [serverIp, setServerIp] = useState(detectedHost);
    const [sharedKey, setSharedKey] = useState("<YOUR_TACACS_SHARED_KEY>");
    const [srcIface, setSrcIface] = useState("Vlan1");
    const [copied, setCopied] = useState(false);
    const ipVal = serverIp.trim() || "192.0.2.10";
    const keyVal = sharedKey.trim() || "<YOUR_TACACS_SHARED_KEY>";
    const srcVal = srcIface.trim() || "Vlan1";
    const cliCaption = vendor === "cisco" ? "Cisco IOS / Catalyst 2960X / IOS-XE \u2014 AAA + Command Accounting + Syslog UDP/514" : vendor === "aruba" ? "Aruba OS-CX \u2014 TACACS+ AAA + Command Accounting + Syslog UDP/514" : "FortiGate (FortiOS) \u2014 TACACS+ Admin Auth + Syslog UDP/514";
    const cliText = vendor === "cisco" ? [
      "aaa new-model",
      "tacacs server TNAC-PRIMARY",
      ` address ipv4 ${ipVal}`,
      ` key ${keyVal}`,
      `ip tacacs source-interface ${srcVal}`,
      "!",
      "aaa authentication login default group tacacs+ local",
      "aaa authorization exec default group tacacs+ local",
      "aaa accounting exec default start-stop group tacacs+",
      "aaa accounting commands 15 default start-stop group tacacs+",
      "!",
      "! Device Syslog (UDP/514)",
      `logging host ${ipVal}`,
      "logging trap informational",
      "!",
      "! SSHv2 for Config Backups",
      "ip ssh version 2",
      "end",
      "write memory"
    ].join("\n") : vendor === "aruba" ? [
      `tacacs-server host ${ipVal} key plaintext ${keyVal}`,
      "aaa group server tacacs+ TNAC-GRP",
      `    server ${ipVal}`,
      "aaa authentication login default group TNAC-GRP local",
      "aaa authorization commands default group TNAC-GRP local",
      "aaa accounting all-mgmt default start-stop group TNAC-GRP",
      `logging ${ipVal} udp 514`,
      "write memory"
    ].join("\n") : [
      "config user tacacs+",
      '    edit "TNAC-PRIMARY"',
      `        set server "${ipVal}"`,
      `        set key "${keyVal}"`,
      "        set authen-type pap",
      "        set authorization enable",
      "    next",
      "end",
      "config log syslogd setting",
      "    set status enable",
      `    set server "${ipVal}"`,
      "    set port 514",
      "end"
    ].join("\n");
    const copyCli = () => {
      navigator.clipboard?.writeText(cliText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }).catch(() => {
      });
    };
    const TABS = [
      ["quickstart", tr("Quick Start (5 Steps)", "B\u1EAFt \u0111\u1EA7u nhanh (5 b\u01B0\u1EDBc)")],
      ["cli", tr("Switch CLI Templates", "M\u1EABu c\u1EA5u h\xECnh Switch (CLI)")],
      ["backup", tr("Config Backup & SSH TOFU", "Config Backup & SSH TOFU")],
      ["alerts", tr("Slack / Mattermost & Syslog", "Slack / Mattermost & Syslog")],
      ["trouble", tr("RBAC & Troubleshooting", "Ph\xE2n quy\u1EC1n & X\u1EED l\xFD l\u1ED7i")]
    ];
    const STEPS = [
      [
        "1",
        tr("Create Group & TACACS+ Key", "T\u1EA1o nh\xF3m & Kh\xF3a TACACS+"),
        tr("Create a Device Group with a 16\u201324 char random shared secret (AES-256-GCM encrypted).", "T\u1EA1o Device Group v\xE0 sinh kh\xF3a chia s\u1EBB ng\u1EABu nhi\xEAn 16\u201324 k\xFD t\u1EF1 (m\xE3 h\xF3a AES-256-GCM)."),
        tr("Network Devices \u2192 Device Groups", "Thi\u1EBFt b\u1ECB m\u1EA1ng \u2192 Nh\xF3m thi\u1EBFt b\u1ECB")
      ],
      [
        "2",
        tr("Register Switch & IP", "\u0110\u0103ng k\xFD Switch & IP"),
        tr("Add each switch management IPv4 (e.g. 192.0.2.21) and assign it to the group to inherit the key.", "Th\xEAm IPv4 qu\u1EA3n tr\u1ECB c\u1EE7a Switch (vd: 192.0.2.21) v\xE0 g\u1EAFn v\xE0o nh\xF3m \u0111\u1EC3 th\u1EEBa h\u01B0\u1EDFng kh\xF3a."),
        tr("Network Devices \u2192 Devices", "Thi\u1EBFt b\u1ECB m\u1EA1ng \u2192 Thi\u1EBFt b\u1ECB")
      ],
      [
        "3",
        tr("Create User & Group", "T\u1EA1o User & Nh\xF3m quy\u1EC1n"),
        tr("Add network engineers and place them into User Groups (e.g. netops-admin, netops-ro).", "T\u1EA1o t\xE0i kho\u1EA3n k\u1EF9 s\u01B0 m\u1EA1ng v\xE0 g\u1EAFn v\xE0o User Group (vd: netops-admin, netops-ro)."),
        tr("Identity & Access \u2192 Users", "Danh t\xEDnh & Truy c\u1EADp \u2192 Ng\u01B0\u1EDDi d\xF9ng")
      ],
      [
        "4",
        tr("Map Device Permissions", "\xC1nh x\u1EA1 quy\u1EC1n thi\u1EBFt b\u1ECB"),
        tr("Bind each User Group to Privilege 15 (full admin) or Privilege 1 (read-only) per group or switch.", "G\u1EAFn User Group \u2192 Privilege 15 (to\xE0n quy\u1EC1n) ho\u1EB7c Privilege 1 (ch\u1EC9 xem) cho nh\xF3m Switch."),
        tr("Identity & Access \u2192 Device Permissions", "Danh t\xEDnh & Truy c\u1EADp \u2192 Quy\u1EC1n thi\u1EBFt b\u1ECB")
      ],
      [
        "5",
        tr("Apply CLI & Verify Logs", "D\xE1n l\u1EC7nh CLI & Ki\u1EC3m tra"),
        tr("Paste generated CLI onto the switch and watch live results under AAA Events.", "D\xE1n c\u1EA5u h\xECnh t\u1EEB tab M\u1EABu c\u1EA5u h\xECnh Switch r\u1ED3i ki\u1EC3m tra log realtime t\u1EA1i S\u1EF1 ki\u1EC7n AAA."),
        tr("Logs & Monitoring \u2192 AAA Events", "Nh\u1EADt k\xFD & Gi\xE1m s\xE1t \u2192 S\u1EF1 ki\u1EC7n AAA")
      ]
    ];
    const TROUBLE_ROWS = [
      [
        tr("Authorization Denied after switch login succeeds", "Authorization Denied sau khi \u0111\u0103ng nh\u1EADp Switch OK"),
        "bad",
        tr("User Group has no EXEC mapping on this switch or its Device Group.", "User Group ch\u01B0a \u0111\u01B0\u1EE3c \xE1nh x\u1EA1 v\xE0o Switch ho\u1EB7c Device Group t\u01B0\u01A1ng \u1EE9ng."),
        tr("Open Identity & Access \u2192 Device Permissions and add a mapping for that User Group.", "V\xE0o Danh t\xEDnh & Truy c\u1EADp \u2192 Quy\u1EC1n thi\u1EBFt b\u1ECB, th\xEAm \xE1nh x\u1EA1 cho \u0111\xFAng User Group.")
      ],
      [
        tr("Read-Only user can still run configure terminal", "User Read-Only v\u1EABn g\xF5 \u0111\u01B0\u1EE3c configure terminal"),
        "warn",
        tr("Group or Device Override is set to Privilege 15 instead of 1.", "\u0110ang g\xE1n nh\u1EA7m Privilege 15 cho nh\xF3m Read-Only (ho\u1EB7c b\u1ECB Device Override ghi \u0111\xE8 l\xEAn 15)."),
        tr("Change mapping to 1 \u2014 User EXEC (Read-Only) and check the Device Overrides tab.", "\u0110\u1ED5i \xE1nh x\u1EA1 v\u1EC1 1 \u2014 User EXEC (Ch\u1EC9 xem) v\xE0 ki\u1EC3m tra th\xEAm tab Ghi \u0111\xE8 theo thi\u1EBFt b\u1ECB.")
      ],
      [
        tr("TimeoutError when running Config Backup", "L\u1ED7i TimeoutError khi b\u1EA5m Sao l\u01B0u c\u1EA5u h\xECnh"),
        "bad",
        tr("SSH is disabled on the switch or firewall/VTY ACL blocks TCP/22 from TNAC+.", "Switch ch\u01B0a b\u1EADt SSH, ho\u1EB7c Firewall / VTY ACL ch\u1EB7n chi\u1EC1u TNAC+ \u2192 Switch TCP/22."),
        tr("Verify TCP/22 reachability from the TNAC+ VM and allow its IP in the switch VTY ACL.", "Ki\u1EC3m tra k\u1EBFt n\u1ED1i TCP/22 t\u1EEB VM TNAC+ t\u1EDBi Switch v\xE0 m\u1EDF IP TNAC+ trong VTY ACL.")
      ],
      [
        tr("Switch rejected 'show running-config'", "Switch t\u1EEB ch\u1ED1i l\u1EC7nh 'show running-config'"),
        "warn",
        tr("Backup SSH account only lands at Privilege 1 (insufficient for running-config).", "T\xE0i kho\u1EA3n SSH sao l\u01B0u ch\u1EC9 c\xF3 Privilege 1 (kh\xF4ng \u0111\u1EE7 quy\u1EC1n xem running-config)."),
        tr("Grant Privilege 15 to the SSH backup user or provide Enable Password in Backup Settings.", "C\u1EA5p Privilege 15 cho t\xE0i kho\u1EA3n SSH sao l\u01B0u ho\u1EB7c nh\u1EADp M\u1EADt kh\u1EA9u Enable trong C\xE0i \u0111\u1EB7t sao l\u01B0u.")
      ],
      [
        "HostKeyMismatchError",
        "bad",
        tr("Switch SSH host key changed since first pin (hardware swap, RSA key regen, or MITM).", "Kh\xF3a SSH c\u1EE7a Switch thay \u0111\u1ED5i so v\u1EDBi l\u1EA7n ghim \u0111\u1EA7u ti\xEAn (thay ph\u1EA7n c\u1EE9ng, t\u1EA1o l\u1EA1i kh\xF3a RSA ho\u1EB7c nghi v\u1EA5n MITM)."),
        tr("Verify the fingerprint directly on the switch console, then click Trust new key and retry Backup.", "X\xE1c minh fingerprint tr\u1EF1c ti\u1EBFp tr\xEAn Switch, sau \u0111\xF3 b\u1EA5m Tin c\u1EADy kh\xF3a m\u1EDBi r\u1ED3i Sao l\u01B0u l\u1EA1i.")
      ]
    ];
    const q = query.trim().toLowerCase();
    const paneVisible = (id) => {
      if (!q) return tab === id;
      const haystacks = {
        quickstart: STEPS.map((s) => s.join(" ")).join(" ") + " local fallback tcp/49 udp/514",
        cli: "cisco aruba fortigate ios ssh tacacs logging syslog command accounting",
        backup: "backup ssh tofu host key fingerprint hostkeymismatcherror redacted privilege 15 legacy aes-cbc dh group1 write memory",
        alerts: "slack mattermost webhook syslog udp 514 soc alert threshold profile",
        trouble: TROUBLE_ROWS.map((r) => r.join(" ")).join(" ") + " rbac device scope privilege 1 15"
      };
      return (haystacks[id] || "").toLowerCase().includes(q);
    };
    return jsxs("div", {
      className: "tnac-doc-wrap",
      children: [
        jsxs("section", {
          className: "card tnac-doc-card",
          children: [
            jsxs("div", {
              className: "tnac-doc-bar",
              children: [
                jsx("div", {
                  className: "tnac-doc-tabs",
                  role: "tablist",
                  children: TABS.map(([id, lbl]) => jsx("button", {
                    type: "button",
                    role: "tab",
                    "aria-selected": !q && tab === id ? "true" : "false",
                    className: !q && tab === id ? "tnac-doc-tab active" : "tnac-doc-tab",
                    onClick: () => {
                      setQuery("");
                      setTab(id);
                    },
                    children: lbl
                  }, id))
                }),
                jsx("input", {
                  type: "search",
                  className: "tnac-quick-search tnac-doc-search",
                  placeholder: tr("Search docs: privilege 15, TOFU, syslog\u2026", "T\xECm t\xE0i li\u1EC7u: privilege 15, TOFU, syslog\u2026"),
                  value: query,
                  onChange: (e) => setQuery(e.target.value)
                })
              ]
            }),
            // TAB 1: QUICK START
            paneVisible("quickstart") && jsxs("div", {
              className: "tnac-doc-pane",
              children: [
                jsx("div", {
                  className: "tnac-doc-steps",
                  children: STEPS.map(([num, title, desc, route]) => jsxs("div", {
                    className: "tnac-doc-step",
                    children: [
                      jsx("span", { className: "tnac-doc-step-num", children: num }),
                      jsx("div", { className: "tnac-doc-step-title", children: title }),
                      jsx("div", { className: "tnac-doc-step-desc", children: desc }),
                      jsx("div", { className: "tnac-doc-step-route", children: route })
                    ]
                  }, num))
                }),
                jsxs("div", {
                  className: "tnac-doc-callout warn",
                  children: [
                    jsx("strong", { children: tr("Golden rule to avoid locking yourself out", "Nguy\xEAn t\u1EAFc v\xE0ng ch\u1ED1ng m\u1EA5t k\u1EBFt n\u1ED1i khi c\u1EA5u h\xECnh Switch") }),
                    jsx("span", { children: tr(
                      'Keep an active privileged SSH session open while testing AAA. Always keep a local emergency privilege-15 user and place "local" after "group tacacs+" so the switch stays reachable if TNAC+ is unavailable.',
                      'Lu\xF4n gi\u1EEF s\u1EB5n 1 phi\xEAn SSH \u0111ang m\u1EDF \u1EDF ch\u1EBF \u0111\u1ED9 enable tr\u01B0\u1EDBc khi \xE1p d\u1EE5ng AAA. \u0110\u1EA3m b\u1EA3o c\xF3 t\xE0i kho\u1EA3n local d\u1EF1 ph\xF2ng (privilege 15) v\xE0 lu\xF4n \u0111\u1EB7t "local" ph\xEDa sau "group tacacs+" \u0111\u1EC3 khi m\u1EA5t k\u1EBFt n\u1ED1i t\u1EDBi TNAC+ v\u1EABn v\xE0o \u0111\u01B0\u1EE3c switch.'
                    ) })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-doc-callout good",
                  children: [
                    jsx("strong", { children: tr("Recommended network ports & segmentation", "Khuy\u1EBFn ngh\u1ECB ph\xE2n v\xF9ng m\u1EA1ng & c\u1ED5ng k\u1EBFt n\u1ED1i") }),
                    jsx("span", { children: tr(
                      "Restrict TCP/49 (TACACS+) and UDP/514 (Syslog) inside your isolated Management VLAN / OOB network; allow TCP/22 from TNAC+ to switches for Config Backups; access Web Console over HTTPS/8443.",
                      "Ch\u1EC9 m\u1EDF TCP/49 (TACACS+) v\xE0 UDP/514 (Syslog) trong Management VLAN / m\u1EA1ng OOB c\xF4 l\u1EADp; m\u1EDF TCP/22 chi\u1EC1u t\u1EEB TNAC+ t\u1EDBi Switch cho Config Backup; truy c\u1EADp Web Console qua HTTPS/8443."
                    ) })
                  ]
                })
              ]
            }),
            // TAB 2: LIVE CLI TEMPLATES
            paneVisible("cli") && jsxs("div", {
              className: "tnac-doc-pane",
              children: [
                jsxs("div", {
                  className: "tnac-doc-cli-vars",
                  children: [
                    jsxs("label", {
                      children: [
                        tr("Switch Vendor", "H\xE3ng thi\u1EBFt b\u1ECB (Vendor)"),
                        jsxs("select", {
                          value: vendor,
                          onChange: (e) => setVendor(e.target.value),
                          children: [
                            jsx("option", { value: "cisco", children: "Cisco IOS / Catalyst 2960X / IOS-XE" }),
                            jsx("option", { value: "aruba", children: "Aruba OS-CX" }),
                            jsx("option", { value: "fortigate", children: "FortiGate (FortiOS)" })
                          ]
                        })
                      ]
                    }),
                    jsxs("label", {
                      children: [
                        tr("TNAC+ Server IP (example: 192.0.2.10)", "IP Server TNAC+ (v\xED d\u1EE5: 192.0.2.10)"),
                        jsx("input", { type: "text", value: serverIp, placeholder: "192.0.2.10", onChange: (e) => setServerIp(e.target.value) })
                      ]
                    }),
                    jsxs("label", {
                      children: [
                        tr("TACACS+ Shared Key", "Kh\xF3a chia s\u1EBB TACACS+"),
                        jsx("input", { type: "text", value: sharedKey, placeholder: "<YOUR_TACACS_SHARED_KEY>", onChange: (e) => setSharedKey(e.target.value) })
                      ]
                    }),
                    jsxs("label", {
                      children: [
                        tr("Source Interface (Cisco/Aruba)", "Source Interface (Cisco/Aruba)"),
                        jsx("input", { type: "text", value: srcIface, placeholder: "Vlan1", onChange: (e) => setSrcIface(e.target.value) })
                      ]
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-doc-code",
                  children: [
                    jsxs("div", {
                      className: "tnac-doc-code-head",
                      children: [
                        jsx("span", { children: cliCaption }),
                        jsx("button", {
                          type: "button",
                          onClick: copyCli,
                          children: copied ? tr("Copied \u2713", "\u0110\xE3 sao ch\xE9p \u2713") : tr("Copy CLI", "Sao ch\xE9p CLI")
                        })
                      ]
                    }),
                    jsx("pre", { children: cliText })
                  ]
                })
              ]
            }),
            // TAB 3: CONFIG BACKUP & SSH TOFU
            paneVisible("backup") && jsxs("div", {
              className: "tnac-doc-pane tnac-doc-grid2",
              children: [
                jsxs("div", {
                  className: "tnac-doc-panel",
                  children: [
                    jsx("h3", { children: tr("Requirements for Config Backups", "\u0110i\u1EC1u ki\u1EC7n \u0111\u1EC3 sao l\u01B0u c\u1EA5u h\xECnh th\xE0nh c\xF4ng") }),
                    jsxs("ul", {
                      children: [
                        jsx("li", { children: tr("Network: Firewall / VTY ACL allows TCP/22 from the TNAC+ server to each switch.", "K\u1EBFt n\u1ED1i m\u1EA1ng: Firewall / VTY ACL cho ph\xE9p chi\u1EC1u t\u1EEB m\xE1y ch\u1EE7 TNAC+ k\u1EBFt n\u1ED1i TCP/22 t\u1EDBi Switch.") }),
                        jsx("li", { children: tr('SSH Privilege: The backup SSH user in Backup Settings must have Privilege 15 (e.g. a dedicated TACACS+ account "tnac-backup").', 'Quy\u1EC1n SSH: T\xE0i kho\u1EA3n SSH trong C\xE0i \u0111\u1EB7t sao l\u01B0u b\u1EAFt bu\u1ED9c c\xF3 Privilege 15 (c\xF3 th\u1EC3 d\xF9ng 1 user TACACS+ ri\xEAng nh\u01B0 "tnac-backup").') }),
                        jsx("li", { children: tr("Auto-Backup on Change: Enable Command Accounting so write memory / configure terminal triggers an instant snapshot attributed to the operator.", "T\u1EF1 \u0111\u1ED9ng khi \u0111\u1ED5i c\u1EA5u h\xECnh: B\u1EADt Command Accounting \u0111\u1EC3 l\u1EC7nh write memory / configure terminal t\u1EF1 ch\u1EE5p b\u1EA3n m\u1EDBi k\xE8m t\xEAn ng\u01B0\u1EDDi s\u1EEDa.") }),
                        jsx("li", { children: tr("Secret Masking: Passwords, TACACS keys, and SNMP communities are replaced with <REDACTED> before storing in PostgreSQL.", "\u1EA8n b\xED m\u1EADt: M\u1EADt kh\u1EA9u, kh\xF3a TACACS+ v\xE0 SNMP community t\u1EF1 \u0111\u1ED9ng thay b\u1EB1ng <REDACTED> tr\u01B0\u1EDBc khi l\u01B0u v\xE0o PostgreSQL.") })
                      ]
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-doc-panel",
                  children: [
                    jsx("h3", { children: tr("SSH Host-Key Pinning (TOFU)", "C\u01A1 ch\u1EBF ghim kh\xF3a SSH (Host Key TOFU)") }),
                    jsxs("ul", {
                      children: [
                        jsx("li", { children: tr("First backup: TNAC+ pins the switch SHA-256 host key fingerprint into device_ssh_host_keys.", "L\u1EA7n sao l\u01B0u \u0111\u1EA7u ti\xEAn: TNAC+ t\u1EF1 l\u01B0u d\u1EA5u v\xE2n tay SHA-256 c\u1EE7a kh\xF3a SSH Switch v\xE0o b\u1EA3ng device_ssh_host_keys.") }),
                        jsx("li", { children: tr("Subsequent backups: Verified during key exchange before any credentials are sent, preventing MITM interception.", "C\xE1c l\u1EA7n sau: Ki\u1EC3m tra kh\u1EDBp kh\xF3a ngay khi b\u1EAFt tay SSH (tr\u01B0\u1EDBc khi g\u1EEDi m\u1EADt kh\u1EA9u) \u0111\u1EC3 ch\u1ED1ng t\u1EA5n c\xF4ng gi\u1EA3 m\u1EA1o MITM.") }),
                        jsx("li", { children: tr('Key change / hardware swap: Blocked with HostKeyMismatchError and shows a red "Trust new key" button once you verify the switch.', 'Khi thay thi\u1EBFt b\u1ECB / t\u1EA1o l\u1EA1i kh\xF3a RSA: H\u1EC7 th\u1ED1ng ch\u1EB7n v\u1EDBi HostKeyMismatchError v\xE0 hi\u1EC7n n\xFAt \u0111\u1ECF "Tin c\u1EADy kh\xF3a m\u1EDBi". Ch\u1EC9 b\u1EA5m sau khi \u0111\xE3 ki\u1EC3m tra \u0111\xFAng Switch.') }),
                        jsx("li", { children: tr("Legacy SSH algorithms: DH group1 and AES-CBC are off by default; enable only for legacy IOS 12.x hardware.", "Thu\u1EADt to\xE1n SSH c\u0169: M\u1EB7c \u0111\u1ECBnh t\u1EAFt DH group1 v\xE0 AES-CBC; ch\u1EC9 b\u1EADt trong C\xE0i \u0111\u1EB7t sao l\u01B0u n\u1EBFu c\xF3 switch IOS 12.x qu\xE1 c\u0169.") })
                      ]
                    })
                  ]
                })
              ]
            }),
            // TAB 4: ALERTS & SYSLOG
            paneVisible("alerts") && jsxs("div", {
              className: "tnac-doc-pane tnac-doc-grid2",
              children: [
                jsxs("div", {
                  className: "tnac-doc-panel",
                  children: [
                    jsx("h3", { children: tr("Slack / Mattermost Webhooks", "C\u1EA5u h\xECnh Webhook Slack / Mattermost") }),
                    jsxs("ul", {
                      children: [
                        jsx("li", { children: tr("Slack: Create a Slack App \u2192 enable Incoming Webhooks \u2192 select your SOC channel \u2192 copy the webhook URL.", "Slack: T\u1EA1o Slack App \u2192 b\u1EADt Incoming Webhooks \u2192 ch\u1ECDn k\xEAnh SOC \u2192 copy URL webhook.") }),
                        jsx("li", { children: tr("Mattermost: Integrations \u2192 Incoming Webhooks \u2192 Add Incoming Webhook \u2192 paste into Integrations \u2192 Alerts & Webhooks.", "Mattermost: Integrations \u2192 Incoming Webhooks \u2192 Add Incoming Webhook \u2192 d\xE1n v\xE0o T\xEDch h\u1EE3p \u2192 C\u1EA3nh b\xE1o & Webhook.") }),
                        jsx("li", { children: tr("SOC badges: \u{1F7E2} Login success / Recovery \xB7 \u{1F534} Service error / AuthZ denied / Failure burst \xB7 \u{1F7E1} Resource limit \xB7 \u2022 Command / Web audit.", "K\xFD hi\u1EC7u SOC: \u{1F7E2} \u0110\u0103ng nh\u1EADp th\xE0nh c\xF4ng / Kh\xF4i ph\u1EE5c \xB7 \u{1F534} L\u1ED7i d\u1ECBch v\u1EE5 / T\u1EEB ch\u1ED1i quy\u1EC1n / B\xF9ng ph\xE1t sai m\u1EADt kh\u1EA9u \xB7 \u{1F7E1} V\u01B0\u1EE3t ng\u01B0\u1EE1ng t\xE0i nguy\xEAn \xB7 \u2022 L\u1EC7nh / Thao t\xE1c Web.") }),
                        jsx("li", { children: tr("Anti-spam: Service failures require two consecutive failed checks before firing; repeats follow Reminder interval.", "Ch\u1ED1ng spam: L\u1ED7i d\u1ECBch v\u1EE5 c\u1EA7n 2 chu k\u1EF3 ki\u1EC3m tra h\u1ECFng li\xEAn ti\u1EBFp m\u1EDBi b\xE1o; nh\u1EAFc l\u1EA1i theo Chu k\u1EF3 nh\u1EAFc l\u1EA1i.") })
                      ]
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-doc-panel",
                  children: [
                    jsx("h3", { children: tr("Device Syslog Collector (UDP/514)", "Thu nh\u1EADn Syslog thi\u1EBFt b\u1ECB (UDP/514)") }),
                    jsxs("ul", {
                      children: [
                        jsx("li", { children: tr("Point switches to your TNAC+ IP on UDP/514 (e.g. logging host 192.0.2.10).", "Tr\u1ECF log t\u1EEB Switch v\u1EC1 IP m\xE1y ch\u1EE7 TNAC+ qua UDP/514 (vd: logging host 192.0.2.10).") }),
                        jsx("li", { children: tr("Retained automatically for 30 days under the dedicated Device Syslog menu.", "L\u01B0u tr\u1EEF t\u1EF1 \u0111\u1ED9ng 30 ng\xE0y v\xE0 truy c\u1EADp tr\u1EF1c ti\u1EBFp t\u1EA1i m\u1EE5c Syslog thi\u1EBFt b\u1ECB tr\xEAn thanh \u0111i\u1EC1u h\u01B0\u1EDBng.") }),
                        jsx("li", { children: tr("Use Manage device profiles to map source IPs to friendly Switch / Router / Firewall labels.", "D\xF9ng Qu\u1EA3n l\xFD profile thi\u1EBFt b\u1ECB \u0111\u1EC3 g\u1EAFn t\xEAn g\u1EE3i nh\u1EDB (Switch / Router / Firewall) theo IP ngu\u1ED3n.") }),
                        jsx("li", { children: tr("Device-scoped Web accounts only see syslog from switches inside their permitted scope.", "T\xE0i kho\u1EA3n Web b\u1ECB gi\u1EDBi h\u1EA1n Ph\u1EA1m vi thi\u1EBFt b\u1ECB ch\u1EC9 th\u1EA5y Syslog c\u1EE7a \u0111\xFAng c\xE1c Switch \u0111\u01B0\u1EE3c ph\xE2n quy\u1EC1n.") })
                      ]
                    })
                  ]
                })
              ]
            }),
            // TAB 5: RBAC & TROUBLESHOOTING
            paneVisible("trouble") && jsxs("div", {
              className: "tnac-doc-pane",
              children: [
                jsx("div", {
                  className: "tnac-doc-table-wrap",
                  children: jsxs("table", {
                    className: "tnac-doc-table",
                    children: [
                      jsx("thead", {
                        children: jsxs("tr", {
                          children: [
                            jsx("th", { children: tr("Symptom / Error", "Tri\u1EC7u ch\u1EE9ng / L\u1ED7i g\u1EB7p ph\u1EA3i") }),
                            jsx("th", { children: tr("Common Cause", "Nguy\xEAn nh\xE2n ph\u1ED5 bi\u1EBFn") }),
                            jsx("th", { children: tr("30-Second Fix", "C\xE1ch x\u1EED l\xFD nhanh (30 gi\xE2y)") })
                          ]
                        })
                      }),
                      jsx("tbody", {
                        children: TROUBLE_ROWS.map(([sym, tone, why, fix], idx) => jsxs("tr", {
                          children: [
                            jsx("td", { children: jsx("span", { className: `tnac-doc-tag ${tone}`, children: sym }) }),
                            jsx("td", { children: why }),
                            jsx("td", { children: fix })
                          ]
                        }, idx))
                      })
                    ]
                  })
                })
              ]
            })
          ]
        })
      ]
    });
  }

  // src/addons/compliance-report.ts
  function TnacComplianceReportPanel({
    hooks,
    jsx,
    jsxs,
    t,
    formatTime,
    canSend = false
  }) {
    const { useState, useEffect } = hooks;
    const [win, setWin] = useState("7d");
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(false);
    const [sending, setSending] = useState(false);
    const [exporting, setExporting] = useState("");
    const [error, setError] = useState("");
    const [toast, setToast] = useState(null);
    useEffect(() => {
      let alive = true;
      setLoading(true);
      setError("");
      fetch(
        `/api/compliance-report?window=${encodeURIComponent(win)}&format=json`,
        { credentials: "same-origin", cache: "no-store" }
      ).then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      }).then((json) => {
        if (alive) setReport(json);
      }).catch(() => {
        if (alive) setError(t("Unable to load compliance report."));
      }).finally(() => {
        if (alive) setLoading(false);
      });
      return () => {
        alive = false;
      };
    }, [win]);
    useEffect(() => {
      if (!toast) return;
      const timer = setTimeout(() => setToast(null), 3e3);
      return () => clearTimeout(timer);
    }, [toast]);
    async function sendToWebhook() {
      setSending(true);
      try {
        const sess = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
        if (!sess.ok) throw Error();
        const { csrf_token } = await sess.json();
        const res = await fetch("/api/compliance-report/send", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": csrf_token
          },
          body: JSON.stringify({ window: win })
        });
        if (!res.ok) throw Error();
        setToast({ text: t("Compliance report queued for webhook delivery."), error: false });
      } catch {
        setToast({
          text: t("Unable to queue compliance report. Check webhook settings or cooldown."),
          error: true
        });
      } finally {
        setSending(false);
      }
    }
    async function downloadExport(fmt) {
      setExporting(fmt);
      try {
        const res = await fetch(
          `/api/compliance-report?window=${encodeURIComponent(win)}&format=${fmt}`,
          { credentials: "same-origin", cache: "no-store" }
        );
        if (!res.ok) throw Error();
        const text = await res.text();
        const mime = fmt === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8";
        const payload = fmt === "csv" ? `\uFEFF${text}` : text;
        const url = URL.createObjectURL(new Blob([payload], { type: mime }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `tnac-compliance-${win}.${fmt}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
      } catch {
        setToast({ text: t("Unable to load compliance report."), error: true });
      } finally {
        setExporting("");
      }
    }
    const fmtTime = (iso) => formatTime ? formatTime(iso) : iso;
    const summary = report?.summary;
    return jsxs("section", {
      className: "card",
      style: { marginBottom: "18px" },
      children: [
        jsxs("div", {
          style: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "12px"
          },
          children: [
            jsxs("div", {
              style: { display: "inline-flex", alignItems: "center", gap: "8px" },
              children: [
                jsx("h2", { style: { margin: 0 }, children: t("Compliance Report") }),
                jsx(globalThis.TnacInfoTip, {
                  hooks,
                  jsx,
                  jsxs,
                  text: t(
                    "Summarizes failed logins, switch configuration changes, and locked accounts for weekly or monthly audits. Export CSV/HTML or send via Webhook."
                  )
                })
              ]
            }),
            jsxs("div", {
              style: { display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" },
              children: [
                jsxs("div", {
                  className: "tnac-win-seg",
                  role: "group",
                  "aria-label": t("Compliance period"),
                  children: [
                    jsx("button", {
                      type: "button",
                      className: `tnac-win-btn${win === "7d" ? " is-active" : ""}`,
                      "aria-pressed": win === "7d" ? "true" : "false",
                      onClick: () => setWin("7d"),
                      children: t("Weekly (7d)")
                    }),
                    jsx("button", {
                      type: "button",
                      className: `tnac-win-btn${win === "30d" ? " is-active" : ""}`,
                      "aria-pressed": win === "30d" ? "true" : "false",
                      onClick: () => setWin("30d"),
                      children: t("Monthly (30d)")
                    })
                  ]
                }),
                jsx("button", {
                  type: "button",
                  className: "secondary",
                  disabled: loading || exporting !== "",
                  onClick: () => downloadExport("csv"),
                  children: exporting === "csv" ? t("Loading\u2026") : t("Export CSV")
                }),
                jsx("button", {
                  type: "button",
                  className: "secondary",
                  disabled: loading || exporting !== "",
                  onClick: () => downloadExport("html"),
                  children: exporting === "html" ? t("Loading\u2026") : t("Export HTML")
                }),
                canSend && jsx("button", {
                  type: "button",
                  disabled: sending || loading,
                  onClick: sendToWebhook,
                  children: sending ? t("Sending\u2026") : t("Send to Webhook")
                })
              ]
            })
          ]
        }),
        toast && jsx("p", {
          className: toast.error ? "tnac-toast error" : "tnac-toast",
          role: "status",
          onClick: () => setToast(null),
          children: toast.text
        }),
        error && jsx("p", {
          className: "error",
          role: "alert",
          children: error
        }),
        loading && !report && jsx("p", { className: "hint", children: t("Loading\u2026") }),
        report && summary && jsxs("div", {
          style: { display: "grid", gap: "16px" },
          children: [
            // KPI Grid
            jsxs("div", {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: "12px"
              },
              children: [
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)"
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Auth success rate")
                    }),
                    jsx("strong", {
                      style: { fontSize: "22px", color: "var(--neu-ink)" },
                      children: `${summary.auth_success_rate}%`
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.auth_passed} ${t("Passed")} / ${summary.auth_total} ${t("Total")}`
                    })
                  ]
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)"
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Failed logins")
                    }),
                    jsx("strong", {
                      style: {
                        fontSize: "22px",
                        color: summary.auth_failed > 0 ? "var(--neu-danger)" : "var(--neu-success)"
                      },
                      children: String(summary.auth_failed)
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.failed_users} ${t("Users")} \xB7 ${summary.failed_devices} ${t("Devices")}`
                    })
                  ]
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)"
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Config changes")
                    }),
                    jsx("strong", {
                      style: { fontSize: "22px", color: "var(--neu-ink)" },
                      children: String(summary.config_change_commands)
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${t("Backups")}: ${summary.config_backups_ok} OK / ${summary.config_backups_error} Err`
                    })
                  ]
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)"
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Locked accounts")
                    }),
                    jsx("strong", {
                      style: {
                        fontSize: "22px",
                        color: summary.locked_accounts > 0 ? "var(--neu-danger)" : "var(--neu-ink)"
                      },
                      children: String(summary.locked_accounts)
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.disabled_accounts} ${t("Disabled")} / ${summary.total_users} ${t("Users")}`
                    })
                  ]
                })
              ]
            }),
            // Tables Grid: Top Failed Logins + Locked/Disabled Accounts
            jsxs("div", {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                gap: "14px"
              },
              children: [
                jsxs("div", {
                  children: [
                    jsx("h3", {
                      style: { margin: "0 0 8px", fontSize: "14px" },
                      children: t("Top failed logins")
                    }),
                    jsx("div", {
                      className: "table-scroll",
                      children: jsxs("table", {
                        children: [
                          jsx("thead", {
                            children: jsxs("tr", {
                              children: [
                                jsx("th", { children: t("Username") }),
                                jsx("th", { children: t("Device") }),
                                jsx("th", { children: t("Failures") })
                              ]
                            })
                          }),
                          jsx("tbody", {
                            children: report.top_failures.length ? report.top_failures.map(
                              (row, idx) => jsxs(
                                "tr",
                                {
                                  children: [
                                    jsx("td", { children: row.username || t("Unknown") }),
                                    jsx("td", {
                                      children: jsx("code", { children: row.device || "\u2014" })
                                    }),
                                    jsx("td", { children: String(row.count) })
                                  ]
                                },
                                `${row.username ?? ""}-${row.device ?? ""}-${idx}`
                              )
                            ) : jsx("tr", {
                              children: jsx("td", {
                                colSpan: 3,
                                className: "hint",
                                children: t("No failed authentications recorded.")
                              })
                            })
                          })
                        ]
                      })
                    })
                  ]
                }),
                jsxs("div", {
                  children: [
                    jsx("h3", {
                      style: { margin: "0 0 8px", fontSize: "14px" },
                      children: t("Locked & disabled accounts")
                    }),
                    jsx("div", {
                      className: "table-scroll",
                      children: jsxs("table", {
                        children: [
                          jsx("thead", {
                            children: jsxs("tr", {
                              children: [
                                jsx("th", { children: t("Username") }),
                                jsx("th", { children: t("Status") })
                              ]
                            })
                          }),
                          jsx("tbody", {
                            children: report.restricted_accounts.length ? report.restricted_accounts.slice(0, 10).map(
                              (acc) => jsxs(
                                "tr",
                                {
                                  children: [
                                    jsx("td", { children: acc.username }),
                                    jsx("td", {
                                      children: jsx("span", {
                                        className: `tnac-status-pill ${acc.locked ? "pill-bad" : "pill-warn"}`,
                                        children: acc.locked ? t("Locked") : t("Disabled")
                                      })
                                    })
                                  ]
                                },
                                acc.username
                              )
                            ) : jsx("tr", {
                              children: jsx("td", {
                                colSpan: 2,
                                className: "hint",
                                children: t("No locked or disabled accounts.")
                              })
                            })
                          })
                        ]
                      })
                    })
                  ]
                })
              ]
            }),
            // Recent Configuration-Change Commands
            jsxs("div", {
              children: [
                jsx("h3", {
                  style: { margin: "0 0 8px", fontSize: "14px" },
                  children: t("Recent configuration-change commands")
                }),
                jsx("div", {
                  className: "table-scroll",
                  children: jsxs("table", {
                    children: [
                      jsx("thead", {
                        children: jsxs("tr", {
                          children: [
                            jsx("th", { children: t("Time") }),
                            jsx("th", { children: t("Username") }),
                            jsx("th", { children: t("Device") }),
                            jsx("th", { children: t("Command") })
                          ]
                        })
                      }),
                      jsx("tbody", {
                        children: report.config_changes.length ? report.config_changes.slice(0, 15).map(
                          (cmd, idx) => jsxs(
                            "tr",
                            {
                              children: [
                                jsx("td", { children: fmtTime(cmd.timestamp) }),
                                jsx("td", { children: cmd.username }),
                                jsx("td", { children: jsx("code", { children: cmd.device }) }),
                                jsx("td", { children: jsx("code", { children: cmd.command }) })
                              ]
                            },
                            `${cmd.timestamp}-${idx}`
                          )
                        ) : jsx("tr", {
                          children: jsx("td", {
                            colSpan: 4,
                            className: "hint",
                            children: t("No configuration-change commands recorded.")
                          })
                        })
                      })
                    ]
                  })
                })
              ]
            })
          ]
        })
      ]
    });
  }

  // src/addons/sidebar-enhancer.ts
  function initSidebarSubmenuEnhancer() {
    const win = window;
    if (typeof window === "undefined" || win.__tnacSidebarInit) return;
    win.__tnacSidebarInit = true;
    const animTimers = /* @__PURE__ */ new WeakMap();
    function markAnimating(el) {
      el.classList.add("is-animating");
      const prev = animTimers.get(el);
      if (prev) window.clearTimeout(prev);
      const cleanup = () => {
        el.classList.remove("is-animating");
        el.removeEventListener("transitionend", onEnd);
        animTimers.delete(el);
      };
      const onEnd = (e) => {
        const te = e;
        if (te.target === el && te.propertyName === "grid-template-rows") cleanup();
      };
      el.addEventListener("transitionend", onEnd);
      animTimers.set(el, window.setTimeout(cleanup, 300));
    }
    function closeAllFlyouts(returnFocusBtn) {
      document.querySelectorAll('.nav-children[data-flyout="true"]').forEach((el) => {
        el.removeAttribute("data-flyout");
        el.querySelectorAll(".nav-child").forEach((a) => a.setAttribute("tabindex", "-1"));
        const btn = el.closest(".nav-group")?.querySelector(".nav-item");
        if (btn) btn.setAttribute("aria-expanded", "false");
      });
      if (returnFocusBtn && typeof returnFocusBtn.focus === "function") {
        returnFocusBtn.focus();
      }
    }
    function openFlyout(group) {
      const children = group?.querySelector(".nav-children");
      const btn = group?.querySelector(".nav-item");
      if (!children || !btn) return;
      const wasOpen = children.getAttribute("data-flyout") === "true";
      closeAllFlyouts();
      if (wasOpen) return;
      children.setAttribute("data-flyout", "true");
      btn.setAttribute("aria-expanded", "true");
      children.querySelectorAll(".nav-child").forEach((a) => a.setAttribute("tabindex", "0"));
    }
    function bindNav(nav) {
      if (nav.dataset.tnacEnhanced === "1") return;
      nav.dataset.tnacEnhanced = "1";
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          nav.classList.add("tnac-nav-ready");
        });
      });
      const attrObs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === "attributes" && m.attributeName === "data-open" && m.target instanceof Element && m.target.classList.contains("nav-children")) {
            if (nav.classList.contains("tnac-nav-ready")) {
              markAnimating(m.target);
            }
          }
        }
      });
      attrObs.observe(nav, { attributes: true, subtree: true, attributeFilter: ["data-open"] });
      nav.addEventListener("click", (e) => {
        const target = e.target;
        if (!target) return;
        const workspace = nav.closest(".workspace");
        const isCollapsed = workspace?.classList.contains("menu-collapsed") || document.querySelector(".menu-collapsed")?.contains(nav);
        const itemBtn = target.closest(".nav-item");
        if (isCollapsed && itemBtn) {
          const group = itemBtn.closest(".nav-group");
          if (group?.querySelector(".nav-children")) {
            e.preventDefault();
            openFlyout(group);
          }
          return;
        }
        if (target.closest(".nav-child")) {
          closeAllFlyouts();
        }
      });
      nav.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          const openFly = nav.querySelector('.nav-children[data-flyout="true"]');
          if (openFly) {
            e.preventDefault();
            const btn = openFly.closest(".nav-group")?.querySelector(".nav-item");
            closeAllFlyouts(btn);
          }
          return;
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const focusables = Array.from(nav.querySelectorAll(".nav-item, .nav-child")).filter((el) => {
          if (el.classList.contains("nav-item")) return true;
          const wrap = el.closest(".nav-children");
          return Boolean(
            wrap && (wrap.getAttribute("data-open") === "true" || wrap.getAttribute("data-flyout") === "true")
          );
        });
        if (!focusables.length) return;
        const curIdx = document.activeElement instanceof HTMLElement ? focusables.indexOf(document.activeElement) : -1;
        if (curIdx === -1) return;
        e.preventDefault();
        const nextIdx = e.key === "ArrowDown" ? (curIdx + 1) % focusables.length : (curIdx - 1 + focusables.length) % focusables.length;
        focusables[nextIdx].focus();
      });
    }
    document.addEventListener("pointerdown", (e) => {
      const nav = document.getElementById("workspace-navigation");
      if (nav && e.target instanceof Node && !nav.contains(e.target)) closeAllFlyouts();
    });
    let navCheckScheduled = false;
    const rootObs = new MutationObserver(() => {
      if (navCheckScheduled) return;
      navCheckScheduled = true;
      window.requestAnimationFrame(() => {
        navCheckScheduled = false;
        const nav = document.getElementById("workspace-navigation");
        if (nav && nav.dataset.tnacEnhanced !== "1") bindNav(nav);
      });
    });
    function start() {
      const nav = document.getElementById("workspace-navigation");
      if (nav) bindNav(nav);
      rootObs.observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }

  // src/addons/web-admins.ts
  globalThis.TnacWebAdmins = function WebAdmins({ hooks, jsx, jsxs, vietnamese }) {
    const t = (en, vi) => vietnamese ? vi : en;
    const [data, setData] = hooks.useState(null);
    const [busy, setBusy] = hooks.useState(false);
    const [toast, setToast] = hooks.useState(null);
    const [modalMode, setModalMode] = hooks.useState(null);
    const [editMember, setEditMember] = hooks.useState(null);
    const [username, setUsername] = hooks.useState("");
    const [password, setPassword] = hooks.useState("");
    const [showPass, setShowPass] = hooks.useState(false);
    const [rolePreset, setRolePreset] = hooks.useState("super_admin");
    const [features, setFeatures] = hooks.useState([]);
    const [scopeMode, setScopeMode] = hooks.useState("all");
    const [scopeTab, setScopeTab] = hooks.useState("groups");
    const [groupIds, setGroupIds] = hooks.useState([]);
    const [deviceAddrs, setDeviceAddrs] = hooks.useState([]);
    const [groupQuery, setGroupQuery] = hooks.useState("");
    const [deviceQuery, setDeviceQuery] = hooks.useState("");
    const [confirmAction, setConfirmAction] = hooks.useState(null);
    const endpoint = "/api/web-admins";
    const PRESETS = {
      super_admin: {
        label: t("Admin", "Admin (To\xE0n quy\u1EC1n)"),
        desc: t("Full Web UI access across all features, devices, and administrators.", "To\xE0n quy\u1EC1n tr\xEAn Web UI: m\u1ECDi t\xEDnh n\u0103ng, thi\u1EBFt b\u1ECB v\xE0 t\xE0i kho\u1EA3n qu\u1EA3n tr\u1ECB."),
        features: [
          "overview.view",
          "network.view",
          "network.manage",
          "identity.view",
          "identity.manage",
          "device_access.view",
          "device_access.manage",
          "logs.aaa.view",
          "logs.syslog.view",
          "logs.audit.view",
          "system.manage"
        ],
        badgeBg: "var(--neu-success-bg)",
        badgeColor: "var(--neu-success)",
        badgeBorder: "var(--neu-success-bdr)"
      },
      soc_viewer: {
        label: t("Read-Only", "Read-Only (Ch\u1EC9 xem)"),
        desc: t("View Dashboard, Devices, Users, and Logs without editing or revealing keys.", "Ch\u1EC9 xem Dashboard, Devices, Users, Logs & Syslog \u2014 kh\xF4ng s\u1EEDa, x\xF3a hay xem Shared Key."),
        features: [
          "overview.view",
          "network.view",
          "identity.view",
          "device_access.view",
          "logs.aaa.view",
          "logs.syslog.view",
          "logs.audit.view"
        ],
        badgeBg: "var(--neu-info-bg)",
        badgeColor: "var(--neu-info)",
        badgeBorder: "var(--neu-info-bdr)"
      },
      site_operator: {
        label: t("Operator", "V\u1EADn h\xE0nh"),
        desc: t("Manage assigned devices & groups, view AAA logs and Syslog.", "Qu\u1EA3n l\xFD thi\u1EBFt b\u1ECB & group \u0111\u01B0\u1EE3c giao, xem AAA Logs v\xE0 Syslog."),
        features: ["overview.view", "network.view", "network.manage", "logs.aaa.view", "logs.syslog.view"],
        badgeBg: "var(--neu-info-bg)",
        badgeColor: "var(--neu-info)",
        badgeBorder: "var(--neu-info-bdr)"
      },
      user_helpdesk: {
        label: t("Helpdesk", "H\u1ED7 tr\u1EE3 user"),
        desc: t("Manage device users & identity groups.", "Qu\u1EA3n l\xFD user \u0111\u0103ng nh\u1EADp thi\u1EBFt b\u1ECB v\xE0 identity groups."),
        features: ["identity.view", "identity.manage"],
        badgeBg: "var(--neu-warn-bg)",
        badgeColor: "var(--neu-warn)",
        badgeBorder: "var(--neu-warn-bdr)"
      },
      custom: {
        label: t("Custom", "T\xF9y ch\u1EC9nh"),
        desc: t("Choose exact feature permissions and device scope below.", "T\u1EF1 ch\u1ECDn chi ti\u1EBFt t\u1EEBng nh\xF3m t\xEDnh n\u0103ng v\xE0 ph\u1EA1m vi thi\u1EBFt b\u1ECB."),
        features: ["overview.view"],
        badgeBg: "var(--neu-surface-alt)",
        badgeColor: "var(--neu-ink)",
        badgeBorder: "var(--neu-line)"
      }
    };
    async function load() {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw Error();
      setData(await response.json());
    }
    hooks.useEffect(() => {
      load().catch(() => setToast({
        text: t("Web administrator access requires Super Admin permission.", "C\u1EA7n quy\u1EC1n Qu\u1EA3n tr\u1ECB to\xE0n quy\u1EC1n (Super Admin) \u0111\u1EC3 qu\u1EA3n l\xFD m\u1EE5c n\xE0y."),
        error: true
      }));
    }, []);
    hooks.useEffect(() => {
      if (!toast) return;
      const timer = setTimeout(() => setToast(null), 2500);
      return () => clearTimeout(timer);
    }, [toast]);
    hooks.useEffect(() => {
      if (!modalMode && !confirmAction) return;
      const onKey = (e) => {
        if (e.key === "Escape" && !busy) {
          setModalMode(null);
          setConfirmAction(null);
        }
      };
      globalThis.addEventListener("keydown", onKey);
      return () => globalThis.removeEventListener("keydown", onKey);
    }, [modalMode, confirmAction, busy]);
    async function save(fields, successMsg) {
      setBusy(true);
      try {
        const session = await fetch("/api/session", { cache: "no-store" });
        if (!session.ok) throw Error();
        const { csrf_token } = await session.json();
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf_token },
          body: JSON.stringify(fields)
        });
        if (!response.ok) throw Error();
        await load();
        setToast({ text: successMsg || t("Changes saved.", "\u0110\xE3 l\u01B0u thay \u0111\u1ED5i."), error: false });
        return true;
      } catch {
        setToast({
          text: t("Unable to save. Check permissions, inputs, and password rules.", "Kh\xF4ng l\u01B0u \u0111\u01B0\u1EE3c. Ki\u1EC3m tra quy\u1EC1n, d\u1EEF li\u1EC7u nh\u1EADp v\xE0 quy t\u1EAFc m\u1EADt kh\u1EA9u."),
          error: true
        });
        return false;
      } finally {
        setBusy(false);
      }
    }
    function applyPreset(presetKey) {
      setRolePreset(presetKey);
      const p = PRESETS[presetKey] || PRESETS.custom;
      setFeatures([...p.features]);
      if (presetKey === "super_admin") {
        setScopeMode("all");
        setGroupIds([]);
        setDeviceAddrs([]);
      }
    }
    function openCreate() {
      setEditMember(null);
      setUsername("");
      setPassword("");
      setShowPass(false);
      applyPreset("soc_viewer");
      setScopeMode("all");
      setScopeTab("groups");
      setGroupIds([]);
      setDeviceAddrs([]);
      setGroupQuery("");
      setDeviceQuery("");
      setModalMode("create");
    }
    function openEdit(member) {
      const acc = member.access || {
        role_preset: "super_admin",
        features: PRESETS.super_admin.features,
        scope_mode: "all",
        device_group_ids: [],
        device_addresses: []
      };
      setEditMember(member);
      const presetKey = acc.role_preset && acc.role_preset in PRESETS ? acc.role_preset : "custom";
      setRolePreset(presetKey);
      setFeatures([...acc.features || []]);
      setScopeMode(acc.scope_mode === "scoped" ? "scoped" : "all");
      setScopeTab("groups");
      setGroupIds([...acc.device_group_ids || []]);
      setDeviceAddrs([...acc.device_addresses || []]);
      setGroupQuery("");
      setDeviceQuery("");
      setModalMode("edit");
    }
    function setModuleLevel(prefix, level) {
      setRolePreset("custom");
      setFeatures((prev) => {
        const next = prev.filter((f) => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== "system.manage");
        if (level === "view") next.push(`${prefix}.view`);
        if (level === "manage") next.push(`${prefix}.view`, `${prefix}.manage`);
        return next;
      });
    }
    function toggleFeature(feat) {
      setRolePreset("custom");
      setFeatures((prev) => {
        const cleaned = prev.filter((f) => f !== "system.manage");
        return cleaned.includes(feat) ? cleaned.filter((f) => f !== feat) : [...cleaned, feat];
      });
    }
    function toggleId(list, setter, id) {
      setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    }
    function buildAccessPayload() {
      if (rolePreset === "super_admin") {
        return { role_preset: "super_admin", scope_mode: "all" };
      }
      return {
        role_preset: rolePreset,
        features: features.filter((f) => f !== "system.manage"),
        scope_mode: scopeMode,
        device_group_ids: scopeMode === "scoped" ? groupIds : [],
        device_addresses: scopeMode === "scoped" ? deviceAddrs : []
      };
    }
    async function handleModalSubmit(e) {
      e.preventDefault();
      const access = buildAccessPayload();
      if (access.role_preset !== "super_admin" && (!access.features || !access.features.length)) {
        setToast({ text: t("Select at least one feature permission.", "Ch\u1ECDn \xEDt nh\u1EA5t m\u1ED9t quy\u1EC1n t\xEDnh n\u0103ng."), error: true });
        return;
      }
      if (modalMode === "create") {
        const ok = await save(
          { username: username.trim(), password, access },
          t("Administrator added.", "\u0110\xE3 th\xEAm t\xE0i kho\u1EA3n Web.")
        );
        if (ok) setModalMode(null);
      } else if (modalMode === "edit" && editMember) {
        const ok = await save(
          { subject: editMember.id, access },
          t("Access permissions updated.", "\u0110\xE3 c\u1EADp nh\u1EADt quy\u1EC1n truy c\u1EADp.")
        );
        if (ok) setModalMode(null);
      }
    }
    function roleBadge(member) {
      const acc = member.access || { role_preset: "super_admin", features: PRESETS.super_admin.features };
      const meta = acc.role_preset && acc.role_preset in PRESETS ? PRESETS[acc.role_preset] : PRESETS.custom;
      return jsx("span", {
        style: {
          display: "inline-block",
          padding: "2px 10px",
          borderRadius: "999px",
          fontSize: "12px",
          fontWeight: 600,
          background: meta.badgeBg,
          color: meta.badgeColor,
          border: `1px solid ${meta.badgeBorder}`
        },
        children: acc.role_preset === "custom" ? `${meta.label} (${(acc.features || []).length})` : meta.label
      });
    }
    function scopeBadge(member) {
      const acc = member.access || { scope_mode: "all" };
      if (acc.scope_mode !== "scoped") {
        return jsx("span", { style: { fontSize: "12px", color: "#475569" }, children: t("All devices", "T\u1EA5t c\u1EA3 thi\u1EBFt b\u1ECB") });
      }
      const gc = (acc.device_group_ids || []).length;
      const dc = (acc.device_addresses || []).length;
      const parts = [];
      if (gc) parts.push(t(`${gc} group${gc > 1 ? "s" : ""}`, `${gc} group`));
      if (dc) parts.push(t(`${dc} device${dc > 1 ? "s" : ""}`, `${dc} thi\u1EBFt b\u1ECB`));
      return jsx("span", {
        style: {
          display: "inline-block",
          padding: "2px 8px",
          borderRadius: "6px",
          fontSize: "12px",
          fontWeight: 500,
          background: "var(--neu-warn-bg)",
          color: "var(--neu-warn)",
          border: "1px solid var(--neu-warn-bdr)"
        },
        children: parts.length ? parts.join(" \xB7 ") : t("No devices", "Ch\u01B0a ch\u1ECDn thi\u1EBFt b\u1ECB")
      });
    }
    function statusBadge(m) {
      if (!m.enabled) {
        return jsx("span", {
          style: { display: "inline-block", padding: "2px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: "var(--neu-surface-alt)", color: "var(--neu-muted)", border: "1px solid var(--neu-line)" },
          children: t("Disabled", "\u0110\xE3 t\u1EAFt")
        });
      }
      if (m.locked) {
        return jsx("span", {
          style: { display: "inline-block", padding: "2px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: "var(--neu-danger-bg)", color: "var(--neu-danger)", border: "1px solid var(--neu-danger-bdr)" },
          children: t("Locked", "\u0110\xE3 kh\xF3a")
        });
      }
      return jsx("span", {
        style: { display: "inline-block", padding: "2px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: "var(--neu-success-bg)", color: "var(--neu-success)", border: "1px solid var(--neu-success-bdr)" },
        children: t("Enabled", "\u0110ang ho\u1EA1t \u0111\u1ED9ng")
      });
    }
    function actionBtn(member, operation, label, danger) {
      return jsx("button", {
        type: "button",
        className: danger ? "danger" : "secondary",
        disabled: busy || member.id === data?.actor,
        onClick: () => setConfirmAction({ member, operation, label, danger }),
        children: label
      }, operation);
    }
    function levelOf(prefix) {
      if (features.includes(`${prefix}.manage`)) return "manage";
      if (features.includes(`${prefix}.view`)) return "view";
      return "none";
    }
    const availGroups = data && data.available_groups || [];
    const availDevices = data && data.available_devices || [];
    const filteredGroups = availGroups.filter((g2) => !groupQuery.trim() || g2.name.toLowerCase().includes(groupQuery.trim().toLowerCase()));
    const filteredDevices = availDevices.filter((d) => {
      const q = deviceQuery.trim().toLowerCase();
      return !q || d.name.toLowerCase().includes(q) || d.address.includes(q);
    });
    function renderAccessModal() {
      if (!modalMode) return null;
      const isCreate = modalMode === "create";
      const isSuper = rolePreset === "super_admin";
      const activePreset = PRESETS[rolePreset] || PRESETS.custom;
      const scopeSummary = isSuper || scopeMode === "all" ? t("All devices", "T\u1EA5t c\u1EA3 thi\u1EBFt b\u1ECB") : t(`${groupIds.length} group(s), ${deviceAddrs.length} device(s)`, `${groupIds.length} group, ${deviceAddrs.length} thi\u1EBFt b\u1ECB`);
      return jsx("div", {
        className: "tnac-confirm-backdrop",
        onClick: (e) => {
          if (e.target === e.currentTarget && !busy) setModalMode(null);
        },
        children: jsxs("form", {
          className: "tnac-rbac-modal",
          role: "dialog",
          "aria-modal": "true",
          onSubmit: handleModalSubmit,
          children: [
            // Header
            jsxs("div", {
              className: "tnac-rbac-header",
              children: [
                jsx("h3", {
                  children: isCreate ? t("Add Web Console Account", "Th\xEAm t\xE0i kho\u1EA3n Web Console") : t(`Edit Access \u2014 ${editMember?.username ?? ""}`, `Ph\xE2n quy\u1EC1n \u2014 ${editMember?.username ?? ""}`)
                }),
                jsx("button", {
                  type: "button",
                  className: "tnac-rbac-close",
                  "aria-label": t("Close", "\u0110\xF3ng"),
                  disabled: busy,
                  onClick: () => setModalMode(null),
                  children: "\xD7"
                })
              ]
            }),
            // Body (2-column compact layout fits 100% zoom)
            jsxs("div", {
              className: "tnac-rbac-body",
              children: [
                isCreate && jsxs("div", {
                  className: "tnac-rbac-cred-row",
                  children: [
                    jsxs("label", {
                      style: { margin: 0 },
                      children: [
                        jsx("span", { style: { display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px", color: "#334155" }, children: t("Username", "T\xEAn t\xE0i kho\u1EA3n") }),
                        jsx("input", {
                          value: username,
                          onChange: (e) => setUsername(e.target.value),
                          placeholder: t("e.g. operator.north", "VD: operator.bac"),
                          autoComplete: "off",
                          required: true,
                          style: { margin: 0, padding: "7px 10px", fontSize: "13px" }
                        })
                      ]
                    }),
                    jsxs("label", {
                      style: { margin: 0 },
                      children: [
                        jsx("span", { style: { display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px", color: "#334155" }, children: t("Password (12+ chars, A-z, 0-9, symbol)", "M\u1EADt kh\u1EA9u (\u2265 12 k\xFD t\u1EF1, hoa/th\u01B0\u1EDDng/s\u1ED1/k\xFD t\u1EF1 \u0111\u1EB7c bi\u1EC7t)") }),
                        jsxs("div", {
                          style: { display: "flex", gap: "6px" },
                          children: [
                            jsx("input", {
                              type: showPass ? "text" : "password",
                              value: password,
                              onChange: (e) => setPassword(e.target.value),
                              autoComplete: "new-password",
                              required: true,
                              style: { flex: 1, margin: 0, padding: "7px 10px", fontSize: "13px" }
                            }),
                            jsx("button", {
                              type: "button",
                              className: "secondary",
                              onClick: () => setShowPass((v) => !v),
                              style: { whiteSpace: "nowrap", padding: "6px 10px", fontSize: "12px", minHeight: "34px" },
                              children: showPass ? t("Hide", "\u1EA8n") : t("Show", "Hi\u1EC7n")
                            })
                          ]
                        })
                      ]
                    })
                  ]
                }),
                // Role Preset Bar
                jsxs("div", {
                  className: "tnac-rbac-presets",
                  children: [
                    jsxs("span", {
                      style: { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#475569", marginRight: "4px" },
                      children: [
                        t("Role:", "Vai tr\xF2:"),
                        jsx(globalThis.TnacInfoTip, {
                          hooks,
                          jsx,
                          jsxs,
                          text: t("Pick a quick role preset or switch to Custom for per-module permissions.", "Ch\u1ECDn m\u1EABu quy\u1EC1n nhanh ho\u1EB7c T\xF9y ch\u1EC9nh \u0111\u1EC3 c\u1EA5p quy\u1EC1n t\u1EEBng m\u1EE5c.")
                        })
                      ]
                    }),
                    ...["super_admin", "soc_viewer", "custom"].map((key) => {
                      const meta = PRESETS[key];
                      return jsx("button", {
                        type: "button",
                        className: rolePreset === key ? "" : "secondary",
                        onClick: () => applyPreset(key),
                        children: meta.label
                      }, key);
                    }),
                    jsx("span", { style: { fontSize: "12px", color: "#64748b", marginLeft: "auto" }, children: activePreset.desc })
                  ]
                }),
                // Main 2-column grid (or compact Super Admin notice)
                isSuper ? jsx("div", {
                  className: "tnac-rbac-panel",
                  style: { background: "var(--neu-success-bg)", borderColor: "var(--neu-success-bdr)", color: "var(--neu-success)", fontSize: "13px" },
                  children: t(
                    "Super Admin has unrestricted access to all modules, devices, logs, alerts, and Web administrator management.",
                    "To\xE0n quy\u1EC1n (Super Admin) c\xF3 \u0111\u1EA7y \u0111\u1EE7 quy\u1EC1n tr\xEAn m\u1ECDi t\xEDnh n\u0103ng, thi\u1EBFt b\u1ECB, nh\u1EADt k\xFD, c\u1EA3nh b\xE1o v\xE0 qu\u1EA3n l\xFD t\xE0i kho\u1EA3n Web."
                  )
                }) : jsxs("div", {
                  className: "tnac-rbac-grid",
                  children: [
                    // Left Column: Feature Permissions
                    jsxs("div", {
                      className: "tnac-rbac-panel",
                      children: [
                        jsxs("div", {
                          className: "tnac-rbac-panel-title",
                          style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                          children: [
                            t("Feature Permissions", "Quy\u1EC1n t\xEDnh n\u0103ng"),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Controls which console screens this account can view or modify.", "Quy \u0111\u1ECBnh c\xE1c m\xE0n h\xECnh Web Console t\xE0i kho\u1EA3n n\xE0y \u0111\u01B0\u1EE3c xem ho\u1EB7c s\u1EEDa.")
                            })
                          ]
                        }),
                        jsxs("div", {
                          className: "tnac-rbac-row",
                          children: [
                            jsx("span", { style: { fontWeight: 600 }, children: t("Overview (Dashboard)", "T\u1ED5ng quan (Dashboard)") }),
                            jsxs("label", {
                              className: features.includes("overview.view") ? "tnac-rbac-pill active" : "tnac-rbac-pill",
                              children: [
                                jsx("input", {
                                  type: "checkbox",
                                  checked: features.includes("overview.view"),
                                  onChange: () => toggleFeature("overview.view")
                                }),
                                t("View", "Xem")
                              ]
                            })
                          ]
                        }),
                        ...[
                          ["network", t("Network Devices", "Thi\u1EBFt b\u1ECB m\u1EA1ng")],
                          ["identity", t("Identity & Access", "Danh t\xEDnh & Truy c\u1EADp")],
                          ["device_access", t("Device Permissions", "Quy\u1EC1n thi\u1EBFt b\u1ECB")]
                        ].map(([prefix, label]) => jsxs("div", {
                          className: "tnac-rbac-row",
                          children: [
                            jsx("span", { style: { fontWeight: 600 }, children: label }),
                            jsx("select", {
                              "aria-label": label,
                              value: levelOf(prefix),
                              onChange: (e) => setModuleLevel(prefix, e.target.value),
                              children: [
                                jsx("option", { value: "none", children: t("Hidden", "\u1EA8n") }, "none"),
                                jsx("option", { value: "view", children: t("View only", "Ch\u1EC9 xem") }, "view"),
                                jsx("option", { value: "manage", children: t("View & Manage", "Xem & Qu\u1EA3n l\xFD") }, "manage")
                              ]
                            })
                          ]
                        }, prefix)),
                        jsxs("div", {
                          className: "tnac-rbac-row",
                          style: { flexDirection: "column", alignItems: "stretch", gap: "6px" },
                          children: [
                            jsx("span", { style: { fontWeight: 600 }, children: t("Logs & Monitoring (View)", "Nh\u1EADt k\xFD & Gi\xE1m s\xE1t (Ch\u1EC9 xem)") }),
                            jsx("div", {
                              className: "tnac-rbac-checks",
                              children: [
                                ["logs.aaa.view", t("AAA Logs", "AAA Logs")],
                                ["logs.syslog.view", t("Device Syslog", "Device Syslog")],
                                ["logs.audit.view", t("Audit Log", "Audit Log")]
                              ].map(([feat, label]) => jsxs("label", {
                                className: features.includes(feat) ? "tnac-rbac-pill active" : "tnac-rbac-pill",
                                children: [
                                  jsx("input", {
                                    type: "checkbox",
                                    checked: features.includes(feat),
                                    onChange: () => toggleFeature(feat)
                                  }),
                                  label
                                ]
                              }, feat))
                            })
                          ]
                        })
                      ]
                    }),
                    // Right Column: Device Scope
                    jsxs("div", {
                      className: "tnac-rbac-panel",
                      children: [
                        jsxs("div", {
                          className: "tnac-rbac-panel-title",
                          style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                          children: [
                            t("Device Scope", "Ph\u1EA1m vi thi\u1EBFt b\u1ECB"),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Restricts visible switches across Overview, Devices, Config Backups, Logs, and Syslog.", "Gi\u1EDBi h\u1EA1n switch \u0111\u01B0\u1EE3c th\u1EA5y \u1EDF T\u1ED5ng quan, Thi\u1EBFt b\u1ECB, Sao l\u01B0u, Logs v\xE0 Syslog.")
                            })
                          ]
                        }),
                        jsxs("div", {
                          className: "tnac-rbac-tabs",
                          children: [
                            jsx("button", {
                              type: "button",
                              className: scopeMode === "all" ? "" : "secondary",
                              onClick: () => setScopeMode("all"),
                              children: t("All devices", "T\u1EA5t c\u1EA3 thi\u1EBFt b\u1ECB")
                            }),
                            jsx("button", {
                              type: "button",
                              className: scopeMode === "scoped" ? "" : "secondary",
                              onClick: () => setScopeMode("scoped"),
                              children: t("Restricted scope", "Gi\u1EDBi h\u1EA1n thi\u1EBFt b\u1ECB")
                            })
                          ]
                        }),
                        scopeMode === "all" ? jsx("div", {
                          style: { background: "var(--neu-surface-alt)", border: "1px solid var(--neu-line)", borderRadius: "10px", padding: "12px", fontSize: "12.5px", color: "var(--neu-muted)", lineHeight: 1.5 },
                          children: t(
                            "This account can view devices, groups, AAA logs, and Syslog across all registered devices (within the granted features).",
                            "T\xE0i kho\u1EA3n n\xE0y th\u1EA5y to\xE0n b\u1ED9 thi\u1EBFt b\u1ECB, Device Group, AAA Logs v\xE0 Syslog trong ph\u1EA1m vi c\xE1c t\xEDnh n\u0103ng \u0111\xE3 c\u1EA5p."
                          )
                        }) : jsxs("div", {
                          style: { display: "grid", gap: "8px" },
                          children: [
                            jsxs("div", {
                              className: "tnac-rbac-tabs",
                              children: [
                                jsx("button", {
                                  type: "button",
                                  className: scopeTab === "groups" ? "" : "secondary",
                                  onClick: () => setScopeTab("groups"),
                                  children: t(`Groups (${groupIds.length})`, `Group (${groupIds.length})`)
                                }),
                                jsx("button", {
                                  type: "button",
                                  className: scopeTab === "devices" ? "" : "secondary",
                                  onClick: () => setScopeTab("devices"),
                                  children: t(`Devices (${deviceAddrs.length})`, `Thi\u1EBFt b\u1ECB (${deviceAddrs.length})`)
                                })
                              ]
                            }),
                            scopeTab === "groups" ? jsxs("div", {
                              style: { display: "grid", gap: "6px" },
                              children: [
                                jsx("input", {
                                  value: groupQuery,
                                  onChange: (e) => setGroupQuery(e.target.value),
                                  placeholder: t("Filter device groups...", "T\xECm Device Group..."),
                                  style: { margin: 0, padding: "6px 9px", fontSize: "12px" }
                                }),
                                jsx("div", {
                                  className: "tnac-rbac-list",
                                  children: filteredGroups.length ? filteredGroups.map((g2) => jsxs("label", {
                                    children: [
                                      jsx("input", {
                                        type: "checkbox",
                                        checked: groupIds.includes(g2.id),
                                        onChange: () => toggleId(groupIds, setGroupIds, g2.id)
                                      }),
                                      g2.name
                                    ]
                                  }, g2.id)) : jsx("span", { className: "hint", style: { fontSize: "12px" }, children: t("No device groups", "Ch\u01B0a c\xF3 device group") })
                                })
                              ]
                            }) : jsxs("div", {
                              style: { display: "grid", gap: "6px" },
                              children: [
                                jsx("input", {
                                  value: deviceQuery,
                                  onChange: (e) => setDeviceQuery(e.target.value),
                                  placeholder: t("Filter name or IP...", "T\xECm t\xEAn ho\u1EB7c IP..."),
                                  style: { margin: 0, padding: "6px 9px", fontSize: "12px" }
                                }),
                                jsx("div", {
                                  className: "tnac-rbac-list",
                                  children: filteredDevices.length ? filteredDevices.map((d) => jsxs("label", {
                                    children: [
                                      jsx("input", {
                                        type: "checkbox",
                                        checked: deviceAddrs.includes(d.address),
                                        onChange: () => toggleId(deviceAddrs, setDeviceAddrs, d.address)
                                      }),
                                      `${d.name} (${d.address})`
                                    ]
                                  }, d.address)) : jsx("span", { className: "hint", style: { fontSize: "12px" }, children: t("No devices found", "Kh\xF4ng c\xF3 thi\u1EBFt b\u1ECB") })
                                })
                              ]
                            })
                          ]
                        })
                      ]
                    })
                  ]
                })
              ]
            }),
            // Footer
            jsxs("div", {
              className: "tnac-rbac-footer",
              children: [
                jsx("span", {
                  className: "tnac-rbac-summary",
                  children: `${activePreset.label} \xB7 ${scopeSummary}`
                }),
                jsxs("div", {
                  className: "tnac-confirm-actions",
                  children: [
                    jsx("button", { type: "button", className: "secondary", disabled: busy, onClick: () => setModalMode(null), children: t("Cancel", "H\u1EE7y") }),
                    jsx("button", {
                      type: "submit",
                      disabled: busy || isCreate && (!username.trim() || !password),
                      children: busy ? t("Saving...", "\u0110ang l\u01B0u...") : isCreate ? t("Create account", "T\u1EA1o t\xE0i kho\u1EA3n") : t("Save permissions", "L\u01B0u ph\xE2n quy\u1EC1n")
                    })
                  ]
                })
              ]
            })
          ]
        })
      });
    }
    return jsxs("section", { className: "card", children: [
      jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }, children: [
        jsx("h2", { style: { margin: 0 }, children: t("Administrators", "Qu\u1EA3n tr\u1ECB vi\xEAn & Ph\xE2n quy\u1EC1n Web") }),
        data && jsx("button", {
          type: "button",
          disabled: busy,
          onClick: openCreate,
          children: t("+ Add administrator", "+ Th\xEAm t\xE0i kho\u1EA3n Web")
        })
      ] }),
      jsx("p", { className: "hint", style: { marginTop: "8px" }, children: t(
        "Manage Web Console accounts, feature permissions, and device scopes (independent from TACACS+ switch users). Changes take effect immediately.",
        "Qu\u1EA3n l\xFD t\xE0i kho\u1EA3n \u0111\u0103ng nh\u1EADp Web Console, ph\xE2n quy\u1EC1n t\xEDnh n\u0103ng v\xE0 ph\u1EA1m vi thi\u1EBFt b\u1ECB \u0111\u01B0\u1EE3c ph\xE9p xem/thao t\xE1c (t\xE1ch bi\u1EC7t v\u1EDBi User SSH switch). M\u1ECDi thay \u0111\u1ED5i c\xF3 hi\u1EC7u l\u1EF1c ngay."
      ) }),
      toast && jsx("p", {
        className: toast.error ? "tnac-toast error" : "tnac-toast",
        role: "status",
        onClick: () => setToast(null),
        children: toast.text
      }),
      data && jsxs("div", { style: { overflowX: "auto", marginTop: "12px" }, children: [
        jsxs("table", {
          style: { width: "100%", borderCollapse: "collapse" },
          children: [
            jsx("thead", {
              children: jsxs("tr", {
                children: [
                  jsx("th", { style: { textAlign: "left" }, children: t("Administrator", "T\xE0i kho\u1EA3n") }),
                  jsx("th", { style: { textAlign: "left" }, children: t("Role / Features", "Vai tr\xF2 / T\xEDnh n\u0103ng") }),
                  jsx("th", { style: { textAlign: "left" }, children: t("Device Scope", "Ph\u1EA1m vi thi\u1EBFt b\u1ECB") }),
                  jsx("th", { style: { textAlign: "left" }, children: t("Status", "Tr\u1EA1ng th\xE1i") }),
                  jsx("th", { style: { textAlign: "right" }, children: t("Actions", "Thao t\xE1c") })
                ]
              })
            }),
            jsx("tbody", {
              children: data.items.map((member) => jsxs("tr", {
                children: [
                  jsxs("td", {
                    style: { fontWeight: 600 },
                    children: [
                      member.username,
                      member.installation && jsx("span", {
                        style: { marginLeft: "8px", padding: "2px 7px", borderRadius: "6px", fontSize: "11px", fontWeight: 500, background: "var(--neu-surface-alt)", color: "var(--neu-muted)" },
                        children: t("Installation", "Kh\u1EDFi t\u1EA1o")
                      }),
                      member.device_user && jsx("span", {
                        style: { marginLeft: "6px", padding: "2px 7px", borderRadius: "6px", fontSize: "11px", fontWeight: 500, background: "var(--neu-info-bg)", color: "var(--neu-info)", border: "1px solid var(--neu-info-bdr)" },
                        children: t("SSH + Web", "SSH + Web")
                      }),
                      member.id === data.actor && jsx("span", {
                        style: { marginLeft: "6px", padding: "2px 7px", borderRadius: "6px", fontSize: "11px", fontWeight: 600, background: "var(--neu-info-bg)", color: "var(--neu-info)" },
                        children: t("Current", "Hi\u1EC7n t\u1EA1i")
                      })
                    ]
                  }),
                  jsx("td", { children: roleBadge(member) }),
                  jsx("td", { children: scopeBadge(member) }),
                  jsx("td", { children: statusBadge(member) }),
                  jsx("td", {
                    style: { textAlign: "right" },
                    children: jsxs("div", {
                      style: { display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" },
                      children: [
                        !member.installation && member.id !== data.actor && jsx("button", {
                          type: "button",
                          className: "secondary",
                          disabled: busy,
                          onClick: () => openEdit(member),
                          children: t("Edit access", "Ph\xE2n quy\u1EC1n")
                        }),
                        member.device_user && !member.installation && member.id !== data.actor && jsx("button", {
                          type: "button",
                          className: "secondary",
                          style: { color: "#fecdd3", borderColor: "rgba(251, 113, 133, 0.40)", background: "rgba(244, 63, 94, 0.22)" },
                          disabled: busy,
                          onClick: () => save(
                            { subject: member.id, enabled: false },
                            t("Web access revoked (SSH account kept).", "\u0110\xE3 thu h\u1ED3i quy\u1EC1n Web (v\u1EABn gi\u1EEF t\xE0i kho\u1EA3n SSH).")
                          ),
                          children: t("Revoke Web", "Thu h\u1ED3i Web")
                        }),
                        !member.device_user && (member.enabled ? actionBtn(member, "disable", t("Disable", "T\u1EAFt"), true) : !member.installation && actionBtn(member, "enable", t("Enable", "B\u1EADt"), false)),
                        !member.device_user && member.locked && !member.installation && actionBtn(member, "unlock", t("Unlock", "M\u1EDF kh\xF3a"), false)
                      ]
                    })
                  })
                ]
              }, member.id))
            })
          ]
        })
      ] }),
      renderAccessModal(),
      confirmAction && jsx("div", {
        className: "tnac-confirm-backdrop",
        onClick: (e) => {
          if (e.target === e.currentTarget && !busy) setConfirmAction(null);
        },
        children: jsxs("div", {
          className: "tnac-confirm-modal",
          role: "dialog",
          "aria-modal": "true",
          children: [
            jsx("h3", {
              children: confirmAction.operation === "disable" ? t("Disable administrator?", "T\u1EAFt t\xE0i kho\u1EA3n qu\u1EA3n tr\u1ECB?") : confirmAction.operation === "enable" ? t("Enable administrator?", "B\u1EADt l\u1EA1i t\xE0i kho\u1EA3n qu\u1EA3n tr\u1ECB?") : t("Unlock administrator?", "M\u1EDF kh\xF3a t\xE0i kho\u1EA3n qu\u1EA3n tr\u1ECB?")
            }),
            jsx("p", {
              children: confirmAction.operation === "disable" ? t(`Revoke Web sign-in for "${confirmAction.member.username}"? Active sessions will end immediately.`, `Thu h\u1ED3i quy\u1EC1n \u0111\u0103ng nh\u1EADp Web c\u1EE7a "${confirmAction.member.username}"? Phi\xEAn \u0111ang m\u1EDF s\u1EBD b\u1ECB ng\u1EAFt ngay l\u1EADp t\u1EE9c.`) : confirmAction.operation === "enable" ? t(`Allow "${confirmAction.member.username}" to sign in to Web Admin again?`, `Cho ph\xE9p "${confirmAction.member.username}" \u0111\u0103ng nh\u1EADp l\u1EA1i v\xE0o Web Admin?`) : t(`Clear lockout for "${confirmAction.member.username}"?`, `X\xF3a tr\u1EA1ng th\xE1i kh\xF3a cho "${confirmAction.member.username}"?`)
            }),
            jsxs("div", {
              className: "tnac-confirm-actions",
              children: [
                jsx("button", { type: "button", className: "secondary", disabled: busy, onClick: () => setConfirmAction(null), children: t("Cancel", "H\u1EE7y") }),
                jsx("button", {
                  type: "button",
                  className: confirmAction.danger ? "tnac-btn-danger" : "",
                  disabled: busy,
                  onClick: async () => {
                    const target = confirmAction;
                    setConfirmAction(null);
                    await save(
                      { subject: target.member.id, operation: target.operation },
                      t("Administrator status updated.", "\u0110\xE3 c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i qu\u1EA3n tr\u1ECB vi\xEAn.")
                    );
                  },
                  children: confirmAction.label
                })
              ]
            })
          ]
        })
      })
    ] });
  };
  globalThis.TnacUserWebAccessCell = function UserWebAccessCell({ hooks, jsx, jsxs, user: rawUser, self, vietnamese, onSaved }) {
    const user = rawUser;
    const t = (en, vi) => vietnamese ? vi : en;
    const [open, setOpen] = hooks.useState(false);
    const [busy, setBusy] = hooks.useState(false);
    const [err, setErr] = hooks.useState("");
    const [enabled, setEnabled] = hooks.useState(false);
    const [rolePreset, setRolePreset] = hooks.useState("soc_viewer");
    const [features, setFeatures] = hooks.useState([]);
    const [scopeMode, setScopeMode] = hooks.useState("all");
    const [scopeTab, setScopeTab] = hooks.useState("groups");
    const [groupIds, setGroupIds] = hooks.useState([]);
    const [deviceAddrs, setDeviceAddrs] = hooks.useState([]);
    const [availGroups, setAvailGroups] = hooks.useState([]);
    const [availDevices, setAvailDevices] = hooks.useState([]);
    const [groupQuery, setGroupQuery] = hooks.useState("");
    const [deviceQuery, setDeviceQuery] = hooks.useState("");
    const PRESETS = {
      super_admin: {
        label: t("Admin", "Admin (To\xE0n quy\u1EC1n)"),
        desc: t("Full Web UI access across all features & devices.", "To\xE0n quy\u1EC1n tr\xEAn Web UI: m\u1ECDi t\xEDnh n\u0103ng v\xE0 thi\u1EBFt b\u1ECB."),
        features: [
          "overview.view",
          "network.view",
          "network.manage",
          "identity.view",
          "identity.manage",
          "device_access.view",
          "device_access.manage",
          "logs.aaa.view",
          "logs.syslog.view",
          "logs.audit.view",
          "system.manage"
        ]
      },
      soc_viewer: {
        label: t("Read-Only", "Read-Only (Ch\u1EC9 xem)"),
        desc: t("View Dashboard, Devices, Users, and Logs without editing.", "Ch\u1EC9 xem Dashboard, Devices, Users, Logs & Syslog \u2014 kh\xF4ng s\u1EEDa/x\xF3a."),
        features: [
          "overview.view",
          "network.view",
          "identity.view",
          "device_access.view",
          "logs.aaa.view",
          "logs.syslog.view",
          "logs.audit.view"
        ]
      },
      custom: {
        label: t("Custom", "T\xF9y ch\u1EC9nh"),
        desc: t("Choose exact features and device scope.", "T\u1EF1 ch\u1ECDn chi ti\u1EBFt t\u1EEBng t\xEDnh n\u0103ng v\xE0 ph\u1EA1m vi thi\u1EBFt b\u1ECB."),
        features: ["overview.view"]
      }
    };
    const myAccess = globalThis.__tnacWebAccess;
    const canManageWeb = !myAccess || (myAccess.features || []).includes("system.manage");
    const isStandaloneAdmin = !user.editable && !user.web_access && (user.console_permissions || []).length > 0;
    const acc = user.web_access || null;
    hooks.useEffect(() => {
      if (!open) return;
      const onKey = (e) => {
        if (e.key === "Escape" && !busy) setOpen(false);
      };
      globalThis.addEventListener("keydown", onKey);
      return () => globalThis.removeEventListener("keydown", onKey);
    }, [open, busy]);
    function applyPreset(key) {
      setRolePreset(key);
      setFeatures([...(PRESETS[key] || PRESETS.custom).features]);
      if (key === "super_admin") {
        setScopeMode("all");
        setGroupIds([]);
        setDeviceAddrs([]);
      }
    }
    async function openModal() {
      setErr("");
      setEnabled(!!acc);
      if (acc) {
        const p = acc.role_preset === "super_admin" || acc.role_preset === "soc_viewer" || acc.role_preset === "custom" ? acc.role_preset : "custom";
        setRolePreset(p);
        setFeatures([...acc.features || PRESETS[p].features]);
        setScopeMode(acc.scope_mode === "scoped" ? "scoped" : "all");
        setGroupIds([...acc.device_group_ids || []]);
        setDeviceAddrs([...acc.device_addresses || []]);
      } else {
        applyPreset("soc_viewer");
        setScopeMode("all");
        setGroupIds([]);
        setDeviceAddrs([]);
      }
      setScopeTab("groups");
      setGroupQuery("");
      setDeviceQuery("");
      setOpen(true);
      try {
        const res = await fetch("/api/web-admins", { cache: "no-store" });
        if (res.ok) {
          const d = await res.json();
          setAvailGroups(d.available_groups || []);
          setAvailDevices(d.available_devices || []);
        }
      } catch {
      }
    }
    function levelOf(prefix) {
      if (features.includes(`${prefix}.manage`)) return "manage";
      if (features.includes(`${prefix}.view`)) return "view";
      return "none";
    }
    function setModuleLevel(prefix, level) {
      setRolePreset("custom");
      setFeatures((prev) => {
        const next = prev.filter((f) => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== "system.manage");
        if (level === "view") next.push(`${prefix}.view`);
        if (level === "manage") next.push(`${prefix}.view`, `${prefix}.manage`);
        return next;
      });
    }
    function toggleFeature(feat) {
      setRolePreset("custom");
      setFeatures((prev) => {
        const cleaned = prev.filter((f) => f !== "system.manage");
        return cleaned.includes(feat) ? cleaned.filter((f) => f !== feat) : [...cleaned, feat];
      });
    }
    function toggleId(list, setter, id) {
      setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    }
    async function submit(e) {
      e.preventDefault();
      setErr("");
      const body = { subject: user.id, enabled };
      if (enabled) {
        if (rolePreset === "super_admin") {
          body.access = { role_preset: "super_admin", scope_mode: "all" };
        } else {
          const clean = features.filter((f) => f !== "system.manage");
          if (!clean.length) {
            setErr(t("Select at least one feature.", "Ch\u1ECDn \xEDt nh\u1EA5t m\u1ED9t t\xEDnh n\u0103ng."));
            return;
          }
          body.access = {
            role_preset: rolePreset,
            features: clean,
            scope_mode: scopeMode,
            device_group_ids: scopeMode === "scoped" ? groupIds : [],
            device_addresses: scopeMode === "scoped" ? deviceAddrs : []
          };
        }
      }
      setBusy(true);
      try {
        const sess = await fetch("/api/session", { cache: "no-store" });
        if (!sess.ok) throw Error();
        const { csrf_token } = await sess.json();
        const res = await fetch("/api/web-admins", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf_token },
          body: JSON.stringify(body)
        });
        if (!res.ok) throw Error();
        setOpen(false);
        if (onSaved) onSaved();
      } catch {
        setErr(t("Unable to save Web access.", "Kh\xF4ng l\u01B0u \u0111\u01B0\u1EE3c quy\u1EC1n Web."));
      } finally {
        setBusy(false);
      }
    }
    function renderBadge() {
      if (isStandaloneAdmin) {
        return jsx("span", {
          style: { display: "inline-block", padding: "2px 9px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: "var(--neu-success-bg)", color: "var(--neu-success)", border: "1px solid var(--neu-success-bdr)" },
          children: t("Admin", "Admin")
        });
      }
      if (!acc) {
        return jsx("span", { style: { fontSize: "12px", color: "var(--neu-muted)" }, children: t("None (SSH only)", "Kh\xF4ng (Ch\u1EC9 SSH)") });
      }
      const isSup = acc.role_preset === "super_admin";
      const isRo = acc.role_preset === "soc_viewer";
      const label = isSup ? t("Admin", "Admin") : isRo ? t("Read-Only", "Read-Only") : t("Custom", "T\xF9y ch\u1EC9nh");
      const bg = isSup ? "var(--neu-success-bg)" : isRo ? "var(--neu-info-bg)" : "var(--neu-surface-alt)";
      const col = isSup ? "var(--neu-success)" : isRo ? "var(--neu-info)" : "var(--neu-ink)";
      const bdr = isSup ? "var(--neu-success-bdr)" : isRo ? "var(--neu-info-bdr)" : "var(--neu-line)";
      return jsx("span", {
        style: { display: "inline-block", padding: "2px 9px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: bg, color: col, border: `1px solid ${bdr}` },
        children: label
      });
    }
    const filteredGroups = availGroups.filter((g2) => !groupQuery.trim() || g2.name.toLowerCase().includes(groupQuery.trim().toLowerCase()));
    const filteredDevices = availDevices.filter((d) => {
      const q = deviceQuery.trim().toLowerCase();
      return !q || d.name.toLowerCase().includes(q) || d.address.includes(q);
    });
    return jsxs("td", {
      children: [
        jsxs("div", {
          style: { display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" },
          children: [
            renderBadge(),
            !isStandaloneAdmin && !self && canManageWeb && jsx("button", {
              type: "button",
              className: "secondary",
              style: { padding: "3px 9px", fontSize: "12px", minHeight: "28px" },
              onClick: openModal,
              children: acc ? t("Edit", "S\u1EEDa") : t("Grant", "C\u1EA5p quy\u1EC1n")
            })
          ]
        }),
        open && jsx("div", {
          className: "tnac-confirm-backdrop",
          onClick: (e) => {
            if (e.target === e.currentTarget && !busy) setOpen(false);
          },
          children: jsxs("form", {
            className: "tnac-rbac-modal",
            role: "dialog",
            "aria-modal": "true",
            onSubmit: submit,
            children: [
              jsxs("div", {
                className: "tnac-rbac-header",
                children: [
                  jsx("h3", { children: t(`Web Console Access \u2014 ${user.username}`, `Quy\u1EC1n Web Console \u2014 ${user.username}`) }),
                  jsx("button", { type: "button", className: "tnac-rbac-close", disabled: busy, onClick: () => setOpen(false), children: "\xD7" })
                ]
              }),
              jsxs("div", {
                className: "tnac-rbac-body",
                children: [
                  jsxs("div", {
                    className: "tnac-rbac-presets",
                    children: [
                      jsxs("label", {
                        className: enabled ? "tnac-rbac-pill active" : "tnac-rbac-pill",
                        children: [
                          jsx("input", { type: "checkbox", checked: enabled, onChange: (e) => setEnabled(Boolean(e.target.checked)) }),
                          t("Allow Web Console sign-in", "Cho ph\xE9p \u0111\u0103ng nh\u1EADp Web Console")
                        ]
                      }),
                      enabled && ["super_admin", "soc_viewer", "custom"].map((key) => jsx("button", {
                        type: "button",
                        className: rolePreset === key ? "" : "secondary",
                        onClick: () => applyPreset(key),
                        children: PRESETS[key].label
                      }, key))
                    ]
                  }),
                  !enabled ? jsx("div", {
                    className: "tnac-rbac-panel",
                    style: { fontSize: "13px", color: "#475569" },
                    children: t(
                      "Web Console access is disabled. This account can only sign in to network devices via TACACS+.",
                      "Quy\u1EC1n Web Console \u0111ang t\u1EAFt. T\xE0i kho\u1EA3n n\xE0y ch\u1EC9 d\xF9ng \u0111\u1EC3 SSH v\xE0o thi\u1EBFt b\u1ECB m\u1EA1ng qua TACACS+."
                    )
                  }) : rolePreset === "super_admin" ? jsx("div", {
                    className: "tnac-rbac-panel",
                    style: { background: "var(--neu-success-bg)", borderColor: "var(--neu-success-bdr)", color: "var(--neu-success)", fontSize: "13px" },
                    children: t(
                      "Full Web UI Admin access across all modules, devices, logs, and settings.",
                      "To\xE0n quy\u1EC1n qu\u1EA3n tr\u1ECB tr\xEAn Web UI (t\u1EA5t c\u1EA3 t\xEDnh n\u0103ng, thi\u1EBFt b\u1ECB, nh\u1EADt k\xFD v\xE0 c\u1EA5u h\xECnh)."
                    )
                  }) : jsxs("div", {
                    className: "tnac-rbac-grid",
                    children: [
                      jsxs("div", {
                        className: "tnac-rbac-panel",
                        children: [
                          jsxs("div", {
                            className: "tnac-rbac-panel-title",
                            style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                            children: [
                              t("Feature Permissions", "Quy\u1EC1n t\xEDnh n\u0103ng"),
                              jsx(globalThis.TnacInfoTip, {
                                hooks,
                                jsx,
                                jsxs,
                                text: t("Controls which console screens this account can view or modify.", "Quy \u0111\u1ECBnh c\xE1c m\xE0n h\xECnh Web Console t\xE0i kho\u1EA3n n\xE0y \u0111\u01B0\u1EE3c xem ho\u1EB7c s\u1EEDa.")
                              })
                            ]
                          }),
                          jsxs("div", {
                            className: "tnac-rbac-row",
                            children: [
                              jsx("span", { style: { fontWeight: 600 }, children: t("Overview (Dashboard)", "T\u1ED5ng quan (Dashboard)") }),
                              jsxs("label", {
                                className: features.includes("overview.view") ? "tnac-rbac-pill active" : "tnac-rbac-pill",
                                children: [
                                  jsx("input", { type: "checkbox", checked: features.includes("overview.view"), onChange: () => toggleFeature("overview.view") }),
                                  t("View", "Xem")
                                ]
                              })
                            ]
                          }),
                          ...[
                            ["network", t("Network Resources", "T\xE0i nguy\xEAn m\u1EA1ng")],
                            ["identity", t("Users & Identity", "Ng\u01B0\u1EDDi d\xF9ng & Nh\xF3m")],
                            ["device_access", t("Device Access", "Quy\u1EC1n thi\u1EBFt b\u1ECB")]
                          ].map(([prefix, label]) => jsxs("div", {
                            className: "tnac-rbac-row",
                            children: [
                              jsx("span", { style: { fontWeight: 600 }, children: label }),
                              jsx("select", {
                                "aria-label": label,
                                value: levelOf(prefix),
                                onChange: (e) => setModuleLevel(prefix, e.target.value),
                                children: [
                                  jsx("option", { value: "none", children: t("Hidden", "\u1EA8n") }, "none"),
                                  jsx("option", { value: "view", children: t("View only", "Ch\u1EC9 xem") }, "view"),
                                  jsx("option", { value: "manage", children: t("View & Manage", "Xem & Qu\u1EA3n l\xFD") }, "manage")
                                ]
                              })
                            ]
                          }, prefix)),
                          jsxs("div", {
                            className: "tnac-rbac-row",
                            style: { flexDirection: "column", alignItems: "stretch", gap: "6px" },
                            children: [
                              jsx("span", { style: { fontWeight: 600 }, children: t("Logs & Monitoring (View)", "Nh\u1EADt k\xFD & Gi\xE1m s\xE1t (Ch\u1EC9 xem)") }),
                              jsx("div", {
                                className: "tnac-rbac-checks",
                                children: [
                                  ["logs.aaa.view", t("AAA Logs", "AAA Logs")],
                                  ["logs.syslog.view", t("Device Syslog", "Device Syslog")],
                                  ["logs.audit.view", t("Audit Log", "Audit Log")]
                                ].map(([feat, label]) => jsxs("label", {
                                  className: features.includes(feat) ? "tnac-rbac-pill active" : "tnac-rbac-pill",
                                  children: [
                                    jsx("input", { type: "checkbox", checked: features.includes(feat), onChange: () => toggleFeature(feat) }),
                                    label
                                  ]
                                }, feat))
                              })
                            ]
                          })
                        ]
                      }),
                      jsxs("div", {
                        className: "tnac-rbac-panel",
                        children: [
                          jsxs("div", {
                            className: "tnac-rbac-panel-title",
                            style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                            children: [
                              t("Device Scope", "Ph\u1EA1m vi thi\u1EBFt b\u1ECB"),
                              jsx(globalThis.TnacInfoTip, {
                                hooks,
                                jsx,
                                jsxs,
                                text: t("Restricts visible switches across Overview, Devices, Config Backups, Logs, and Syslog.", "Gi\u1EDBi h\u1EA1n switch \u0111\u01B0\u1EE3c th\u1EA5y \u1EDF T\u1ED5ng quan, Thi\u1EBFt b\u1ECB, Sao l\u01B0u, Logs v\xE0 Syslog.")
                              })
                            ]
                          }),
                          jsxs("div", {
                            className: "tnac-rbac-tabs",
                            children: [
                              jsx("button", { type: "button", className: scopeMode === "all" ? "" : "secondary", onClick: () => setScopeMode("all"), children: t("All devices", "T\u1EA5t c\u1EA3 thi\u1EBFt b\u1ECB") }),
                              jsx("button", { type: "button", className: scopeMode === "scoped" ? "" : "secondary", onClick: () => setScopeMode("scoped"), children: t("Restricted scope", "Gi\u1EDBi h\u1EA1n thi\u1EBFt b\u1ECB") })
                            ]
                          }),
                          scopeMode === "all" ? jsx("div", {
                            style: { background: "var(--neu-surface-alt)", border: "1px solid var(--neu-line)", borderRadius: "10px", padding: "12px", fontSize: "12.5px", color: "var(--neu-muted)" },
                            children: t("Applies across all registered devices & logs.", "\xC1p d\u1EE5ng tr\xEAn to\xE0n b\u1ED9 thi\u1EBFt b\u1ECB v\xE0 nh\u1EADt k\xFD.")
                          }) : jsxs("div", {
                            style: { display: "grid", gap: "8px" },
                            children: [
                              jsxs("div", {
                                className: "tnac-rbac-tabs",
                                children: [
                                  jsx("button", { type: "button", className: scopeTab === "groups" ? "" : "secondary", onClick: () => setScopeTab("groups"), children: t(`Groups (${groupIds.length})`, `Group (${groupIds.length})`) }),
                                  jsx("button", { type: "button", className: scopeTab === "devices" ? "" : "secondary", onClick: () => setScopeTab("devices"), children: t(`Devices (${deviceAddrs.length})`, `Thi\u1EBFt b\u1ECB (${deviceAddrs.length})`) })
                                ]
                              }),
                              scopeTab === "groups" ? jsxs("div", {
                                style: { display: "grid", gap: "6px" },
                                children: [
                                  jsx("input", { value: groupQuery, onChange: (e) => setGroupQuery(e.target.value), placeholder: t("Filter groups...", "T\xECm group..."), style: { margin: 0, padding: "6px 9px", fontSize: "12px" } }),
                                  jsx("div", {
                                    className: "tnac-rbac-list",
                                    children: filteredGroups.length ? filteredGroups.map((g2) => jsxs("label", { children: [jsx("input", { type: "checkbox", checked: groupIds.includes(g2.id), onChange: () => toggleId(groupIds, setGroupIds, g2.id) }), g2.name] }, g2.id)) : jsx("span", { className: "hint", style: { fontSize: "12px" }, children: t("No device groups", "Ch\u01B0a c\xF3 group") })
                                  })
                                ]
                              }) : jsxs("div", {
                                style: { display: "grid", gap: "6px" },
                                children: [
                                  jsx("input", { value: deviceQuery, onChange: (e) => setDeviceQuery(e.target.value), placeholder: t("Filter name or IP...", "T\xECm t\xEAn ho\u1EB7c IP..."), style: { margin: 0, padding: "6px 9px", fontSize: "12px" } }),
                                  jsx("div", {
                                    className: "tnac-rbac-list",
                                    children: filteredDevices.length ? filteredDevices.map((d) => jsxs("label", { children: [jsx("input", { type: "checkbox", checked: deviceAddrs.includes(d.address), onChange: () => toggleId(deviceAddrs, setDeviceAddrs, d.address) }), `${d.name} (${d.address})`] }, d.address)) : jsx("span", { className: "hint", style: { fontSize: "12px" }, children: t("No devices found", "Kh\xF4ng c\xF3 thi\u1EBFt b\u1ECB") })
                                  })
                                ]
                              })
                            ]
                          })
                        ]
                      })
                    ]
                  }),
                  err && jsx("p", { style: { color: "#b91c1c", margin: 0, fontSize: "12.5px" }, children: err })
                ]
              }),
              jsxs("div", {
                className: "tnac-rbac-footer",
                children: [
                  jsx("span", { className: "tnac-rbac-summary", children: enabled ? (PRESETS[rolePreset] || PRESETS.custom).label : t("SSH only (No Web access)", "Ch\u1EC9 SSH (T\u1EAFt Web)") }),
                  jsxs("div", {
                    className: "tnac-confirm-actions",
                    children: [
                      jsx("button", { type: "button", className: "secondary", disabled: busy, onClick: () => setOpen(false), children: t("Cancel", "H\u1EE7y") }),
                      jsx("button", { type: "submit", disabled: busy, children: busy ? t("Saving...", "\u0110ang l\u01B0u...") : t("Save", "L\u01B0u") })
                    ]
                  })
                ]
              })
            ]
          })
        })
      ]
    });
  };

  // src/addons/theme-runtime.ts
  (function initTnacNeumorphismTheme() {
    if (typeof document === "undefined") return;
    const KEY = "tnac-theme";
    function apply(theme) {
      const mode = theme === "dark" ? "dark" : "light";
      document.documentElement.dataset.theme = mode;
      try {
        localStorage.setItem(KEY, mode);
      } catch {
      }
      const btn = document.getElementById("tnac-theme-toggle-btn");
      if (btn) {
        btn.textContent = mode === "dark" ? "\u2600 Light" : "\u263E Dark";
        btn.setAttribute("aria-pressed", mode === "dark" ? "true" : "false");
      }
    }
    let saved = "light";
    try {
      saved = localStorage.getItem(KEY) || "light";
    } catch {
    }
    apply(saved);
    function mountToggle() {
      if (document.getElementById("tnac-theme-toggle-btn")) return;
      const header = document.querySelector("header.app-header, header");
      if (!header) return;
      const target = header.querySelector(".account-menu")?.parentElement || header;
      const btn = document.createElement("button");
      btn.id = "tnac-theme-toggle-btn";
      btn.type = "button";
      btn.className = "tnac-theme-toggle";
      btn.title = "Toggle Light / Dark Neumorphism theme";
      btn.addEventListener("click", () => {
        const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        apply(next);
      });
      const anchor = target.querySelector(".account-menu");
      if (anchor) target.insertBefore(btn, anchor);
      else target.appendChild(btn);
      apply(document.documentElement.dataset.theme || saved);
    }
    let cleanupNeural = null;
    function mountLoginTopology() {
      const page = document.querySelector("main.login-page");
      if (!page) {
        if (cleanupNeural) {
          cleanupNeural();
          cleanupNeural = null;
        }
        document.querySelectorAll("canvas.tnac-login-canvas").forEach((c) => c.remove());
        return;
      }
      if (document.querySelector("canvas.tnac-login-canvas")) return;
      const canvas = document.createElement("canvas");
      canvas.className = "tnac-login-canvas";
      canvas.setAttribute("aria-hidden", "true");
      document.body.insertBefore(canvas, document.body.firstChild);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const drawCtx = ctx;
      const reducedMotion = globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const COLORS = ["79, 107, 237", "56, 200, 245"];
      let w = 0, h = 0, dpr = 1, rafId = 0, stopped = false;
      let nodes = [], pulses = [];
      const mouse = { x: -9999, y: -9999, active: false };
      const LINK_DIST = 148;
      const MOUSE_DIST = 185;
      function buildNodes() {
        const count = Math.max(42, Math.min(68, Math.round(w * h / 25e3)));
        nodes = Array.from({ length: count }, (_, idx) => ({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.28,
          r: 1.8 + Math.random() * 1.5,
          rgb: COLORS[idx % 2],
          phase: Math.random() * Math.PI * 2,
          speed: 8e-3 + Math.random() * 0.012
        }));
        pulses = [];
      }
      function resize() {
        dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
        w = globalThis.innerWidth || 1280;
        h = globalThis.innerHeight || 800;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!nodes.length) buildNodes();
        if (reducedMotion) drawFrame(0, false);
      }
      function drawFrame(now, step) {
        drawCtx.clearRect(0, 0, w, h);
        const isDark = document.documentElement.dataset.theme === "dark";
        const linkAlphaScale = isDark ? 0.22 : 0.17;
        const nodeAlphaScale = isDark ? 0.55 : 0.42;
        if (step) {
          for (const n of nodes) {
            if (mouse.active) {
              const dx = mouse.x - n.x;
              const dy = mouse.y - n.y;
              const d2 = dx * dx + dy * dy;
              if (d2 > 16 && d2 < MOUSE_DIST * MOUSE_DIST) {
                const pull = (1 - Math.sqrt(d2) / MOUSE_DIST) * 0.012;
                n.vx += dx / Math.sqrt(d2) * pull;
                n.vy += dy / Math.sqrt(d2) * pull;
              }
            }
            n.vx *= 0.992;
            n.vy *= 0.992;
            const spd = Math.hypot(n.vx, n.vy);
            if (spd < 0.08) {
              n.vx += (Math.random() - 0.5) * 0.03;
              n.vy += (Math.random() - 0.5) * 0.03;
            } else if (spd > 0.55) {
              n.vx = n.vx / spd * 0.55;
              n.vy = n.vy / spd * 0.55;
            }
            n.x += n.vx;
            n.y += n.vy;
            if (n.x < -12) n.x = w + 12;
            else if (n.x > w + 12) n.x = -12;
            if (n.y < -12) n.y = h + 12;
            else if (n.y > h + 12) n.y = -12;
          }
        }
        const activeLinks = [];
        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            if (dist < LINK_DIST) {
              const alpha = (1 - dist / LINK_DIST) * linkAlphaScale;
              drawCtx.strokeStyle = `rgba(${a.rgb}, ${alpha.toFixed(3)})`;
              drawCtx.lineWidth = 1;
              drawCtx.beginPath();
              drawCtx.moveTo(a.x, a.y);
              drawCtx.lineTo(b.x, b.y);
              drawCtx.stroke();
              if (activeLinks.length < 48) activeLinks.push([a, b]);
            }
          }
        }
        if (step && activeLinks.length && pulses.length < 5 && Math.random() < 0.04) {
          const [a, b] = activeLinks[Math.floor(Math.random() * activeLinks.length)];
          pulses.push({ a, b, t: 0, speed: 8e-3 + Math.random() * 9e-3, rgb: a.rgb });
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i];
          if (step) p.t += p.speed;
          if (p.t >= 1) {
            pulses.splice(i, 1);
            continue;
          }
          const px = p.a.x + (p.b.x - p.a.x) * p.t;
          const py = p.a.y + (p.b.y - p.a.y) * p.t;
          const grad = drawCtx.createRadialGradient(px, py, 0, px, py, 8);
          grad.addColorStop(0, `rgba(${p.rgb}, 0.65)`);
          grad.addColorStop(1, `rgba(${p.rgb}, 0)`);
          drawCtx.fillStyle = grad;
          drawCtx.beginPath();
          drawCtx.arc(px, py, 8, 0, Math.PI * 2);
          drawCtx.fill();
          drawCtx.fillStyle = `rgba(${p.rgb}, 0.85)`;
          drawCtx.beginPath();
          drawCtx.arc(px, py, 2.1, 0, Math.PI * 2);
          drawCtx.fill();
        }
        for (const n of nodes) {
          const breath = 0.72 + 0.28 * Math.sin(now * n.speed + n.phase);
          const glowR = n.r * 3.4;
          const grad = drawCtx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowR);
          grad.addColorStop(0, `rgba(${n.rgb}, ${(nodeAlphaScale * 0.55 * breath).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${n.rgb}, 0)`);
          drawCtx.fillStyle = grad;
          drawCtx.beginPath();
          drawCtx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
          drawCtx.fill();
          drawCtx.fillStyle = `rgba(${n.rgb}, ${(nodeAlphaScale * breath).toFixed(3)})`;
          drawCtx.beginPath();
          drawCtx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          drawCtx.fill();
        }
      }
      function loop(now) {
        if (stopped || document.hidden) return;
        drawFrame(now * 0.1, true);
        rafId = globalThis.requestAnimationFrame(loop);
      }
      function onMove(e) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
      }
      function onLeave() {
        mouse.active = false;
      }
      function onVis() {
        if (stopped || reducedMotion) return;
        if (document.hidden) {
          if (rafId) {
            globalThis.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        } else if (!rafId) {
          rafId = globalThis.requestAnimationFrame(loop);
        }
      }
      resize();
      globalThis.addEventListener("resize", resize);
      globalThis.addEventListener("pointermove", onMove, { passive: true });
      globalThis.addEventListener("pointerleave", onLeave, { passive: true });
      document.addEventListener("visibilitychange", onVis);
      if (reducedMotion) {
        drawFrame(0, false);
      } else {
        rafId = globalThis.requestAnimationFrame(loop);
      }
      cleanupNeural = () => {
        stopped = true;
        if (rafId) globalThis.cancelAnimationFrame(rafId);
        globalThis.removeEventListener("resize", resize);
        globalThis.removeEventListener("pointermove", onMove);
        globalThis.removeEventListener("pointerleave", onLeave);
        document.removeEventListener("visibilitychange", onVis);
        canvas.remove();
      };
    }
    function mountLoginHero() {
      const art = document.querySelector("main.login-page .login-art");
      if (!art || art.querySelector(".tnac-hero-wrap")) return;
      const wrap = document.createElement("div");
      wrap.className = "tnac-hero-wrap";
      const heroMarkup = '<div class="tnac-hero-emblem"><svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true"><path d="M108 24 H64 L48 12 H14 M108 52 H70 L54 64 H24" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" /><circle cx="14" cy="12" r="3" fill="#4F6BED" fill-opacity="0.32" /><circle cx="24" cy="64" r="3" fill="#38C8F5" fill-opacity="0.36" /></svg><div class="tnac-hero-ring"><div class="tnac-hero-disc"><svg class="tnac-hero-shield" viewBox="0 0 64 64" fill="none" aria-hidden="true"><defs><linearGradient id="tnacShieldGrad" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B4FD8" /><stop offset="100%" stop-color="#0B8FD0" /></linearGradient></defs><path d="M32 6 L52 14 V30 C52 44.5 43.4 53.6 32 58 C20.6 53.6 12 44.5 12 30 V14 L32 6 Z" stroke="url(#tnacShieldGrad)" stroke-width="2.6" stroke-linejoin="round" fill="none" /><path d="M24 27 C24 22.6 27.6 19 32 19 C36.4 19 40 22.6 40 27" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" /><path d="M27.5 28 C27.5 25.5 29.5 23.5 32 23.5 C34.5 23.5 36.5 25.5 36.5 28" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" /><rect x="25" y="34" width="14" height="11" rx="2.5" stroke="url(#tnacShieldGrad)" stroke-width="2.1" fill="none" /><path d="M28.5 34 V31.5 C28.5 29.6 30.1 28 32 28 C33.9 28 35.5 29.6 35.5 31.5 V34" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" /><circle cx="32" cy="39.5" r="1.4" fill="#0B8FD0" /></svg></div></div><svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true"><path d="M2 24 H46 L62 12 H96 M2 52 H40 L56 64 H86" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" /><circle cx="96" cy="12" r="3" fill="#38C8F5" fill-opacity="0.36" /><circle cx="86" cy="64" r="3" fill="#4F6BED" fill-opacity="0.32" /></svg></div><h1 class="tnac-hero-wordmark">TNAC+</h1><div class="tnac-hero-divider" aria-hidden="true"></div><p class="tnac-hero-tagline">TACACS+ ADMINISTRATION</p><div class="tnac-hero-chips"><span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authentication</span><span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authorization</span><span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Accounting</span></div>';
      const parsedHero = new DOMParser().parseFromString(heroMarkup, "text/html");
      Array.from(parsedHero.body.childNodes).forEach((node) => {
        wrap.appendChild(document.importNode(node, true));
      });
      art.appendChild(wrap);
    }
    const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
    function enhanceEnterpriseTables() {
      const isOverview = Boolean(document.querySelector(".aaa-dashboard"));
      document.querySelectorAll(".workspace table").forEach((table) => {
        const thead = table.querySelector("thead");
        const tbody = table.querySelector("tbody");
        if (!thead || !tbody) return;
        const ths = Array.from(thead.querySelectorAll("th"));
        const rows = Array.from(tbody.querySelectorAll("tr")).filter((r) => !r.querySelector("td[colspan]"));
        const card = table.closest("section.card, .card");
        const scrollWrap = table.closest(".table-scroll, .device-syslog-table");
        if (card && !isOverview) card.classList.add("tnac-list-card");
        ths.forEach((th, idx) => {
          const label = (th.textContent || "").trim().toLowerCase();
          if (label === "actions" || label === "action" || label === "details" || th.dataset.tnacSortBound) return;
          th.dataset.tnacSortBound = "1";
          th.classList.add("tnac-sortable");
          const icon = document.createElement("span");
          icon.className = "tnac-sort-icon";
          icon.setAttribute("aria-hidden", "true");
          icon.textContent = "\u2195";
          th.appendChild(icon);
          th.addEventListener("click", () => {
            const nextDir = th.dataset.sortDir === "asc" ? "desc" : "asc";
            ths.forEach((h) => {
              delete h.dataset.sortDir;
              const ic = h.querySelector(".tnac-sort-icon");
              if (ic) ic.textContent = "\u2195";
            });
            th.dataset.sortDir = nextDir;
            icon.textContent = nextDir === "asc" ? "\u2191" : "\u2193";
            const curRows = Array.from(tbody.querySelectorAll("tr"));
            curRows.sort((ra, rb) => {
              const ta = (ra.children[idx]?.textContent || "").trim();
              const tb = (rb.children[idx]?.textContent || "").trim();
              const cmp = ta.localeCompare(tb, void 0, { numeric: true, sensitivity: "base" });
              return nextDir === "asc" ? cmp : -cmp;
            });
            curRows.forEach((r) => tbody.appendChild(r));
          });
        });
        rows.forEach((row) => {
          Array.from(row.children).forEach((cell) => {
            const td = cell;
            if (td.dataset.tnacIpBound) return;
            const codeEl = td.querySelector("code");
            const raw = (codeEl ? codeEl.textContent : td.textContent || "").trim();
            if (!IPV4_RE.test(raw)) return;
            td.dataset.tnacIpBound = "1";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tnac-ip-copy";
            btn.title = "Copy IP";
            btn.setAttribute("aria-label", "Copy " + raw);
            btn.textContent = "\u29C9";
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (navigator.clipboard) navigator.clipboard.writeText(raw).catch(() => {
              });
              btn.textContent = "\u2713";
              btn.classList.add("copied");
              setTimeout(() => {
                btn.textContent = "\u29C9";
                btn.classList.remove("copied");
              }, 1400);
            });
            td.appendChild(btn);
          });
        });
        const applyRowFilters = () => {
          if (!card) return;
          const activeKpi = card.dataset.tnacKpiFilter || "all";
          const q = (card.dataset.tnacQuickSearch || "").trim().toLowerCase();
          let shown = 0;
          Array.from(tbody.querySelectorAll("tr")).forEach((tr) => {
            if (tr.querySelector("td[colspan]")) return;
            const txt = (tr.textContent || "").toLowerCase();
            let ok = true;
            if (activeKpi === "enabled") ok = /\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt) && !/\bdisabled\b|\blocked\b/.test(txt);
            else if (activeKpi === "disabled") ok = /\bdisabled\b|\binactive\b/.test(txt);
            else if (activeKpi === "nokey") ok = /\bno key\b|\bchallenge\b|\bpending\b/.test(txt);
            else if (activeKpi === "locked") ok = /\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt);
            if (ok && q) ok = txt.includes(q);
            tr.hidden = !ok;
            if (ok) shown++;
          });
          const footerSpan = card.querySelector(".tnac-table-footer > span");
          if (footerSpan) footerSpan.textContent = `Showing ${shown ? 1 : 0}\u2013${shown} of ${rows.length}`;
        };
        if (card && !isOverview && scrollWrap && rows.length > 0) {
          let cEnabled = 0, cDisabled = 0, cNoKey = 0, cLocked = 0;
          rows.forEach((tr) => {
            const txt = (tr.textContent || "").toLowerCase();
            if (/\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt)) cLocked++;
            else if (/\bno key\b|\bchallenge\b/.test(txt)) cNoKey++;
            else if (/\bdisabled\b|\binactive\b/.test(txt)) cDisabled++;
            else if (/\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt)) cEnabled++;
          });
          const sig = `${rows.length}:${cEnabled}:${cDisabled}:${cNoKey}:${cLocked}`;
          let bar = card.querySelector(":scope > .tnac-unified-bar");
          if (!bar) {
            bar = document.createElement("div");
            bar.className = "tnac-unified-bar";
            const anchor = card.querySelector(".list-toolbar, .log-filters, .device-syslog-filters") || scrollWrap;
            card.insertBefore(bar, anchor);
          }
          if (bar.dataset.tnacSig !== sig) {
            bar.dataset.tnacSig = sig;
            bar.replaceChildren();
            const kpiWrap = document.createElement("div");
            kpiWrap.className = "tnac-kpi-strip";
            const chips = [
              { key: "all", label: "Total", count: rows.length, dot: "muted" },
              ...cEnabled > 0 ? [{ key: "enabled", label: "Active", count: cEnabled, dot: "good" }] : [],
              ...cDisabled > 0 ? [{ key: "disabled", label: "Disabled", count: cDisabled, dot: "muted" }] : [],
              ...cNoKey > 0 ? [{ key: "nokey", label: "Attention", count: cNoKey, dot: "warn" }] : [],
              ...cLocked > 0 ? [{ key: "locked", label: "Locked / Fail", count: cLocked, dot: "bad" }] : []
            ];
            const curKpi = card.dataset.tnacKpiFilter || "all";
            chips.forEach((ch) => {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "secondary tnac-kpi-chip" + (curKpi === ch.key ? " is-active" : "");
              btn.setAttribute("aria-pressed", curKpi === ch.key ? "true" : "false");
              const dot = document.createElement("span");
              dot.className = `tnac-kpi-dot dot-${ch.dot}`;
              const lbl = document.createElement("span");
              lbl.className = "tnac-kpi-lbl";
              lbl.textContent = ch.label;
              const num = document.createElement("strong");
              num.className = "tnac-kpi-num";
              num.textContent = String(ch.count);
              btn.append(dot, lbl, num);
              btn.addEventListener("click", () => {
                card.dataset.tnacKpiFilter = ch.key;
                kpiWrap.querySelectorAll(".tnac-kpi-chip").forEach((b) => {
                  b.classList.remove("is-active");
                  b.setAttribute("aria-pressed", "false");
                });
                btn.classList.add("is-active");
                btn.setAttribute("aria-pressed", "true");
                applyRowFilters();
              });
              kpiWrap.appendChild(btn);
            });
            bar.appendChild(kpiWrap);
            const hasNativeSearch = Boolean(card.querySelector('form input, input[type="search"], .list-toolbar input, .log-filters input, .device-syslog-filters input'));
            if (!hasNativeSearch && rows.length >= 2) {
              const rightWrap = document.createElement("div");
              rightWrap.className = "tnac-unified-right";
              const qInput = document.createElement("input");
              qInput.type = "search";
              qInput.className = "tnac-quick-search";
              qInput.placeholder = "Quick filter\u2026";
              qInput.value = card.dataset.tnacQuickSearch || "";
              qInput.setAttribute("aria-label", "Quick filter rows");
              qInput.addEventListener("input", () => {
                card.dataset.tnacQuickSearch = qInput.value;
                applyRowFilters();
              });
              rightWrap.appendChild(qInput);
              bar.appendChild(rightWrap);
            }
          }
        }
        const hasBuiltInPager = Boolean(
          card && (card.querySelector('.table-pagination, .pagination, .log-pagination, [aria-label*="Pagination" i], select[aria-label*="page" i]') || /per page|mỗi trang/i.test(card.textContent || ""))
        );
        if (scrollWrap && rows.length > 0 && !hasBuiltInPager) {
          let footer = scrollWrap.nextElementSibling;
          if (!footer || !footer.classList.contains("tnac-table-footer")) {
            footer = document.createElement("div");
            footer.className = "tnac-table-footer";
            scrollWrap.parentNode?.insertBefore(footer, scrollWrap.nextSibling);
          }
          const countText = `Showing 1\u2013${rows.length} of ${rows.length}`;
          if (footer.dataset.tnacCount !== String(rows.length)) {
            footer.dataset.tnacCount = String(rows.length);
            const span = document.createElement("span");
            span.textContent = countText;
            footer.replaceChildren(span);
          }
        } else if (scrollWrap && scrollWrap.nextElementSibling?.classList.contains("tnac-table-footer")) {
          scrollWrap.nextElementSibling.remove();
        }
      });
    }
    function mountSidebarFooter(sysMeta) {
      const sidebar = document.querySelector("aside.sidebar");
      if (!sidebar) return;
      let foot = sidebar.querySelector(".tnac-sidebar-footer");
      if (!foot) {
        foot = document.createElement("div");
        foot.className = "tnac-sidebar-footer";
        sidebar.appendChild(foot);
      }
      const verText = sysMeta || foot.dataset.ver || "TNAC+ \xB7 Healthy";
      if (sysMeta) foot.dataset.ver = sysMeta;
      if (foot.dataset.rendered !== verText) {
        foot.dataset.rendered = verText;
        const st = document.createElement("span");
        st.className = "tnac-sidebar-status";
        st.textContent = "System Online";
        const vr = document.createElement("span");
        vr.style.fontFamily = "ui-monospace,monospace";
        vr.style.fontSize = "11px";
        vr.textContent = verText;
        foot.replaceChildren(st, vr);
      }
    }
    let mountScheduled = false;
    let domObs = null;
    function runMountAll() {
      mountScheduled = false;
      if (domObs) domObs.disconnect();
      try {
        try {
          mountToggle();
        } catch {
        }
        try {
          document.getElementById("tnac-global-search-wrap")?.remove();
        } catch {
        }
        try {
          mountLoginTopology();
        } catch {
        }
        try {
          mountLoginHero();
        } catch {
        }
        try {
          mountSidebarFooter();
        } catch {
        }
        try {
          enhanceEnterpriseTables();
        } catch {
        }
      } finally {
        if (domObs && document.body) {
          domObs.observe(document.body, { childList: true, subtree: true });
        }
      }
    }
    function scheduleMountAll() {
      if (mountScheduled) return;
      mountScheduled = true;
      globalThis.requestAnimationFrame(runMountAll);
    }
    domObs = new MutationObserver(scheduleMountAll);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", runMountAll);
    } else {
      runMountAll();
    }
  })();

  // src/addons/alerts.ts
  globalThis.TnacAlertsPanel = function TnacAlertsPanel({ hooks, jsx, jsxs, t }) {
    const { useEffect, useState } = hooks;
    const [saved, setSaved] = useState(null);
    const [draft, setDraft] = useState(null);
    const [webhook, setWebhook] = useState("");
    const [replaceHook, setReplaceHook] = useState(false);
    const [busy, setBusy] = useState(false);
    const [testing, setTesting] = useState(false);
    const [toast, setToast] = useState(null);
    const [refreshedAt, setRefreshedAt] = useState("");
    const EVENT_GROUPS = [
      {
        key: "infra",
        label: t("Infrastructure"),
        items: [
          { id: "services", title: t("Service and endpoint failures"), desc: t("Alert when TACACS+, Web Admin, Proxy, or PostgreSQL fails health checks."), sensitive: false },
          { id: "resources", title: t("Resource thresholds"), desc: t("Alert when host CPU, memory, or Docker storage stays above configured limits."), sensitive: false }
        ]
      },
      {
        key: "security",
        label: t("Security"),
        items: [
          { id: "authentication_failures", title: t("Authentication failure bursts"), desc: t("Alert when failed TACACS+ sign-ins cross the 5-minute threshold."), sensitive: true },
          { id: "locked_accounts", title: t("Account lock and unlock"), desc: t("Notify immediately when an account is locked or unlocked."), sensitive: true }
        ]
      },
      {
        key: "activity",
        label: t("Activity"),
        items: [
          { id: "successful_logins", title: t("Successful device authentication"), desc: t("Notify on successful SSH/TACACS+ sign-ins to registered devices."), sensitive: true },
          { id: "command_accounting", title: t("Recorded device commands"), desc: t("Forward redacted command accounting sent by switches."), sensitive: true },
          { id: "aaa_activity", title: t("Other recorded AAA activity"), desc: t("Session start/stop and authorization outcomes."), sensitive: true },
          { id: "web_activity", title: t("Audited Web actions"), desc: t("Web administration logins and configuration changes."), sensitive: true }
        ]
      }
    ];
    const ALL_EVENT_IDS = EVENT_GROUPS.flatMap((g2) => g2.items.map((i) => i.id));
    function relTime(iso) {
      if (!iso) return t("Never");
      const ms = Date.now() - Date.parse(iso);
      if (!Number.isFinite(ms) || ms < 0) return iso;
      const s = Math.floor(ms / 1e3);
      if (s < 60) return `${s}s ago`;
      const m = Math.floor(s / 60);
      if (m < 60) return `${m}m ago`;
      const h = Math.floor(m / 60);
      if (h < 24) return `${h}h ago`;
      return `${Math.floor(h / 24)}d ago`;
    }
    async function loadAlerts() {
      try {
        const r = await fetch("/api/alerts", { cache: "no-store" });
        if (!r.ok) throw Error();
        const d = await r.json();
        setSaved(d);
        setDraft({
          enabled: !!d.enabled,
          name: d.name || "TNAC+",
          events: [...d.events || []],
          cpu_percent: d.cpu_percent ?? 90,
          memory_percent: d.memory_percent ?? 90,
          disk_percent: d.disk_percent ?? 85,
          resource_seconds: d.resource_seconds ?? 300,
          failure_threshold: d.failure_threshold ?? 10,
          repeat_minutes: Math.max(5, Math.round((d.repeat_seconds ?? 1800) / 60)),
          compliance_schedule: d.compliance_schedule || "off"
        });
        setWebhook("");
        setReplaceHook(!d.webhook_configured);
        setRefreshedAt((/* @__PURE__ */ new Date()).toTimeString().slice(0, 5));
      } catch {
        setToast({ text: t("Unable to load alert settings."), error: true });
      }
    }
    useEffect(() => {
      loadAlerts();
    }, []);
    useEffect(() => {
      if (!toast) return;
      const id = setTimeout(() => setToast(null), 2600);
      return () => clearTimeout(id);
    }, [toast]);
    function isDirty() {
      if (!saved || !draft) return false;
      if (webhook.trim()) return true;
      const savedEv = [...saved.events || []].sort().join(",");
      const draftEv = [...draft.events || []].sort().join(",");
      return Boolean(saved.enabled) !== Boolean(draft.enabled) || (saved.name || "TNAC+") !== draft.name || savedEv !== draftEv || Number(saved.cpu_percent) !== Number(draft.cpu_percent) || Number(saved.memory_percent) !== Number(draft.memory_percent) || Number(saved.disk_percent) !== Number(draft.disk_percent) || Number(saved.resource_seconds) !== Number(draft.resource_seconds) || Number(saved.failure_threshold) !== Number(draft.failure_threshold) || Math.max(5, Math.round((saved.repeat_seconds ?? 1800) / 60)) !== Number(draft.repeat_minutes) || (saved.compliance_schedule || "off") !== (draft.compliance_schedule || "off");
    }
    function validateErrors() {
      if (!draft) return {};
      const errs2 = {};
      for (const [k, label] of [["cpu_percent", "CPU"], ["memory_percent", "Memory"], ["disk_percent", "Docker storage"]]) {
        const v = Number(draft[k]);
        if (!Number.isInteger(v) || v < 1 || v > 100) errs2[k] = `${label}: 1\u2013100%`;
      }
      const resSec = Number(draft.resource_seconds);
      const failTh = Number(draft.failure_threshold);
      const repMin = Number(draft.repeat_minutes);
      if (!Number.isInteger(resSec) || resSec < 60 || resSec > 3600) errs2.resource_seconds = "60\u20133600s";
      if (!Number.isInteger(failTh) || failTh < 1 || failTh > 1e3) errs2.failure_threshold = "1\u20131000";
      if (!Number.isInteger(repMin) || repMin < 5 || repMin > 1440) errs2.repeat_minutes = "5\u20131440 min";
      return errs2;
    }
    async function csrf() {
      const r = await fetch("/api/session", { cache: "no-store" });
      if (!r.ok) throw Error();
      return (await r.json()).csrf_token;
    }
    async function handleSave() {
      const errs2 = validateErrors();
      if (Object.keys(errs2).length) {
        setToast({ text: t("Check threshold values before saving."), error: true });
        return;
      }
      if (!draft) return;
      setBusy(true);
      try {
        const token = await csrf();
        const body = {
          enabled: !!draft.enabled,
          name: draft.name.trim() || "TNAC+",
          events: draft.events,
          cpu_percent: Number(draft.cpu_percent),
          memory_percent: Number(draft.memory_percent),
          disk_percent: Number(draft.disk_percent),
          resource_seconds: Number(draft.resource_seconds),
          failure_threshold: Number(draft.failure_threshold),
          repeat_seconds: Number(draft.repeat_minutes) * 60,
          compliance_schedule: draft.compliance_schedule || "off"
        };
        if (webhook.trim()) body.webhook_url = webhook.trim();
        const res = await fetch("/api/alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
          body: JSON.stringify(body)
        });
        if (!res.ok) throw Error();
        await loadAlerts();
        setToast({ text: t("Alert settings saved."), error: false });
      } catch {
        setToast({ text: t("Unable to save alert settings. Check webhook URL and values."), error: true });
      } finally {
        setBusy(false);
      }
    }
    async function handleTest() {
      setTesting(true);
      try {
        const token = await csrf();
        const res = await fetch("/api/alerts/test", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
          body: "{}"
        });
        if (!res.ok) throw Error();
        setToast({ text: t("Test alert queued for delivery."), error: false });
        setTimeout(loadAlerts, 1500);
      } catch {
        setToast({ text: t("Test alert failed or cooldown active."), error: true });
      } finally {
        setTesting(false);
      }
    }
    function discard() {
      if (!saved) return;
      setDraft({
        enabled: !!saved.enabled,
        name: saved.name || "TNAC+",
        events: [...saved.events || []],
        cpu_percent: saved.cpu_percent ?? 90,
        memory_percent: saved.memory_percent ?? 90,
        disk_percent: saved.disk_percent ?? 85,
        resource_seconds: saved.resource_seconds ?? 300,
        failure_threshold: saved.failure_threshold ?? 10,
        repeat_minutes: Math.max(5, Math.round((saved.repeat_seconds ?? 1800) / 60)),
        compliance_schedule: saved.compliance_schedule || "off"
      });
      setWebhook("");
      setReplaceHook(!saved.webhook_configured);
    }
    function renderSwitch(checked, onToggle, label, disabled) {
      return jsx("button", {
        type: "button",
        role: "switch",
        "aria-checked": checked ? "true" : "false",
        "aria-label": label,
        className: "tnac-switch-btn",
        disabled,
        onClick: onToggle,
        children: jsx("span", { className: "tnac-switch-track", children: jsx("span", { className: "tnac-switch-knob" }) })
      });
    }
    if (!draft || !saved) {
      return jsx("section", { className: "card", children: jsx("p", { className: "hint", children: t("Loading\u2026") }) });
    }
    const dirty = isDirty();
    const errs = validateErrors();
    const hasErr = Object.keys(errs).length > 0;
    const enabledCount = draft.events.filter((id) => ALL_EVENT_IDS.includes(id)).length;
    const deliveryOk = !saved.last_error;
    return jsxs("div", {
      className: "tnac-alerts-wrap",
      children: [
        toast && jsx("p", {
          className: toast.error ? "tnac-toast error" : "tnac-toast",
          role: "status",
          onClick: () => setToast(null),
          children: toast.text
        }),
        // 1. Page Header Action Bar
        jsxs("div", {
          className: "tnac-alerts-head",
          children: [
            jsx("p", { className: "hint", style: { margin: 0 }, children: t("Send TNAC+ events to Slack or Mattermost.") }),
            jsxs("div", {
              className: "tnac-alerts-head-actions",
              children: [
                jsxs("div", {
                  style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                  children: [
                    jsx("span", { style: { fontSize: "13px", fontWeight: 600, color: "var(--neu-ink)" }, children: t("Alerts enabled") }),
                    renderSwitch(draft.enabled, () => setDraft({ ...draft, enabled: !draft.enabled }), t("Alerts enabled"), busy)
                  ]
                }),
                jsx("button", {
                  type: "button",
                  className: "secondary",
                  disabled: busy || testing || !saved.webhook_configured,
                  onClick: handleTest,
                  children: testing ? t("Sending\u2026") : t("Send test alert")
                }),
                jsx("button", {
                  type: "button",
                  disabled: busy || !dirty || hasErr,
                  onClick: handleSave,
                  children: [
                    dirty && jsx("span", { className: "tnac-dirty-dot", "aria-hidden": "true" }),
                    busy ? t("Saving\u2026") : t("Save changes")
                  ]
                })
              ]
            })
          ]
        }),
        // 2. Delivery Status Strip
        jsxs("section", {
          className: "tnac-delivery-card",
          children: [
            jsxs("div", {
              className: "tnac-delivery-top",
              children: [
                jsx("span", { style: { fontWeight: 700, color: "var(--neu-ink)" }, children: t("Delivery status") }),
                jsxs("div", {
                  style: { display: "inline-flex", alignItems: "center", gap: "10px" },
                  children: [
                    jsx("span", { style: { fontFamily: "ui-monospace,monospace" }, children: `Auto-updated ${refreshedAt}` }),
                    jsx("button", {
                      type: "button",
                      className: "secondary",
                      style: { padding: "4px 9px", minHeight: "28px", fontSize: "13px" },
                      title: t("Refresh"),
                      "aria-label": t("Refresh"),
                      onClick: loadAlerts,
                      children: "\u21BB"
                    })
                  ]
                })
              ]
            }),
            jsxs("div", {
              className: "tnac-delivery-grid",
              children: [
                jsxs("div", {
                  className: "tnac-delivery-stat",
                  children: [
                    jsx("span", { className: "tnac-delivery-label", children: t("Delivery") }),
                    jsxs("span", {
                      className: "tnac-delivery-val",
                      title: saved.last_error || "",
                      children: [
                        jsx("span", { className: deliveryOk ? "tnac-dot ok" : "tnac-dot bad" }),
                        deliveryOk ? t("Healthy") : t("Error")
                      ]
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-delivery-stat",
                  children: [
                    jsx("span", { className: "tnac-delivery-label", children: t("Last delivery") }),
                    jsx("span", {
                      className: "tnac-delivery-val",
                      title: saved.last_success || "",
                      children: relTime(saved.last_success)
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-delivery-stat",
                  children: [
                    jsx("span", { className: "tnac-delivery-label", children: t("Queued alerts") }),
                    jsx("span", {
                      className: "tnac-delivery-val",
                      style: (saved.pending || 0) > 0 ? { color: "var(--neu-warn)" } : {},
                      children: String(saved.pending ?? 0)
                    })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-delivery-stat",
                  children: [
                    jsx("span", { className: "tnac-delivery-label", children: t("Last monitor / activity check") }),
                    jsx("span", {
                      className: "tnac-delivery-val",
                      title: saved.last_activity_check || saved.last_checked || "",
                      children: relTime(saved.last_activity_check || saved.last_checked)
                    })
                  ]
                })
              ]
            })
          ]
        }),
        // 3. Two-Column Configuration Grid
        jsxs("div", {
          className: draft.enabled ? "tnac-alerts-grid" : "tnac-alerts-grid dimmed",
          children: [
            // Left Column: Destination + Events
            jsxs("div", {
              className: "tnac-alerts-col",
              children: [
                // Card A: Destination (compact 1-row grid)
                jsxs("section", {
                  className: "tnac-alerts-card",
                  children: [
                    jsxs("div", {
                      className: "tnac-alerts-card-head",
                      children: [
                        jsxs("h3", {
                          style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                          children: [
                            t("Destination"),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Incoming webhook URL from Slack or Mattermost. Stored encrypted and never shown again.")
                            })
                          ]
                        })
                      ]
                    }),
                    jsxs("div", {
                      className: "tnac-dest-row",
                      children: [
                        jsxs("div", {
                          className: "tnac-alerts-field",
                          children: [
                            jsx("label", { htmlFor: "tnac-alert-name", children: t("Installation name") }),
                            jsx("input", {
                              id: "tnac-alert-name",
                              value: draft.name,
                              onChange: (e) => setDraft({ ...draft, name: e.target.value }),
                              placeholder: "TNAC+"
                            })
                          ]
                        }),
                        jsxs("div", {
                          className: "tnac-alerts-field",
                          children: [
                            jsx("label", { htmlFor: "tnac-alert-hook", children: t("Webhook URL (Slack / Mattermost)") }),
                            saved.webhook_configured && !replaceHook ? jsxs("div", {
                              className: "tnac-webhook-row",
                              children: [
                                jsx("div", { className: "tnac-webhook-saved", children: `\u{1F512} ${t("Saved")} \xB7 \u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022` }),
                                jsx("button", { type: "button", className: "secondary", style: { padding: "5px 10px", fontSize: "12px" }, onClick: () => setReplaceHook(true), children: t("Replace") }),
                                jsx("button", { type: "button", className: "secondary", style: { padding: "5px 10px", fontSize: "12px" }, disabled: testing, onClick: handleTest, children: t("Test") })
                              ]
                            }) : jsxs("div", {
                              className: "tnac-webhook-row",
                              children: [
                                jsx("input", {
                                  id: "tnac-alert-hook",
                                  type: "password",
                                  value: webhook,
                                  onChange: (e) => setWebhook(e.target.value),
                                  placeholder: "https://hooks.slack.com/services/...",
                                  style: { flex: 1, fontFamily: "ui-monospace,monospace" },
                                  autoComplete: "off"
                                }),
                                saved.webhook_configured && jsx("button", {
                                  type: "button",
                                  className: "secondary",
                                  style: { padding: "5px 10px", fontSize: "12px" },
                                  onClick: () => {
                                    setWebhook("");
                                    setReplaceHook(false);
                                  },
                                  children: t("Cancel")
                                })
                              ]
                            })
                          ]
                        })
                      ]
                    })
                  ]
                }),
                // Card B: Events to notify
                jsxs("section", {
                  className: "tnac-alerts-card",
                  children: [
                    jsxs("div", {
                      className: "tnac-alerts-card-head",
                      children: [
                        jsxs("h3", {
                          style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                          children: [
                            t("Events to notify"),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Toggle which infrastructure, security, and AAA activity events trigger webhook alerts.")
                            })
                          ]
                        }),
                        jsx("span", {
                          style: { fontSize: "12px", fontWeight: 600, color: "var(--neu-accent)" },
                          children: `${enabledCount}/${ALL_EVENT_IDS.length} ${t("enabled")}`
                        })
                      ]
                    }),
                    ...EVENT_GROUPS.map((group) => {
                      const ids = group.items.map((i) => i.id);
                      const allOn = ids.every((id) => draft.events.includes(id));
                      function toggleGroup() {
                        if (!draft) return;
                        const next = allOn ? draft.events.filter((id) => !ids.includes(id)) : Array.from(/* @__PURE__ */ new Set([...draft.events, ...ids]));
                        setDraft({ ...draft, events: next });
                      }
                      return jsxs("div", {
                        className: "tnac-ev-group",
                        children: [
                          jsxs("div", {
                            className: "tnac-ev-group-head",
                            children: [
                              jsx("span", { children: group.label }),
                              renderSwitch(allOn, toggleGroup, `Toggle all ${group.label}`, busy)
                            ]
                          }),
                          ...group.items.map((item) => {
                            const on = draft.events.includes(item.id);
                            return jsxs("div", {
                              className: "tnac-ev-row",
                              title: item.desc,
                              children: [
                                jsx("div", {
                                  className: "tnac-ev-title",
                                  children: item.title
                                }),
                                renderSwitch(
                                  on,
                                  () => {
                                    const next = on ? draft.events.filter((x) => x !== item.id) : [...draft.events, item.id];
                                    setDraft({ ...draft, events: next });
                                  },
                                  item.title,
                                  busy
                                )
                              ]
                            }, item.id);
                          })
                        ]
                      }, group.key);
                    })
                  ]
                })
              ]
            }),
            // Right Column: Thresholds + Good to know
            jsxs("div", {
              className: "tnac-alerts-col",
              children: [
                // Card C: Thresholds (2x3 grid with inline units)
                jsxs("section", {
                  className: "tnac-alerts-card",
                  children: [
                    jsxs("div", {
                      className: "tnac-alerts-card-head",
                      children: [
                        jsxs("h3", {
                          style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                          children: [
                            t("Thresholds"),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Limits and intervals before firing or repeating host and login-failure alerts.")
                            })
                          ]
                        })
                      ]
                    }),
                    jsxs("div", {
                      className: "tnac-thresh-grid",
                      children: [
                        ...[
                          ["cpu_percent", t("CPU limit"), "%", 1, 100, t("Alert when CPU stays above this.")],
                          ["memory_percent", t("Memory limit"), "%", 1, 100, t("Alert when RAM stays above this.")],
                          ["disk_percent", t("Docker storage"), "%", 1, 100, t("Alert when disk usage exceeds this.")],
                          ["resource_seconds", t("Duration"), "s", 60, 3600, t("Sustained seconds before alerting.")],
                          ["failure_threshold", t("Failed auths (5m)"), "cnt", 1, 1e3, t("Failures in 5 minutes to trigger burst.")],
                          ["repeat_minutes", t("Reminder interval"), t("min"), 5, 1440, `${Number(draft.repeat_minutes || 30) * 60}s ${t("between repeats.")}`]
                        ].map(([key, label, unit, min, max, helper]) => jsxs("div", {
                          className: "tnac-alerts-field",
                          children: [
                            jsx("label", { htmlFor: `tnac-${key}`, children: label }),
                            jsxs("div", {
                              className: "tnac-suffix-wrap",
                              children: [
                                jsx("input", {
                                  id: `tnac-${key}`,
                                  type: "number",
                                  min,
                                  max,
                                  value: draft[key],
                                  onChange: (e) => setDraft({ ...draft, [key]: e.target.value === "" ? "" : Number(e.target.value) })
                                }),
                                jsx("span", { className: "tnac-suffix-unit", children: unit })
                              ]
                            }),
                            errs[key] ? jsx("span", { className: "tnac-inline-err", children: errs[key] }) : jsx("p", { className: "tnac-alerts-helper", children: helper })
                          ]
                        }, key))
                      ]
                    }),
                    jsxs("div", {
                      className: "tnac-alerts-field",
                      style: { marginTop: "12px" },
                      children: [
                        jsx("label", { htmlFor: "tnac-compliance-schedule", children: t("Scheduled compliance digest") }),
                        jsx("select", {
                          id: "tnac-compliance-schedule",
                          value: draft.compliance_schedule || "off",
                          onChange: (e) => setDraft({ ...draft, compliance_schedule: e.target.value }),
                          children: [
                            jsx("option", { value: "off", children: t("Off (manual export / send only)") }, "off"),
                            jsx("option", { value: "weekly", children: t("Weekly (Mondays 08:00 UTC+7)") }, "weekly"),
                            jsx("option", { value: "monthly", children: t("Monthly (1st of month 08:00 UTC+7)") }, "monthly")
                          ]
                        }),
                        jsx("p", {
                          className: "tnac-alerts-helper",
                          children: t("Automatically send a weekly or monthly compliance summary to this webhook.")
                        })
                      ]
                    })
                  ]
                }),
                // Amber baseline reset callout (only when dirty)
                dirty && jsx("div", {
                  className: "tnac-reset-callout",
                  children: `\u26A0 ${t("Saving alert settings resets the active monitoring baseline.")}`
                }),
                // Card D: Good to know (collapsed by default)
                jsx("section", {
                  className: "tnac-alerts-card",
                  children: jsxs("details", {
                    className: "tnac-info-details",
                    children: [
                      jsxs("summary", { children: [jsx("span", { children: `\u2139 ${t("Good to know")}` }), jsx("span", { style: { fontSize: "12px", color: "var(--neu-muted)" }, children: "\u25BE" })] }),
                      jsxs("ul", {
                        children: [
                          jsx("li", { children: t("Security and activity alerts include usernames and device IP addresses.") }),
                          jsx("li", { children: t("Recorded commands are redacted before delivery and require command accounting on the device.") }),
                          jsx("li", { children: t("Service failures require two consecutive failed checks; saving settings resets the monitoring baseline.") })
                        ]
                      })
                    ]
                  })
                })
              ]
            })
          ]
        }),
        // Floating Sticky Unsaved-Changes Bar
        dirty && jsxs("div", {
          className: "tnac-sticky-save",
          role: "region",
          "aria-label": "Unsaved changes",
          children: [
            jsx("span", { children: t("You have unsaved changes") }),
            jsx("button", { type: "button", className: "secondary", disabled: busy, onClick: discard, children: t("Discard") }),
            jsx("button", { type: "button", disabled: busy || hasErr, onClick: handleSave, children: busy ? t("Saving\u2026") : t("Save") })
          ]
        })
      ]
    });
  };

  // src/addons/overview-dashboard.ts
  window.TnacOverviewDashboard = function TnacOverviewDashboard({
    data: rawData,
    deployment: rawDeployment,
    error,
    busy,
    navigate,
    hooks,
    jsx,
    jsxs,
    t,
    language,
    formatTime
  }) {
    const data = rawData;
    const deployment = rawDeployment;
    const { useState, useEffect } = hooks;
    const useMemo = hooks.useMemo ?? ((factory, _deps) => factory());
    const [win, setWin] = useState("24h");
    const [winCache, setWinCache] = useState({});
    const [hoverKey, setHoverKey] = useState(null);
    const countProg = 1;
    useEffect(() => {
      if (win === "24h") return;
      let alive = true;
      fetch(`/api/dashboard?window=${encodeURIComponent(win)}`, { credentials: "same-origin", cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((json) => {
        if (alive && json) setWinCache((prev) => ({ ...prev, [win]: json }));
      }).catch(() => {
      });
      return () => {
        alive = false;
      };
    }, [win, data?.observed_at]);
    const activeData = win === "24h" ? data : winCache[win] || data;
    const numFmt = useMemo(() => new Intl.NumberFormat(language || "en-US"), [language]);
    const series = useMemo(() => {
      const base = new Date(data?.observed_at ?? Date.now());
      base.setUTCMinutes(0, 0, 0);
      const h24 = Array.from({ length: 24 }, (_, idx) => {
        const dt = new Date(base.getTime() - (23 - idx) * 36e5);
        const hits = (data?.activity || []).filter((a) => Date.parse(a.hour) === dt.getTime() && a.action === "aaa.authentication");
        return {
          dt,
          pass: hits.filter((a) => a.result === "pass").reduce((s, a) => s + a.count, 0),
          fail: hits.filter((a) => a.result === "fail").reduce((s, a) => s + a.count, 0)
        };
      });
      const b24 = Array.from({ length: 12 }, (_, i) => {
        const a = h24[i * 2];
        const b = h24[i * 2 + 1];
        const lbl = formatTime ? formatTime(b.dt.toISOString()).slice(-8, -3) : `${String(b.dt.getUTCHours()).padStart(2, "0")}:00`;
        return {
          key: b.dt.toISOString(),
          label: lbl,
          fullLabel: formatTime ? formatTime(b.dt.toISOString()) : lbl,
          pass: a.pass + b.pass,
          fail: a.fail + b.fail,
          isCurrent: i === 11
        };
      });
      const dUtc7 = new Date(base.getTime() + 7 * 36e5);
      dUtc7.setUTCHours(0, 0, 0, 0);
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const makeDays = (count) => Array.from({ length: count }, (_, idx) => {
        const dt = new Date(dUtc7.getTime() - (count - 1 - idx) * 864e5);
        const isoDay = dt.toISOString().slice(0, 10);
        const found = (activeData?.daily_auth || []).find((d) => d.day === isoDay);
        const dd = isoDay.slice(8, 10);
        const wd = dayNames[dt.getUTCDay()];
        return {
          key: isoDay,
          label: `${wd} ${dd}`,
          fullLabel: `${wd} ${dd}/${isoDay.slice(5, 7)}`,
          pass: found?.passed ?? 0,
          fail: found?.failed ?? 0,
          isCurrent: idx === count - 1
        };
      });
      const b7 = makeDays(7);
      const raw30 = makeDays(30);
      const d30 = Array.from({ length: 10 }, (_, g2) => {
        const slice = raw30.slice(g2 * 3, g2 * 3 + 3);
        const first = slice[0];
        const last = slice[slice.length - 1];
        return {
          key: last.key,
          label: last.key.slice(8, 10) + "/" + last.key.slice(5, 7),
          fullLabel: `${first.key.slice(8, 10)}/${first.key.slice(5, 7)} \u2013 ${last.key.slice(8, 10)}/${last.key.slice(5, 7)}`,
          pass: slice.reduce((s, x) => s + x.pass, 0),
          fail: slice.reduce((s, x) => s + x.fail, 0),
          isCurrent: g2 === 9
        };
      });
      return { "24h": b24, "7d": b7, "30d": d30 };
    }, [data, activeData, formatTime]);
    const bars = series[win] || series["24h"];
    const totalPass = bars.reduce((s, b) => s + b.pass, 0);
    const totalFail = bars.reduce((s, b) => s + b.fail, 0);
    const totalAuth = totalPass + totalFail;
    const successRate = totalAuth > 0 ? Math.round(totalPass / totalAuth * 100) : 100;
    const maxBar = Math.max(1, ...bars.map((b) => b.pass + b.fail));
    const highestKey = useMemo(() => {
      let best = null;
      let bestVal = 0;
      bars.forEach((b) => {
        const v = b.pass + b.fail;
        if (v > bestVal) {
          bestVal = v;
          best = b.key;
        }
      });
      return best;
    }, [bars]);
    const half = Math.floor(bars.length / 2);
    const prevPass = bars.slice(0, half).reduce((s, b) => s + b.pass, 0);
    const curPass = bars.slice(half).reduce((s, b) => s + b.pass, 0);
    const prevFail = bars.slice(0, half).reduce((s, b) => s + b.fail, 0);
    const curFail = bars.slice(half).reduce((s, b) => s + b.fail, 0);
    const deltaPct = (cur, prev) => {
      if (prev === 0 && cur === 0) return { txt: "0% steady", dir: "flat" };
      if (prev === 0) return { txt: `+${cur} new`, dir: "up" };
      const pct = Math.round((cur - prev) / prev * 100);
      return { txt: `${pct >= 0 ? "+" : ""}${pct}%`, dir: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
    };
    const passDelta = deltaPct(curPass, prevPass);
    const failDelta = deltaPct(curFail, prevFail);
    const isSnap = deployment?.state === "snapshot";
    const sysInfo = deployment?.live_resources?.system ?? (isSnap ? deployment?.system : null);
    const svcKeys = [
      ["app", "TACACS+"],
      ["admin", "Web Admin"],
      ["proxy", "HTTPS Proxy"],
      ["postgres", "PostgreSQL"]
    ];
    const services = svcKeys.map(([key, label]) => {
      const statusStr = isSnap ? deployment?.services?.[key] ?? null : null;
      const online = statusStr != null && ["healthy", "unhealthy", "starting", "running"].includes(statusStr);
      const offline = statusStr != null && ["exited", "created", "paused", "restarting", "dead", "removing", "missing"].includes(statusStr);
      const ok = statusStr ? online : Boolean(data);
      const latencyVal = deployment?.probe_latency_ms?.[key];
      const latency = online && typeof latencyVal === "number" ? latencyVal.toFixed(1) : null;
      const started = online ? deployment?.service_started_at?.[key] : null;
      let ago = "";
      if (started && deployment?.observed_at) {
        const sec = Math.max(0, Math.floor((Date.parse(deployment.observed_at) - Date.parse(started)) / 1e3));
        ago = sec >= 86400 ? `${Math.floor(sec / 86400)}d` : sec >= 3600 ? `${Math.floor(sec / 3600)}h` : sec >= 60 ? `${Math.floor(sec / 60)}m` : `${sec}s`;
      }
      const stateLabel = online ? t("Online") : offline ? t("Offline") : t("Pending");
      return { key, label, ok, ms: latency, ago, stateLabel };
    });
    const onlineCount = services.filter((s) => s.ok).length;
    const inv = data?.inventory || {};
    const enabledDevices = inv.enabled_devices ?? 0;
    const totalDevices = inv.devices ?? 0;
    const uptimeStr = useMemo(() => {
      const sec = sysInfo?.uptime_seconds;
      if (sec == null) return "";
      const d = Math.floor(sec / 86400);
      const h = Math.floor(sec % 86400 / 3600);
      return d > 0 ? `up ${d}d ${h}h` : `up ${h}h`;
    }, [sysInfo]);
    const iconSvg = (name, size = 18) => {
      const paths = {
        checkShield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 12l2 2 4-4",
        alertShield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M12 8v4 M12 16h.01",
        server: "M4 5h16v5H4z M4 14h16v5H4z M8 7.5h.01 M8 16.5h.01",
        switch: "M4 7h16v10H4z M8 12h.01 M12 12h.01 M16 12h.01",
        activity: "M22 12h-4l-3 9L9 3l-3 9H2",
        cpu: "M6 6h12v12H6z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M1 9h3 M1 15h3 M20 9h3 M20 15h3",
        layers: "M12 2L2 7l10 5 10-5-10-5z M2 17l10 5 10-5 M2 12l10 5 10-5",
        clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2"
      };
      return jsx("svg", {
        viewBox: "0 0 24 24",
        width: size,
        height: size,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.8,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        children: jsx("path", { d: paths[name] || paths.activity })
      });
    };
    const miniSpark = (vals, tone) => {
      const mx = Math.max(1, ...vals);
      return jsx("div", {
        className: `tnac-spark tnac-spark-${tone}`,
        "aria-hidden": true,
        children: vals.map((v, i) => jsx("span", {
          style: { height: `${Math.max(18, Math.round(v / mx * 100))}%` }
        }, i))
      });
    };
    const failSummary = activeData?.failure_summary || {};
    const failRows = activeData?.failures || [];
    const maxFailRow = Math.max(1, ...failRows.map((r) => r.count || 0));
    const resColor = (v) => v == null ? "good" : v > 85 ? "bad" : v >= 70 ? "warn" : "good";
    const updatedTime = data?.observed_at && formatTime ? formatTime(data.observed_at).slice(-8) : "";
    const resObserved = deployment?.live_resources?.observed_at ?? (isSnap ? deployment?.observed_at : null);
    const resUpdatedTime = resObserved && formatTime ? formatTime(resObserved).slice(-8) : updatedTime;
    if (!data && busy) {
      return jsxs("div", {
        className: "aaa-dashboard tnac-dash",
        "aria-busy": true,
        children: [
          jsx("div", {
            className: "tnac-dash-kpis",
            children: [0, 1, 2, 3].map((i) => jsx("div", { className: "tnac-dash-card tnac-dash-skel", style: { height: "154px" } }, i))
          }),
          jsxs("div", {
            className: "tnac-dash-row-main",
            children: [
              jsx("div", { className: "tnac-dash-card tnac-dash-skel", style: { height: "360px" } }),
              jsx("div", { className: "tnac-dash-card tnac-dash-skel", style: { height: "360px" } })
            ]
          })
        ]
      });
    }
    return jsxs("div", {
      className: "aaa-dashboard tnac-dash",
      "aria-busy": busy,
      children: [
        error && jsx("div", {
          className: "tnac-dash-alert",
          role: "alert",
          children: t("Dashboard unavailable. Check access permissions or try again. Previously loaded data may be stale.")
        }),
        // Subtle global status meta (no borders, single line)
        jsxs("div", {
          className: "tnac-dash-meta-row",
          children: [
            jsxs("span", {
              className: "tnac-dash-meta-pill",
              children: [
                jsx("i", { className: `tnac-dot ${onlineCount === services.length ? "dot-good" : "dot-warn"}` }),
                data?.version ? `v${data.version}` : "TNAC+",
                uptimeStr ? ` \xB7 ${uptimeStr}` : ""
              ]
            }),
            updatedTime && jsx("span", {
              className: "tnac-dash-meta-time",
              children: `Updated ${updatedTime} \xB7 auto-refresh 5s`
            })
          ]
        }),
        // 1. KPI ROW (4 equal raised tiles, 20px gaps, NO lines)
        jsxs("div", {
          className: "tnac-dash-kpis",
          children: [
            // KPI 1: Auth Success Rate
            jsxs("article", {
              className: "tnac-dash-card tnac-kpi-tile",
              children: [
                jsxs("div", {
                  className: "tnac-kpi-top",
                  children: [
                    jsxs("div", {
                      children: [
                        jsx("span", { className: "tnac-kpi-label", children: t("Auth success rate") }),
                        jsx("span", { className: "tnac-win-tag", children: win })
                      ]
                    }),
                    jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("checkShield", 18) })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-val-row",
                  children: [
                    jsx("strong", { className: "tnac-kpi-num-lg", children: `${Math.round(successRate * countProg)}%` }),
                    jsx("span", { className: `tnac-delta-chip delta-${passDelta.dir}`, children: `${passDelta.dir === "up" ? "\u2191" : passDelta.dir === "down" ? "\u2193" : "\u2022"} ${passDelta.txt}` })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-foot",
                  children: [
                    jsxs("span", {
                      className: `tnac-status-pill ${successRate >= 80 || totalAuth === 0 ? "pill-good" : "pill-warn"}`,
                      children: [
                        jsx("span", { "aria-hidden": true, children: successRate >= 80 || totalAuth === 0 ? "\u2713" : "\u25B2" }),
                        jsx("span", { children: successRate >= 80 || totalAuth === 0 ? t("Healthy") : t("Review needed") })
                      ]
                    }),
                    miniSpark(bars.slice(-10).map((b) => b.pass), "indigo")
                  ]
                })
              ]
            }),
            // KPI 2: Failed Auth
            jsxs("article", {
              className: "tnac-dash-card tnac-kpi-tile",
              onClick: () => navigate("monitor"),
              style: { cursor: "pointer" },
              children: [
                jsxs("div", {
                  className: "tnac-kpi-top",
                  children: [
                    jsxs("div", {
                      children: [
                        jsx("span", { className: "tnac-kpi-label", children: t("Failed auth") }),
                        jsx("span", { className: "tnac-win-tag", children: win })
                      ]
                    }),
                    jsx("span", { className: `tnac-icon-badge ${totalFail > 0 ? "tone-red" : "tone-green"}`, children: iconSvg("alertShield", 18) })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-val-row",
                  children: [
                    jsx("strong", { className: "tnac-kpi-num-lg", children: numFmt.format(Math.round(totalFail * countProg)) }),
                    jsx("span", { className: `tnac-delta-chip ${totalFail > 0 ? "delta-bad" : "delta-flat"}`, children: `${failDelta.dir === "up" ? "\u2191" : failDelta.dir === "down" ? "\u2193" : "\u2022"} ${failDelta.txt}` })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-foot",
                  children: [
                    jsxs("span", {
                      className: `tnac-status-pill ${totalFail > 0 ? "pill-bad" : "pill-good"}`,
                      children: [
                        jsx("span", { "aria-hidden": true, children: totalFail > 0 ? "\u25B2" : "\u2713" }),
                        jsx("span", { children: totalFail > 0 ? t("Review needed") : t("Healthy") })
                      ]
                    }),
                    miniSpark(bars.slice(-10).map((b) => b.fail), "red")
                  ]
                })
              ]
            }),
            // KPI 3: Services Online
            jsxs("article", {
              className: "tnac-dash-card tnac-kpi-tile",
              onClick: () => navigate("diagnostics"),
              style: { cursor: "pointer" },
              children: [
                jsxs("div", {
                  className: "tnac-kpi-top",
                  children: [
                    jsxs("div", {
                      children: [
                        jsx("span", { className: "tnac-kpi-label", children: t("Services online") }),
                        jsx("span", { className: "tnac-win-tag", children: "live" })
                      ]
                    }),
                    jsx("span", { className: "tnac-icon-badge tone-green", children: iconSvg("server", 18) })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-val-row",
                  children: [
                    jsx("strong", { className: "tnac-kpi-num-lg", children: `${onlineCount}/${services.length}` }),
                    jsx("span", { className: `tnac-delta-chip ${onlineCount === services.length ? "delta-up" : "delta-bad"}`, children: onlineCount === services.length ? "100% up" : "Degraded" })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-foot",
                  children: [
                    jsxs("span", {
                      className: `tnac-status-pill ${onlineCount === services.length ? "pill-good" : "pill-warn"}`,
                      children: [
                        jsx("span", { "aria-hidden": true, children: onlineCount === services.length ? "\u2713" : "\u25B2" }),
                        jsx("span", { children: onlineCount === services.length ? t("Healthy") : t("Check services") })
                      ]
                    }),
                    miniSpark([9, 10, 10, 9, 10, 10, 10, onlineCount * 2.5], "green")
                  ]
                })
              ]
            }),
            // KPI 4: Active Devices
            jsxs("article", {
              className: "tnac-dash-card tnac-kpi-tile",
              onClick: () => {
                window.location.hash = "/devices?status=enabled";
              },
              style: { cursor: "pointer" },
              children: [
                jsxs("div", {
                  className: "tnac-kpi-top",
                  children: [
                    jsxs("div", {
                      children: [
                        jsx("span", { className: "tnac-kpi-label", children: t("Active devices") }),
                        jsx("span", { className: "tnac-win-tag", children: `${totalDevices} total` })
                      ]
                    }),
                    jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("switch", 18) })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-val-row",
                  children: [
                    jsx("strong", { className: "tnac-kpi-num-lg", children: numFmt.format(Math.round(enabledDevices * countProg)) }),
                    jsx("span", { className: "tnac-delta-chip delta-flat", children: `${inv.users ?? 0} users` })
                  ]
                }),
                jsxs("div", {
                  className: "tnac-kpi-foot",
                  children: [
                    jsxs("span", {
                      className: `tnac-status-pill ${enabledDevices > 0 ? "pill-good" : "pill-warn"}`,
                      children: [
                        jsx("span", { "aria-hidden": true, children: enabledDevices > 0 ? "\u2713" : "\u25B2" }),
                        jsx("span", { children: enabledDevices > 0 ? t("Healthy") : t("No active devices") })
                      ]
                    }),
                    miniSpark([4, 5, 5, 6, 6, 7, 7, Math.max(1, enabledDevices)], "indigo")
                  ]
                })
              ]
            })
          ]
        }),
        // 2. MAIN ROW (12-col: AAA Activity 8 cols + Top Failed Auth 4 cols, equal height)
        jsxs("div", {
          className: "tnac-dash-row-main",
          children: [
            // Hero Card: AAA Activity Chart (NO gridlines, NO axis lines, ghost pill tracks)
            jsxs("section", {
              className: "tnac-dash-card tnac-chart-card",
              children: [
                jsxs("div", {
                  className: "tnac-card-head",
                  children: [
                    jsxs("div", {
                      className: "tnac-card-title-group",
                      children: [
                        jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("activity", 18) }),
                        jsxs("div", {
                          children: [
                            jsxs("div", {
                              className: "tnac-title-line",
                              children: [
                                jsx("h2", { children: t("AAA activity") }),
                                jsx("span", { className: "tnac-win-tag", children: win })
                              ]
                            }),
                            jsxs("div", {
                              className: "tnac-inline-legend",
                              children: [
                                jsxs("span", { children: [jsx("i", { className: "tnac-dot dot-pass" }), t("Passed")] }),
                                jsxs("span", { children: [jsx("i", { className: "tnac-dot dot-fail" }), t("Failed")] })
                              ]
                            })
                          ]
                        })
                      ]
                    }),
                    jsxs("div", {
                      className: "tnac-chart-head-right",
                      children: [
                        // 3 inline stat chips at top-right
                        jsxs("div", {
                          className: "tnac-chart-stats",
                          children: [
                            jsxs("span", { className: "tnac-stat-chip chip-pass", children: [t("Passed"), " ", jsx("b", { children: numFmt.format(totalPass) })] }),
                            jsxs("span", { className: "tnac-stat-chip chip-fail", children: [t("Failed"), " ", jsx("b", { children: numFmt.format(totalFail) })] }),
                            jsxs("span", { className: "tnac-stat-chip chip-rate", children: [jsx("b", { children: `${successRate}%` })] })
                          ]
                        }),
                        // Segmented control: 24h / 7d / 30d (inset track, raised active knob)
                        jsx("div", {
                          className: "tnac-win-seg",
                          role: "group",
                          "aria-label": "Time window",
                          children: ["24h", "7d", "30d"].map((w) => jsx("button", {
                            type: "button",
                            className: `tnac-win-btn${win === w ? " is-active" : ""}`,
                            "aria-pressed": win === w ? "true" : "false",
                            onClick: () => {
                              setWin(w);
                              setHoverKey(null);
                            },
                            children: w
                          }, w))
                        })
                      ]
                    })
                  ]
                }),
                // Line-free Bar Chart with ghost pill tracks & direct data labels
                jsx("div", {
                  className: "tnac-bars-stage",
                  role: "group",
                  "aria-label": t("TACACS+ authentication results"),
                  onPointerLeave: () => setHoverKey(null),
                  children: bars.map((b, idx) => {
                    const tot = b.pass + b.fail;
                    const passPct = b.pass / maxBar * 100;
                    const failPct = b.fail / maxBar * 100;
                    const isHov = hoverKey === b.key;
                    const showVal = (isHov || b.key === highestKey && tot > 0) && tot > 0;
                    const rate = tot > 0 ? Math.round(b.pass / tot * 100) : 0;
                    return jsxs("div", {
                      className: `tnac-bar-col${b.isCurrent ? " is-today" : ""}${isHov ? " is-hovered" : ""}`,
                      style: { "--stagger": `${idx * 40}ms` },
                      onPointerEnter: () => setHoverKey(b.key),
                      children: [
                        // Floating tooltip on hover
                        isHov && jsxs("div", {
                          className: "tnac-bar-tip",
                          children: [
                            jsx("strong", { children: b.fullLabel }),
                            jsxs("span", { children: [`Passed: ${b.pass} \xB7 Failed: ${b.fail}`] }),
                            tot > 0 && jsxs("span", { className: "tip-rate", children: [`Success: ${rate}%`] })
                          ]
                        }),
                        // Direct data label above bar
                        jsx("span", {
                          className: `tnac-bar-val${showVal ? " is-vis" : ""}`,
                          children: tot > 0 ? numFmt.format(tot) : ""
                        }),
                        // Ghost pill track + stacked gradient bar
                        jsx("div", {
                          className: "tnac-bar-track",
                          children: jsxs("div", {
                            className: "tnac-bar-stack",
                            children: [
                              b.fail > 0 && jsx("div", {
                                className: "tnac-seg-fail",
                                style: { height: `${Math.max(8, failPct)}%` }
                              }),
                              b.pass > 0 && jsx("div", {
                                className: "tnac-seg-pass",
                                style: { height: `${Math.max(8, passPct)}%` }
                              })
                            ]
                          })
                        }),
                        // Day/hour pill label (no axis line)
                        jsx("span", { className: "tnac-day-pill", children: b.label })
                      ]
                    }, `${win}-${b.key}`);
                  })
                })
              ]
            }),
            // 3. TOP FAILED AUTH CARD (4 cols, aligned height, ZERO dividers)
            jsxs("section", {
              className: "tnac-dash-card tnac-failed-card",
              children: [
                jsxs("div", {
                  className: "tnac-card-head",
                  children: [
                    jsxs("div", {
                      className: "tnac-card-title-group",
                      children: [
                        jsx("span", { className: `tnac-icon-badge ${failRows.length ? "tone-red" : "tone-green"}`, children: iconSvg(failRows.length ? "alertShield" : "checkShield", 18) }),
                        jsxs("div", {
                          children: [
                            jsxs("div", {
                              className: "tnac-title-line",
                              children: [
                                jsx("h2", { children: t("Top failed auth") }),
                                jsx("span", { className: "tnac-win-tag", children: win })
                              ]
                            })
                          ]
                        })
                      ]
                    }),
                    jsx("button", {
                      type: "button",
                      className: "dash-text-button tnac-link-action",
                      onClick: () => navigate("monitor"),
                      children: `${t("View logs")} \u2192`
                    })
                  ]
                }),
                // Compact summary row: 3 soft tonal chips (NO vertical lines)
                jsxs("div", {
                  className: "tnac-soft-chips-row",
                  children: [
                    jsxs("div", { className: "tnac-soft-chip", children: [jsx("span", { children: t("Failures") }), jsx("strong", { children: numFmt.format(failSummary.total ?? 0) })] }),
                    jsxs("div", { className: "tnac-soft-chip", children: [jsx("span", { children: t("Users") }), jsx("strong", { children: numFmt.format(failSummary.users ?? 0) })] }),
                    jsxs("div", { className: "tnac-soft-chip", children: [jsx("span", { children: t("Source IPs") }), jsx("strong", { children: numFmt.format(failSummary.source_ips ?? 0) })] })
                  ]
                }),
                // Ranked list with proportional soft fill bar OR calm illustrated empty state
                failRows.length > 0 ? jsx("div", {
                  className: "tnac-offender-list",
                  children: failRows.slice(0, 6).map((r) => {
                    const pct = Math.max(12, Math.round(r.count / maxFailRow * 100));
                    return jsxs("div", {
                      className: "tnac-offender-row",
                      children: [
                        jsx("div", { className: "tnac-offender-fill", style: { width: `${pct}%` } }),
                        jsxs("div", {
                          className: "tnac-offender-info",
                          children: [
                            jsx("strong", { children: r.username || t("Unknown") }),
                            jsx("code", { children: r.device || "\u2014" })
                          ]
                        }),
                        jsx("span", { className: "tnac-offender-cnt", children: numFmt.format(r.count) })
                      ]
                    }, `${r.username}-${r.device}`);
                  })
                }) : jsxs("div", {
                  className: "tnac-calm-empty",
                  children: [
                    jsx("div", { className: "tnac-calm-shield", children: iconSvg("checkShield", 28) }),
                    jsx("strong", { children: t(`No failed authentications in ${win}`) }),
                    jsx("span", { children: t("All TACACS+ login attempts succeeded cleanly.") })
                  ]
                })
              ]
            })
          ]
        }),
        // 4. SUPPORTING ROW (Services 4 + System Resources 4 + Inventory 4 — all line-free!)
        jsxs("div", {
          className: "tnac-dash-row-sub",
          children: [
            // Services
            jsxs("section", {
              className: "tnac-dash-card",
              children: [
                jsxs("div", {
                  className: "tnac-card-head",
                  children: [
                    jsxs("div", {
                      className: "tnac-card-title-group",
                      children: [
                        jsx("span", { className: "tnac-icon-badge tone-green", children: iconSvg("server", 17) }),
                        jsx("h2", { children: t("Services") })
                      ]
                    }),
                    jsx("button", {
                      type: "button",
                      className: "dash-text-button tnac-link-action",
                      onClick: () => navigate("diagnostics"),
                      children: `${t("Details")} \u2192`
                    })
                  ]
                }),
                jsx("div", {
                  className: "tnac-svc-list",
                  children: services.map((s) => jsxs("div", {
                    className: "tnac-svc-row",
                    children: [
                      jsxs("span", {
                        className: "tnac-svc-name",
                        children: [jsx("i", { className: `tnac-dot ${s.ok ? "dot-good" : "dot-bad"}` }), s.label]
                      }),
                      jsx("span", {
                        className: `tnac-svc-meta ${s.ok ? "is-ok" : "is-bad"}`,
                        children: s.ok ? [s.ms != null ? `${s.ms} ms` : s.stateLabel, s.ago ? ` \xB7 ${s.ago}` : ""].join("") : s.stateLabel
                      })
                    ]
                  }, s.key))
                })
              ]
            }),
            // System Resources (clean threshold bars + live realtime update timestamp)
            jsxs("section", {
              className: "tnac-dash-card",
              children: [
                jsxs("div", {
                  className: "tnac-card-head",
                  children: [
                    jsxs("div", {
                      className: "tnac-card-title-group",
                      children: [
                        jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("cpu", 17) }),
                        jsx("h2", { children: t("System resources") }),
                        jsx(globalThis.TnacInfoTip, {
                          hooks,
                          jsx,
                          jsxs,
                          text: t("Live CPU, RAM, and Docker disk usage of the TNAC+ host, refreshed every 5s.")
                        })
                      ]
                    }),
                    resUpdatedTime && jsxs("span", {
                      className: "tnac-res-live",
                      title: t("Auto-updates every 5 seconds"),
                      children: [
                        jsx("i", { className: "tnac-live-pulse" }),
                        `Live \xB7 ${resUpdatedTime}`
                      ]
                    })
                  ]
                }),
                jsx("div", {
                  className: "tnac-res-list",
                  children: [
                    ["CPU", sysInfo?.cpu_percent],
                    ["Memory", sysInfo?.memory_percent],
                    ["Docker storage", sysInfo?.disk_percent]
                  ].map(([lbl, val]) => {
                    const pct = val != null ? Math.min(100, Math.max(0, Number(val))) : null;
                    const tone = resColor(pct);
                    return jsxs("div", {
                      className: "tnac-res-item",
                      children: [
                        jsxs("div", {
                          className: "tnac-res-top",
                          children: [
                            jsx("span", { children: t(lbl) }),
                            jsx("strong", { children: pct != null ? `${pct.toFixed(1)}%` : "\u2014" })
                          ]
                        }),
                        jsx("div", {
                          className: "tnac-res-track",
                          children: jsx("div", { className: `tnac-res-fill fill-${tone}`, style: { width: `${pct ?? 0}%` } })
                        })
                      ]
                    }, lbl);
                  })
                })
              ]
            }),
            // Inventory (soft tonal tiles, zero borders)
            jsxs("section", {
              className: "tnac-dash-card",
              children: [
                jsxs("div", {
                  className: "tnac-card-head",
                  children: [
                    jsxs("div", {
                      className: "tnac-card-title-group",
                      children: [
                        jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("layers", 17) }),
                        jsx("h2", { children: t("Inventory") })
                      ]
                    })
                  ]
                }),
                jsx("div", {
                  className: "tnac-inv-grid",
                  children: [
                    ["Devices", inv.devices, () => navigate("network"), false],
                    ["Active devices", inv.enabled_devices, () => {
                      window.location.hash = "/devices?status=enabled";
                    }, false],
                    ["Users", inv.users, () => navigate("identity"), false],
                    ["User groups", inv.groups, () => navigate("groups"), false],
                    ["Locked accounts", inv.locked_users, () => navigate("identity"), true]
                  ].map(([lbl, val, fn, fullWidth]) => jsxs("button", {
                    type: "button",
                    className: `secondary tnac-inv-tile${fullWidth ? " is-wide" : ""}${fullWidth && (val ?? 0) > 0 ? " is-warn" : ""}`,
                    onClick: fn,
                    children: [
                      jsxs("div", {
                        className: "tnac-inv-tile-main",
                        children: [
                          jsx("strong", { children: val != null ? numFmt.format(val) : "\u2014" }),
                          jsx("span", { children: t(lbl) })
                        ]
                      }),
                      jsx("span", { className: "tnac-inv-arrow", "aria-hidden": true, children: "\u2197" })
                    ]
                  }, lbl))
                })
              ]
            })
          ]
        }),
        // 5. RECENT ADMINISTRATIVE CHANGES (rich operational details, borderless tonal rows)
        jsxs("section", {
          className: "tnac-dash-card",
          children: [
            jsxs("div", {
              className: "tnac-card-head",
              children: [
                jsxs("div", {
                  className: "tnac-card-title-group",
                  children: [
                    jsx("span", { className: "tnac-icon-badge tone-indigo", children: iconSvg("clock", 17) }),
                    jsxs("div", {
                      children: [
                        jsxs("div", {
                          className: "tnac-title-line",
                          children: [
                            jsx("h2", { children: t("Administrative changes") }),
                            jsx(globalThis.TnacInfoTip, {
                              hooks,
                              jsx,
                              jsxs,
                              text: t("Latest Web Console configuration changes and operator actions.")
                            }),
                            jsx("span", { className: "tnac-win-tag", children: `${data?.recent?.length ?? 0} ${t("latest")}` })
                          ]
                        })
                      ]
                    })
                  ]
                }),
                jsx("button", {
                  type: "button",
                  className: "dash-text-button tnac-link-action",
                  onClick: () => navigate("audit"),
                  children: `${t("View logs")} \u2192`
                })
              ]
            }),
            (data?.recent?.length ?? 0) > 0 ? jsxs("div", {
              className: "tnac-changes-list",
              children: [
                // Subtle borderless column labels
                jsxs("div", {
                  className: "tnac-change-head",
                  "aria-hidden": true,
                  children: [
                    jsx("span", { children: t("Action & Source") }),
                    jsx("span", { children: t("Actor") }),
                    jsx("span", { children: t("Target") }),
                    jsx("span", { children: t("Client IP") }),
                    jsx("span", { children: t("Result") }),
                    jsx("span", { style: { textAlign: "right" }, children: t("Time (UTC+07:00)") })
                  ]
                }),
                ...(data?.recent ?? []).slice(0, 6).map((r, i) => {
                  const resLower = String(r.result || "").toLowerCase();
                  const resTone = ["pass", "allow", "success", "committed"].includes(resLower) ? "good" : ["fail", "deny", "error"].includes(resLower) ? "bad" : "warn";
                  const resIco = resTone === "good" ? "\u2713" : resTone === "bad" ? "\u2715" : "\u2022";
                  const actorName = r.actor || "system";
                  const tgtText = r.target_name || r.target || "\u2014";
                  const ipText = r.source_ip || "\u2014";
                  const friendlyAct = String(r.action || "").replace(/^web\./, "Web ").replace(/^device\./, "Device ").replace(/^user\./, "User ").replace(/^admin\./, "Admin ").replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
                  const tsMs = Date.parse(r.timestamp);
                  const diffSec = Number.isFinite(tsMs) ? Math.max(0, Math.floor((Date.now() - tsMs) / 1e3)) : -1;
                  const rel = diffSec < 0 ? "" : diffSec < 60 ? "Just now" : diffSec < 3600 ? `${Math.floor(diffSec / 60)}m ago` : diffSec < 86400 ? `${Math.floor(diffSec / 3600)}h ago` : `${Math.floor(diffSec / 86400)}d ago`;
                  return jsxs("div", {
                    className: "tnac-change-row",
                    onClick: () => navigate("audit"),
                    role: "button",
                    tabIndex: 0,
                    onKeyDown: (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate("audit");
                      }
                    },
                    children: [
                      jsxs("div", {
                        className: "tnac-change-act-col",
                        children: [
                          jsx("span", { className: `tnac-dot dot-${resTone}` }),
                          jsxs("div", {
                            className: "tnac-change-stack",
                            children: [
                              jsx("strong", { children: friendlyAct || t(r.action) }),
                              jsx("span", { className: "tnac-change-sub", children: [r.action, r.source].filter(Boolean).join(" \xB7 ") })
                            ]
                          })
                        ]
                      }),
                      jsx("div", {
                        className: "tnac-change-actor-col",
                        children: jsx("span", { className: "tnac-change-actor", children: actorName })
                      }),
                      jsx("div", {
                        className: "tnac-change-tgt-col",
                        children: jsx("code", { className: "tnac-change-tgt", children: tgtText })
                      }),
                      jsx("div", {
                        className: "tnac-change-ip-col",
                        children: jsx("span", { className: "tnac-change-ip", children: ipText })
                      }),
                      jsx("div", {
                        children: jsxs("span", {
                          className: `tnac-status-pill pill-${resTone}`,
                          children: [
                            jsx("span", { "aria-hidden": true, children: resIco }),
                            jsx("span", { children: t(r.result || "recorded") })
                          ]
                        })
                      }),
                      jsxs("div", {
                        className: "tnac-change-time-col",
                        children: [
                          rel && jsx("span", { className: "tnac-change-rel", children: rel }),
                          jsx("time", { className: "tnac-change-time", children: formatTime ? formatTime(r.timestamp) : r.timestamp })
                        ]
                      })
                    ]
                  }, i);
                })
              ]
            }) : jsx("div", {
              className: "tnac-calm-empty",
              style: { padding: "18px 12px" },
              children: jsx("span", { children: t("No administrative changes recorded.") })
            })
          ]
        })
      ]
    });
  };

  // src/addons/config-backups.ts
  var cbToastTimer;
  window.TnacConfigBackupsPanel = function TnacConfigBackupsPanel({
    hooks,
    jsx,
    jsxs,
    Fragment,
    t,
    formatTime,
    canManage,
    canManageSettings
  }) {
    const allowSettings = canManageSettings !== void 0 ? canManageSettings : canManage;
    const { useState, useEffect } = hooks;
    const useCallback = hooks.useCallback;
    const [devices, setDevices] = useState([]);
    const [settings, setSettings] = useState(null);
    const [busy, setBusy] = useState(true);
    const [runningIp, setRunningIp] = useState("");
    const [err, setErr] = useState("");
    const [toast, setToast] = useState("");
    const [filter, setFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [draft, setDraft] = useState(null);
    const [savingSettings, setSavingSettings] = useState(false);
    const [activeDev, setActiveDev] = useState(null);
    const [snapshots, setSnapshots] = useState([]);
    const [fromId, setFromId] = useState("");
    const [toId, setToId] = useState("");
    const [diffData, setDiffData] = useState(null);
    const [diffBusy, setDiffBusy] = useState(false);
    const [viewMode, setViewMode] = useState("diff");
    const showToast = useCallback((msg) => {
      setToast(msg);
      window.clearTimeout(cbToastTimer);
      cbToastTimer = window.setTimeout(() => setToast(""), 2600);
    }, []);
    const apiCall = useCallback(async (path, payload) => {
      const opts = { credentials: "same-origin", cache: "no-store" };
      if (payload !== void 0) {
        const sRes = await fetch("/api/session", opts);
        if (!sRes.ok) throw new Error("Session expired");
        const sess = await sRes.json();
        opts.method = "POST";
        opts.headers = { "Content-Type": "application/json", "X-CSRF-Token": sess.csrf_token };
        opts.body = JSON.stringify(payload);
      }
      const res = await fetch(path, opts);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Request failed");
      return body;
    }, []);
    const loadAll = useCallback(async () => {
      setBusy(true);
      setErr("");
      try {
        const data = await apiCall("/api/config-backups/devices");
        setDevices(data.devices || []);
        setSettings(data.settings || null);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Unable to load configuration backups.");
      } finally {
        setBusy(false);
      }
    }, [apiCall]);
    useEffect(() => {
      loadAll();
    }, [loadAll]);
    const loadDiff = useCallback(async (ip, fId, tId) => {
      setDiffBusy(true);
      try {
        const qs = new URLSearchParams({ device: ip });
        if (fId) qs.set("from", fId);
        if (tId) qs.set("to", tId);
        const data = await apiCall(`/api/config-backups/diff?${qs.toString()}`);
        setDiffData(data);
      } catch (e) {
        setDiffData(null);
        showToast(e instanceof Error ? e.message : "No snapshot available yet");
      } finally {
        setDiffBusy(false);
      }
    }, [apiCall, showToast]);
    const openHistory = async (dev) => {
      setActiveDev(dev);
      setDiffData(null);
      setSnapshots([]);
      setViewMode("diff");
      try {
        const res = await apiCall(`/api/config-backups/snapshots?device=${encodeURIComponent(dev.address)}&limit=50`);
        const list = res.snapshots || [];
        setSnapshots(list);
        const okSnaps2 = list.filter((s) => s.status === "ok");
        const latest = okSnaps2[0]?.id || "";
        const prev = okSnaps2[1]?.id || "";
        setToId(latest);
        setFromId(prev);
        if (latest) await loadDiff(dev.address, prev, latest);
      } catch (e) {
        showToast(e instanceof Error ? e.message : "Failed to load snapshots");
      }
    };
    const runBackup = async (ip) => {
      setRunningIp(ip || "all");
      setErr("");
      try {
        const payload = ip ? { device: ip } : { all: true };
        const res = await apiCall("/api/config-backups/run", payload);
        if (ip) {
          const msg = res.status === "ok" ? `Backed up ${res.device_name} (+${res.lines_added} / -${res.lines_removed})` : res.status === "unchanged" ? `${res.device_name}: no config changes` : `${res.device_name} failed: ${res.error_summary}`;
          showToast(msg);
        } else if (res.queued) {
          showToast(t("Backup All started in background \u2014 refresh in a few seconds"));
          setTimeout(() => void loadAll(), 4e3);
        } else if (res.status === "already_running") {
          showToast(t("Backup All is already running in background"));
        } else {
          const okCnt = (res.results || []).filter((r) => r.status !== "error").length;
          showToast(`Backup completed: ${okCnt}/${res.count} devices`);
        }
        await loadAll();
        if (activeDev && (!ip || activeDev.address === ip)) {
          await openHistory(activeDev);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Backup failed");
      } finally {
        setRunningIp("");
      }
    };
    const openSettings = () => {
      setDraft({
        enabled: Boolean(settings?.enabled),
        ssh_username: settings?.ssh_username || "",
        ssh_password: "",
        enable_password: "",
        ssh_port: settings?.ssh_port || 22,
        vendor_profile: settings?.vendor_profile || "cisco_ios",
        schedule_cron: settings?.schedule_cron || "0 2 * * *",
        auto_on_change: settings?.auto_on_change !== false,
        retention_count: settings?.retention_count || 30,
        redact_secrets: settings?.redact_secrets !== false,
        allow_legacy_ssh: Boolean(settings?.allow_legacy_ssh)
      });
      setSettingsOpen(true);
    };
    const resetHostKey = async (address) => {
      setErr("");
      try {
        await apiCall("/api/config-backups/hostkey", { device: address, action: "reset" });
        showToast(t("SSH host key reset \u2014 next backup will pin the new key"));
        await loadAll();
      } catch (ex) {
        setErr(ex instanceof Error ? ex.message : t("Unable to reset SSH host key"));
      }
    };
    const saveSettings = async (e) => {
      e.preventDefault();
      setSavingSettings(true);
      setErr("");
      try {
        const saved = await apiCall("/api/config-backups/settings", draft);
        setSettings(saved);
        setSettingsOpen(false);
        showToast(t("Backup settings saved"));
      } catch (ex) {
        setErr(ex instanceof Error ? ex.message : t("Unable to save settings"));
      } finally {
        setSavingSettings(false);
      }
    };
    const downloadConfig = () => {
      if (!diffData?.config_text) return;
      const name = `${diffData.device_name || diffData.device}_${(diffData.to?.captured_at || "").slice(0, 10)}.cfg`;
      const url = URL.createObjectURL(new Blob([diffData.config_text], { type: "text/plain;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
    };
    const copyConfig = () => {
      if (!diffData?.config_text) return;
      navigator.clipboard?.writeText(diffData.config_text).then(() => showToast(t("Config copied"))).catch(() => {
      });
    };
    const triggerLabel = (src) => src === "accounting_change" ? t("Auto (write mem)") : src === "scheduled" ? t("Scheduled") : src === "manual" ? t("Manual") : "\u2014";
    const cBacked = devices.filter((d) => d.version_count > 0).length;
    const cErr = devices.filter((d) => d.last_status === "error").length;
    const cNever = devices.filter((d) => d.version_count === 0 && d.last_status !== "error").length;
    const filtered = devices.filter((d) => {
      if (filter === "ok" && d.version_count === 0) return false;
      if (filter === "error" && d.last_status !== "error") return false;
      if (filter === "never" && (d.version_count > 0 || d.last_status === "error")) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.address.includes(q) || (d.last_changed_by || "").toLowerCase().includes(q);
    });
    const okSnaps = snapshots.filter((s) => s.status === "ok");
    return jsxs("div", {
      className: "tnac-cb-wrap",
      children: [
        jsxs("section", {
          className: "card tnac-list-card",
          children: [
            jsxs("div", {
              className: "section-heading",
              children: [
                jsxs("div", {
                  style: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" },
                  children: [
                    jsx("h2", { children: t("Switch Config Backups") }),
                    jsx(globalThis.TnacInfoTip, {
                      hooks,
                      jsx,
                      jsxs,
                      text: t("Pulls switch running-config over SSH, pins host keys (TOFU), redacts secrets, and tracks line-by-line diffs.")
                    }),
                    settings && jsx("span", {
                      className: `tnac-cb-pill ${settings.enabled ? "is-on" : "is-off"}`,
                      children: settings.enabled ? settings.auto_on_change ? t("Auto + On Change") : `${t("Scheduled")} (${settings.schedule_cron})` : t("Auto-backup Off")
                    })
                  ]
                }),
                jsxs("div", {
                  className: "actions",
                  children: [
                    allowSettings && jsx("button", {
                      type: "button",
                      className: "secondary",
                      onClick: openSettings,
                      children: t("Backup Settings")
                    }),
                    canManage && jsx("button", {
                      type: "button",
                      disabled: Boolean(runningIp) || !devices.length,
                      onClick: () => runBackup(""),
                      children: runningIp === "all" ? t("Backing up\u2026") : t("Backup All")
                    })
                  ]
                })
              ]
            }),
            err && jsx("p", { className: "error", role: "alert", children: err }),
            // Unified KPI strip + search
            jsxs("div", {
              className: "tnac-unified-bar",
              children: [
                jsxs("div", {
                  className: "tnac-kpi-strip",
                  children: [
                    ["all", t("Total"), devices.length, "muted"],
                    ["ok", t("Backed up"), cBacked, "good"],
                    ["never", t("Pending"), cNever, "warn"],
                    ...cErr > 0 ? [["error", t("Errors"), cErr, "bad"]] : []
                  ].map(([k, lbl, cnt, dot]) => jsxs("button", {
                    type: "button",
                    className: `secondary tnac-kpi-chip${filter === k ? " is-active" : ""}`,
                    "aria-pressed": filter === k ? "true" : "false",
                    onClick: () => setFilter(String(k)),
                    children: [
                      jsx("span", { className: `tnac-kpi-dot dot-${dot}` }),
                      jsx("span", { className: "tnac-kpi-lbl", children: lbl }),
                      jsx("strong", { className: "tnac-kpi-num", children: String(cnt) })
                    ]
                  }, k))
                }),
                jsx("div", {
                  className: "tnac-unified-right",
                  children: jsx("input", {
                    type: "search",
                    className: "tnac-quick-search",
                    placeholder: t("Filter switch, IP, user\u2026"),
                    value: search,
                    onChange: (e) => setSearch(e.target.value)
                  })
                })
              ]
            }),
            // Devices Backup Table
            jsx("div", {
              className: "table-scroll",
              children: jsxs("table", {
                children: [
                  jsx("thead", {
                    children: jsxs("tr", {
                      children: [
                        jsx("th", { children: t("Device") }),
                        jsx("th", { children: t("Source IP") }),
                        jsx("th", { children: t("Versions") }),
                        jsx("th", { children: t("Last Backup") }),
                        jsx("th", { children: t("Changed By") }),
                        jsx("th", { children: t("Last Diff") }),
                        jsx("th", { children: t("Status") }),
                        jsx("th", { style: { textAlign: "right" }, children: t("Actions") })
                      ]
                    })
                  }),
                  jsx("tbody", {
                    children: busy && !devices.length ? jsx("tr", { children: jsx("td", { colSpan: 8, className: "empty-state", children: t("Loading\u2026") }) }) : !filtered.length ? jsx("tr", { children: jsx("td", { colSpan: 8, className: "empty-state", children: t("No devices found in your scope.") }) }) : filtered.map((d) => {
                      const stTone = d.last_status === "ok" || d.last_status === "unchanged" ? "good" : d.last_status === "error" ? "bad" : "muted";
                      const stLbl = d.last_status === "ok" ? t("Backed up") : d.last_status === "unchanged" ? t("Unchanged") : d.last_status === "error" ? t("Error") : t("Never");
                      return jsxs("tr", {
                        children: [
                          jsx("td", { children: d.name }),
                          jsx("td", { children: jsx("code", { children: d.address }) }),
                          jsx("td", { children: jsx("span", { className: "tnac-cb-ver-badge", children: `${d.version_count} rev` }) }),
                          jsx("td", { children: d.last_captured_at && formatTime ? formatTime(d.last_captured_at) : "\u2014" }),
                          jsx("td", {
                            children: d.last_changed_by ? jsxs("span", {
                              children: [
                                jsx("strong", { style: { fontWeight: 600 }, children: d.last_changed_by }),
                                " ",
                                jsx("small", { style: { color: "var(--neu-muted)" }, children: `(${triggerLabel(d.last_trigger)})` })
                              ]
                            }) : "\u2014"
                          }),
                          jsx("td", {
                            children: d.version_count > 0 ? jsxs("span", {
                              className: "tnac-cb-diff-mini",
                              children: [
                                jsx("span", { className: "add", children: `+${d.lines_added}` }),
                                " ",
                                jsx("span", { className: "del", children: `-${d.lines_removed}` })
                              ]
                            }) : "\u2014"
                          }),
                          jsx("td", {
                            title: d.error_summary || "",
                            children: jsxs("span", {
                              className: `tnac-cb-status st-${stTone}`,
                              children: [jsx("i", { className: `tnac-kpi-dot dot-${stTone}` }), stLbl]
                            })
                          }),
                          jsx("td", {
                            style: { textAlign: "right" },
                            children: jsxs("div", {
                              style: { display: "inline-flex", gap: "6px" },
                              children: [
                                jsx("button", {
                                  type: "button",
                                  className: "secondary",
                                  style: { padding: "4px 10px", minHeight: "28px", fontSize: "12px" },
                                  onClick: () => openHistory(d),
                                  children: t("History & Diff")
                                }),
                                canManage && (d.error_summary || "").includes("HostKeyMismatchError") && jsx("button", {
                                  type: "button",
                                  className: "secondary",
                                  style: { padding: "4px 10px", minHeight: "28px", fontSize: "12px", color: "var(--tnac-danger, #dc2626)" },
                                  onClick: () => resetHostKey(d.address),
                                  children: t("Trust new key")
                                }),
                                canManage && jsx("button", {
                                  type: "button",
                                  className: "secondary",
                                  style: { padding: "4px 10px", minHeight: "28px", fontSize: "12px" },
                                  disabled: Boolean(runningIp),
                                  onClick: () => runBackup(d.address),
                                  children: runningIp === d.address ? "\u2026" : t("Backup")
                                })
                              ]
                            })
                          })
                        ]
                      }, d.address);
                    })
                  })
                ]
              })
            })
          ]
        }),
        // Version History & Diff Viewer Card (when a switch is selected)
        activeDev && jsxs("section", {
          className: "card tnac-list-card tnac-cb-diff-card",
          children: [
            jsxs("div", {
              className: "section-heading",
              children: [
                jsxs("div", {
                  children: [
                    jsx("h2", { children: `${activeDev.name} (${activeDev.address}) \u2014 Config History & Diff` }),
                    diffData?.to && jsxs("p", {
                      className: "tnac-cb-sub",
                      children: [
                        `Changed by `,
                        jsx("strong", { children: diffData.to.triggered_by || "system" }),
                        ` \xB7 ${triggerLabel(diffData.to.trigger_source)} \xB7 `,
                        formatTime ? formatTime(diffData.to.captured_at) : diffData.to.captured_at
                      ]
                    })
                  ]
                }),
                jsxs("div", {
                  className: "actions",
                  children: [
                    diffData && jsx("button", { type: "button", className: "secondary", onClick: copyConfig, children: t("Copy Config") }),
                    diffData && jsx("button", { type: "button", className: "secondary", onClick: downloadConfig, children: t("Download .cfg") }),
                    jsx("button", { type: "button", className: "secondary", onClick: () => setActiveDev(null), children: t("Close") })
                  ]
                })
              ]
            }),
            okSnaps.length > 0 ? jsxs(Fragment, {
              children: [
                jsxs("div", {
                  className: "tnac-cb-controls",
                  children: [
                    jsxs("label", {
                      children: [
                        jsx("span", { children: t("Compare From") }),
                        jsxs("select", {
                          value: fromId,
                          onChange: (e) => {
                            setFromId(e.target.value);
                            loadDiff(activeDev.address, e.target.value, toId);
                          },
                          children: [
                            jsx("option", { value: "", children: t("(Initial / Empty)") }),
                            okSnaps.map((s) => jsx("option", {
                              value: s.id,
                              children: `${formatTime ? formatTime(s.captured_at) : s.captured_at} \xB7 ${s.triggered_by || "system"} (${s.line_count} lines)`
                            }, s.id))
                          ]
                        })
                      ]
                    }),
                    jsxs("label", {
                      children: [
                        jsx("span", { children: t("To Version") }),
                        jsx("select", {
                          value: toId,
                          onChange: (e) => {
                            setToId(e.target.value);
                            loadDiff(activeDev.address, fromId, e.target.value);
                          },
                          children: okSnaps.map((s) => jsx("option", {
                            value: s.id,
                            children: `${formatTime ? formatTime(s.captured_at) : s.captured_at} \xB7 ${s.triggered_by || "system"} (+${s.lines_added}/-${s.lines_removed})`
                          }, s.id))
                        })
                      ]
                    }),
                    jsxs("div", {
                      className: "tnac-cb-mode-seg",
                      children: [
                        jsx("button", {
                          type: "button",
                          className: `secondary${viewMode === "diff" ? " is-active" : ""}`,
                          "aria-pressed": viewMode === "diff" ? "true" : "false",
                          onClick: () => setViewMode("diff"),
                          children: t("Diff View")
                        }),
                        jsx("button", {
                          type: "button",
                          className: `secondary${viewMode === "full" ? " is-active" : ""}`,
                          "aria-pressed": viewMode === "full" ? "true" : "false",
                          onClick: () => setViewMode("full"),
                          children: t("Full Config")
                        })
                      ]
                    })
                  ]
                }),
                diffBusy ? jsx("p", { className: "empty-state", children: t("Computing diff\u2026") }) : diffData && viewMode === "full" ? jsx("pre", { className: "tnac-cb-full-pre", children: diffData.config_text }) : diffData && jsx("div", {
                  className: "tnac-cb-diff-box",
                  children: diffData.diff.rows.length ? diffData.diff.rows.map((row, idx) => jsxs("div", {
                    className: `tnac-cb-dline d-${row.type}`,
                    children: [
                      jsx("span", { className: "ln", children: row.old_line ?? "" }),
                      jsx("span", { className: "ln", children: row.new_line ?? "" }),
                      jsx("span", { className: "sig", children: row.type === "add" ? "+" : row.type === "del" ? "\u2212" : " " }),
                      jsx("code", { children: row.text })
                    ]
                  }, idx)) : jsx("p", { className: "empty-state", children: t("No differences between the selected versions.") })
                })
              ]
            }) : jsx("p", {
              className: "empty-state",
              children: t("No configuration snapshots captured for this switch yet. Configure SSH backup credentials and click Backup.")
            })
          ]
        }),
        // Backup Settings Modal
        settingsOpen && draft && jsx("div", {
          className: "tnac-confirm-backdrop",
          onClick: (e) => {
            if (e.target === e.currentTarget && !savingSettings) setSettingsOpen(false);
          },
          children: jsxs("form", {
            className: "tnac-rbac-modal tnac-cb-modal",
            role: "dialog",
            "aria-modal": "true",
            onSubmit: saveSettings,
            children: [
              jsxs("div", {
                className: "tnac-rbac-header",
                children: [
                  jsx("h3", { children: t("Switch Config Backup Settings") }),
                  jsx("button", { type: "button", className: "tnac-rbac-close", onClick: () => setSettingsOpen(false), children: "\xD7" })
                ]
              }),
              jsxs("div", {
                className: "tnac-rbac-body tnac-cb-form-grid",
                children: [
                  jsxs("label", {
                    className: "tnac-cb-check",
                    children: [
                      jsx("input", { type: "checkbox", checked: draft.enabled, onChange: (e) => setDraft({ ...draft, enabled: e.target.checked }) }),
                      jsx("span", { children: t("Enable automated switch config backups") })
                    ]
                  }),
                  jsxs("label", {
                    className: "tnac-cb-check",
                    children: [
                      jsx("input", { type: "checkbox", checked: draft.auto_on_change, onChange: (e) => setDraft({ ...draft, auto_on_change: e.target.checked }) }),
                      jsx("span", { children: t("Auto-backup when TACACS+ Accounting detects write memory / configure terminal") }),
                      jsx(globalThis.TnacInfoTip, {
                        hooks,
                        jsx,
                        jsxs,
                        text: t("Triggers a snapshot automatically after a switch records a config-change command.")
                      })
                    ]
                  }),
                  jsxs("label", {
                    className: "tnac-cb-check",
                    children: [
                      jsx("input", { type: "checkbox", checked: draft.redact_secrets, onChange: (e) => setDraft({ ...draft, redact_secrets: e.target.checked }) }),
                      jsx("span", { children: t("Redact passwords, TACACS keys & SNMP communities before saving") }),
                      jsx(globalThis.TnacInfoTip, {
                        hooks,
                        jsx,
                        jsxs,
                        text: t("Replaces secret lines with <REDACTED> before storing snapshots in PostgreSQL.")
                      })
                    ]
                  }),
                  jsxs("label", {
                    className: "tnac-cb-check",
                    children: [
                      jsx("input", { type: "checkbox", checked: Boolean(draft.allow_legacy_ssh), onChange: (e) => setDraft({ ...draft, allow_legacy_ssh: e.target.checked }) }),
                      jsx("span", { children: t("Allow legacy SSH algorithms (DH group1 / AES-CBC, older switches only)") }),
                      jsx(globalThis.TnacInfoTip, {
                        hooks,
                        jsx,
                        jsxs,
                        text: t("Leave off unless older switches fail SSH handshake with modern ciphers.")
                      })
                    ]
                  }),
                  jsxs("div", {
                    className: "tnac-cb-two",
                    children: [
                      jsxs("label", {
                        children: [
                          t("SSH Backup Username"),
                          jsx("input", { type: "text", value: draft.ssh_username, placeholder: "tnac-backup", onChange: (e) => setDraft({ ...draft, ssh_username: e.target.value }) })
                        ]
                      }),
                      jsxs("label", {
                        children: [
                          t("SSH Port"),
                          jsx("input", { type: "number", min: 1, max: 65535, value: draft.ssh_port, onChange: (e) => setDraft({ ...draft, ssh_port: Number(e.target.value) }) })
                        ]
                      })
                    ]
                  }),
                  jsxs("div", {
                    className: "tnac-cb-two",
                    children: [
                      jsxs("label", {
                        children: [
                          settings?.has_ssh_password ? t("SSH Password (Saved \u2014 leave blank to keep)") : t("SSH Password"),
                          jsx("input", { type: "password", value: draft.ssh_password, placeholder: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022", onChange: (e) => setDraft({ ...draft, ssh_password: e.target.value }) })
                        ]
                      }),
                      jsxs("label", {
                        children: [
                          t("Enable Password (optional)"),
                          jsx("input", { type: "password", value: draft.enable_password, placeholder: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022", onChange: (e) => setDraft({ ...draft, enable_password: e.target.value }) })
                        ]
                      })
                    ]
                  }),
                  jsxs("div", {
                    className: "tnac-cb-two",
                    children: [
                      jsxs("label", {
                        children: [
                          t("Vendor Profile"),
                          jsxs("select", {
                            value: draft.vendor_profile,
                            onChange: (e) => setDraft({ ...draft, vendor_profile: e.target.value }),
                            children: [
                              jsx("option", { value: "cisco_ios", children: "Cisco IOS / IOS-XE" }),
                              jsx("option", { value: "fortigate", children: "FortiGate (FortiOS)" }),
                              jsx("option", { value: "aruba_oscx", children: "Aruba OS-CX" }),
                              jsx("option", { value: "generic", children: "Generic SSH" })
                            ]
                          })
                        ]
                      }),
                      jsxs("label", {
                        children: [
                          jsxs("span", {
                            style: { display: "inline-flex", alignItems: "center", gap: "4px" },
                            children: [
                              t("Daily Schedule (Cron, UTC+07:00)"),
                              jsx(globalThis.TnacInfoTip, {
                                hooks,
                                jsx,
                                jsxs,
                                text: t("5-field cron in UTC+07:00, e.g. 0 2 * * * runs daily at 02:00.")
                              })
                            ]
                          }),
                          jsx("input", { type: "text", value: draft.schedule_cron, placeholder: "0 2 * * *", onChange: (e) => setDraft({ ...draft, schedule_cron: e.target.value }) })
                        ]
                      })
                    ]
                  }),
                  jsxs("label", {
                    children: [
                      jsxs("span", {
                        style: { display: "inline-flex", alignItems: "center", gap: "4px" },
                        children: [
                          t("Max Retained Versions per Switch (1\u2013365)"),
                          jsx(globalThis.TnacInfoTip, {
                            hooks,
                            jsx,
                            jsxs,
                            text: t("Oldest snapshots beyond this limit are pruned automatically per switch.")
                          })
                        ]
                      }),
                      jsx("input", { type: "number", min: 1, max: 365, value: draft.retention_count, onChange: (e) => setDraft({ ...draft, retention_count: Number(e.target.value) }) })
                    ]
                  })
                ]
              }),
              jsxs("div", {
                className: "tnac-rbac-footer",
                children: [
                  jsx("span", { style: { fontSize: "12px", color: "var(--neu-muted)" }, children: t("Credentials are encrypted with AES-256-GCM.") }),
                  jsxs("div", {
                    style: { display: "flex", gap: "8px" },
                    children: [
                      jsx("button", { type: "button", className: "secondary", disabled: savingSettings, onClick: () => setSettingsOpen(false), children: t("Cancel") }),
                      jsx("button", { type: "submit", disabled: savingSettings, children: savingSettings ? t("Saving\u2026") : t("Save Settings") })
                    ]
                  })
                ]
              })
            ]
          })
        }),
        toast && jsx("div", { className: "tnac-cb-toast", role: "status", children: toast })
      ]
    });
  };

  // src/addons/index.ts
  var g = globalThis;
  g.TnacInfoTip = TnacInfoTip;
  g.TnacDocumentationPanel = TnacDocumentationPanel;
  g.TnacComplianceReportPanel = TnacComplianceReportPanel;
  initSidebarSubmenuEnhancer();
})();
