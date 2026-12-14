import type { DocumentationProps } from "./types";

export function TnacDocumentationPanel({ hooks, jsx, jsxs, vietnamese }: DocumentationProps): unknown {
  const {useState} = hooks;
  const tr = (en: string, vi: string): string => (vietnamese ? vi : en);
  const detectedHost = (() => {
    try {
      const h = (window.location?.hostname || '').trim();
      if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) && h !== '127.0.0.1') return h;
    } catch (_) {}
    return '192.0.2.10';
  })();

  const [tab, setTab] = useState('quickstart');
  const [query, setQuery] = useState('');
  const [vendor, setVendor] = useState('cisco');
  const [serverIp, setServerIp] = useState(detectedHost);
  const [sharedKey, setSharedKey] = useState('<YOUR_TACACS_SHARED_KEY>');
  const [srcIface, setSrcIface] = useState('Vlan1');
  const [copied, setCopied] = useState(false);

  const ipVal = serverIp.trim() || '192.0.2.10';
  const keyVal = sharedKey.trim() || '<YOUR_TACACS_SHARED_KEY>';
  const srcVal = srcIface.trim() || 'Vlan1';

  const cliCaption = vendor === 'cisco'
    ? 'Cisco IOS / Catalyst 2960X / IOS-XE — AAA + Command Accounting + Syslog UDP/514'
    : vendor === 'aruba'
      ? 'Aruba OS-CX — TACACS+ AAA + Command Accounting + Syslog UDP/514'
      : 'FortiGate (FortiOS) — TACACS+ Admin Auth + Syslog UDP/514';

  const cliText = vendor === 'cisco'
    ? [
        'aaa new-model',
        'tacacs server TNAC-PRIMARY',
        ` address ipv4 ${ipVal}`,
        ` key ${keyVal}`,
        `ip tacacs source-interface ${srcVal}`,
        '!',
        'aaa authentication login default group tacacs+ local',
        'aaa authorization exec default group tacacs+ local',
        'aaa accounting exec default start-stop group tacacs+',
        'aaa accounting commands 15 default start-stop group tacacs+',
        '!',
        '! Device Syslog (UDP/514)',
        `logging host ${ipVal}`,
        'logging trap informational',
        '!',
        '! SSHv2 for Config Backups',
        'ip ssh version 2',
        'end',
        'write memory',
      ].join('\n')
    : vendor === 'aruba'
      ? [
          `tacacs-server host ${ipVal} key plaintext ${keyVal}`,
          'aaa group server tacacs+ TNAC-GRP',
          `    server ${ipVal}`,
          'aaa authentication login default group TNAC-GRP local',
          'aaa authorization commands default group TNAC-GRP local',
          'aaa accounting all-mgmt default start-stop group TNAC-GRP',
          `logging ${ipVal} udp 514`,
          'write memory',
        ].join('\n')
      : [
          'config user tacacs+',
          '    edit "TNAC-PRIMARY"',
          `        set server "${ipVal}"`,
          `        set key "${keyVal}"`,
          '        set authen-type pap',
          '        set authorization enable',
          '    next',
          'end',
          'config log syslogd setting',
          '    set status enable',
          `    set server "${ipVal}"`,
          '    set port 514',
          'end',
        ].join('\n');

  const copyCli = () => {
    navigator.clipboard?.writeText(cliText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };

  const TABS = [
    ['quickstart', tr('Quick Start (5 Steps)', 'Bắt đầu nhanh (5 bước)')],
    ['cli', tr('Switch CLI Templates', 'Mẫu cấu hình Switch (CLI)')],
    ['backup', tr('Config Backup & SSH TOFU', 'Config Backup & SSH TOFU')],
    ['alerts', tr('Slack / Mattermost & Syslog', 'Slack / Mattermost & Syslog')],
    ['trouble', tr('RBAC & Troubleshooting', 'Phân quyền & Xử lý lỗi')],
  ];

  const STEPS = [
    [
      '1',
      tr('Create Group & TACACS+ Key', 'Tạo nhóm & Khóa TACACS+'),
      tr('Create a Device Group with a 16–24 char random shared secret (AES-256-GCM encrypted).', 'Tạo Device Group và sinh khóa chia sẻ ngẫu nhiên 16–24 ký tự (mã hóa AES-256-GCM).'),
      tr('Network Devices → Device Groups', 'Thiết bị mạng → Nhóm thiết bị'),
    ],
    [
      '2',
      tr('Register Switch & IP', 'Đăng ký Switch & IP'),
      tr('Add each switch management IPv4 (e.g. 192.0.2.21) and assign it to the group to inherit the key.', 'Thêm IPv4 quản trị của Switch (vd: 192.0.2.21) và gắn vào nhóm để thừa hưởng khóa.'),
      tr('Network Devices → Devices', 'Thiết bị mạng → Thiết bị'),
    ],
    [
      '3',
      tr('Create User & Group', 'Tạo User & Nhóm quyền'),
      tr('Add network engineers and place them into User Groups (e.g. netops-admin, netops-ro).', 'Tạo tài khoản kỹ sư mạng và gắn vào User Group (vd: netops-admin, netops-ro).'),
      tr('Identity & Access → Users', 'Danh tính & Truy cập → Người dùng'),
    ],
    [
      '4',
      tr('Map Device Permissions', 'Ánh xạ quyền thiết bị'),
      tr('Bind each User Group to Privilege 15 (full admin) or Privilege 1 (read-only) per group or switch.', 'Gắn User Group → Privilege 15 (toàn quyền) hoặc Privilege 1 (chỉ xem) cho nhóm Switch.'),
      tr('Identity & Access → Device Permissions', 'Danh tính & Truy cập → Quyền thiết bị'),
    ],
    [
      '5',
      tr('Apply CLI & Verify Logs', 'Dán lệnh CLI & Kiểm tra'),
      tr('Paste generated CLI onto the switch and watch live results under AAA Events.', 'Dán cấu hình từ tab Mẫu cấu hình Switch rồi kiểm tra log realtime tại Sự kiện AAA.'),
      tr('Logs & Monitoring → AAA Events', 'Nhật ký & Giám sát → Sự kiện AAA'),
    ],
  ];

  const TROUBLE_ROWS = [
    [
      tr('Authorization Denied after switch login succeeds', 'Authorization Denied sau khi đăng nhập Switch OK'),
      'bad',
      tr('User Group has no EXEC mapping on this switch or its Device Group.', 'User Group chưa được ánh xạ vào Switch hoặc Device Group tương ứng.'),
      tr('Open Identity & Access → Device Permissions and add a mapping for that User Group.', 'Vào Danh tính & Truy cập → Quyền thiết bị, thêm ánh xạ cho đúng User Group.'),
    ],
    [
      tr('Read-Only user can still run configure terminal', 'User Read-Only vẫn gõ được configure terminal'),
      'warn',
      tr('Group or Device Override is set to Privilege 15 instead of 1.', 'Đang gán nhầm Privilege 15 cho nhóm Read-Only (hoặc bị Device Override ghi đè lên 15).'),
      tr('Change mapping to 1 — User EXEC (Read-Only) and check the Device Overrides tab.', 'Đổi ánh xạ về 1 — User EXEC (Chỉ xem) và kiểm tra thêm tab Ghi đè theo thiết bị.'),
    ],
    [
      tr('TimeoutError when running Config Backup', 'Lỗi TimeoutError khi bấm Sao lưu cấu hình'),
      'bad',
      tr('SSH is disabled on the switch or firewall/VTY ACL blocks TCP/22 from TNAC+.', 'Switch chưa bật SSH, hoặc Firewall / VTY ACL chặn chiều TNAC+ → Switch TCP/22.'),
      tr('Verify TCP/22 reachability from the TNAC+ VM and allow its IP in the switch VTY ACL.', 'Kiểm tra kết nối TCP/22 từ VM TNAC+ tới Switch và mở IP TNAC+ trong VTY ACL.'),
    ],
    [
      tr("Switch rejected 'show running-config'", "Switch từ chối lệnh 'show running-config'"),
      'warn',
      tr('Backup SSH account only lands at Privilege 1 (insufficient for running-config).', 'Tài khoản SSH sao lưu chỉ có Privilege 1 (không đủ quyền xem running-config).'),
      tr('Grant Privilege 15 to the SSH backup user or provide Enable Password in Backup Settings.', 'Cấp Privilege 15 cho tài khoản SSH sao lưu hoặc nhập Mật khẩu Enable trong Cài đặt sao lưu.'),
    ],
    [
      'HostKeyMismatchError',
      'bad',
      tr('Switch SSH host key changed since first pin (hardware swap, RSA key regen, or MITM).', 'Khóa SSH của Switch thay đổi so với lần ghim đầu tiên (thay phần cứng, tạo lại khóa RSA hoặc nghi vấn MITM).'),
      tr('Verify the fingerprint directly on the switch console, then click Trust new key and retry Backup.', 'Xác minh fingerprint trực tiếp trên Switch, sau đó bấm Tin cậy khóa mới rồi Sao lưu lại.'),
    ],
  ];

  const q = query.trim().toLowerCase();
  const paneVisible = (id: string): boolean => {
    if (!q) return tab === id;
    const haystacks: Record<string, string> = {
      quickstart: STEPS.map(s => s.join(' ')).join(' ') + ' local fallback tcp/49 udp/514',
      cli: 'cisco aruba fortigate ios ssh tacacs logging syslog command accounting',
      backup: 'backup ssh tofu host key fingerprint hostkeymismatcherror redacted privilege 15 legacy aes-cbc dh group1 write memory',
      alerts: 'slack mattermost webhook syslog udp 514 soc alert threshold profile',
      trouble: TROUBLE_ROWS.map(r => r.join(' ')).join(' ') + ' rbac device scope privilege 1 15',
    };
    return (haystacks[id] || '').toLowerCase().includes(q);
  };

  return jsxs('div', {
    className: 'tnac-doc-wrap',
    children: [
      jsxs('section', {
        className: 'card tnac-doc-card',
        children: [
          jsxs('div', {
            className: 'tnac-doc-bar',
            children: [
              jsx('div', {
                className: 'tnac-doc-tabs',
                role: 'tablist',
                children: TABS.map(([id, lbl]) => jsx('button', {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': !q && tab === id ? 'true' : 'false',
                  className: !q && tab === id ? 'tnac-doc-tab active' : 'tnac-doc-tab',
                  onClick: () => { setQuery(''); setTab(id); },
                  children: lbl,
                }, id)),
              }),
              jsx('input', {
                type: 'search',
                className: 'tnac-quick-search tnac-doc-search',
                placeholder: tr('Search docs: privilege 15, TOFU, syslog…', 'Tìm tài liệu: privilege 15, TOFU, syslog…'),
                value: query,
                onChange: (e: { target: { value: string } }) => setQuery(e.target.value),
              }),
            ],
          }),

          // TAB 1: QUICK START
          paneVisible('quickstart') && jsxs('div', {
            className: 'tnac-doc-pane',
            children: [
              jsx('div', {
                className: 'tnac-doc-steps',
                children: STEPS.map(([num, title, desc, route]) => jsxs('div', {
                  className: 'tnac-doc-step',
                  children: [
                    jsx('span', {className: 'tnac-doc-step-num', children: num}),
                    jsx('div', {className: 'tnac-doc-step-title', children: title}),
                    jsx('div', {className: 'tnac-doc-step-desc', children: desc}),
                    jsx('div', {className: 'tnac-doc-step-route', children: route}),
                  ],
                }, num)),
              }),
              jsxs('div', {
                className: 'tnac-doc-callout warn',
                children: [
                  jsx('strong', {children: tr('Golden rule to avoid locking yourself out', 'Nguyên tắc vàng chống mất kết nối khi cấu hình Switch')}),
                  jsx('span', {children: tr(
                    'Keep an active privileged SSH session open while testing AAA. Always keep a local emergency privilege-15 user and place "local" after "group tacacs+" so the switch stays reachable if TNAC+ is unavailable.',
                    'Luôn giữ sẵn 1 phiên SSH đang mở ở chế độ enable trước khi áp dụng AAA. Đảm bảo có tài khoản local dự phòng (privilege 15) và luôn đặt "local" phía sau "group tacacs+" để khi mất kết nối tới TNAC+ vẫn vào được switch.'
                  )}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-doc-callout good',
                children: [
                  jsx('strong', {children: tr('Recommended network ports & segmentation', 'Khuyến nghị phân vùng mạng & cổng kết nối')}),
                  jsx('span', {children: tr(
                    'Restrict TCP/49 (TACACS+) and UDP/514 (Syslog) inside your isolated Management VLAN / OOB network; allow TCP/22 from TNAC+ to switches for Config Backups; access Web Console over HTTPS/8443.',
                    'Chỉ mở TCP/49 (TACACS+) và UDP/514 (Syslog) trong Management VLAN / mạng OOB cô lập; mở TCP/22 chiều từ TNAC+ tới Switch cho Config Backup; truy cập Web Console qua HTTPS/8443.'
                  )}),
                ],
              }),
            ],
          }),

          // TAB 2: LIVE CLI TEMPLATES
          paneVisible('cli') && jsxs('div', {
            className: 'tnac-doc-pane',
            children: [
              jsxs('div', {
                className: 'tnac-doc-cli-vars',
                children: [
                  jsxs('label', {
                    children: [
                      tr('Switch Vendor', 'Hãng thiết bị (Vendor)'),
                      jsxs('select', {
                        value: vendor,
                        onChange: (e: { target: { value: string } }) => setVendor(e.target.value),
                        children: [
                          jsx('option', {value: 'cisco', children: 'Cisco IOS / Catalyst 2960X / IOS-XE'}),
                          jsx('option', {value: 'aruba', children: 'Aruba OS-CX'}),
                          jsx('option', {value: 'fortigate', children: 'FortiGate (FortiOS)'}),
                        ],
                      }),
                    ],
                  }),
                  jsxs('label', {
                    children: [
                      tr('TNAC+ Server IP (example: 192.0.2.10)', 'IP Server TNAC+ (ví dụ: 192.0.2.10)'),
                      jsx('input', {type: 'text', value: serverIp, placeholder: '192.0.2.10', onChange: (e: { target: { value: string } }) => setServerIp(e.target.value)}),
                    ],
                  }),
                  jsxs('label', {
                    children: [
                      tr('TACACS+ Shared Key', 'Khóa chia sẻ TACACS+'),
                      jsx('input', {type: 'text', value: sharedKey, placeholder: '<YOUR_TACACS_SHARED_KEY>', onChange: (e: { target: { value: string } }) => setSharedKey(e.target.value)}),
                    ],
                  }),
                  jsxs('label', {
                    children: [
                      tr('Source Interface (Cisco/Aruba)', 'Source Interface (Cisco/Aruba)'),
                      jsx('input', {type: 'text', value: srcIface, placeholder: 'Vlan1', onChange: (e: { target: { value: string } }) => setSrcIface(e.target.value)}),
                    ],
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-doc-code',
                children: [
                  jsxs('div', {
                    className: 'tnac-doc-code-head',
                    children: [
                      jsx('span', {children: cliCaption}),
                      jsx('button', {
                        type: 'button',
                        onClick: copyCli,
                        children: copied ? tr('Copied ✓', 'Đã sao chép ✓') : tr('Copy CLI', 'Sao chép CLI'),
                      }),
                    ],
                  }),
                  jsx('pre', {children: cliText}),
                ],
              }),
            ],
          }),

          // TAB 3: CONFIG BACKUP & SSH TOFU
          paneVisible('backup') && jsxs('div', {
            className: 'tnac-doc-pane tnac-doc-grid2',
            children: [
              jsxs('div', {
                className: 'tnac-doc-panel',
                children: [
                  jsx('h3', {children: tr('Requirements for Config Backups', 'Điều kiện để sao lưu cấu hình thành công')}),
                  jsxs('ul', {
                    children: [
                      jsx('li', {children: tr('Network: Firewall / VTY ACL allows TCP/22 from the TNAC+ server to each switch.', 'Kết nối mạng: Firewall / VTY ACL cho phép chiều từ máy chủ TNAC+ kết nối TCP/22 tới Switch.')}),
                      jsx('li', {children: tr('SSH Privilege: The backup SSH user in Backup Settings must have Privilege 15 (e.g. a dedicated TACACS+ account "tnac-backup").', 'Quyền SSH: Tài khoản SSH trong Cài đặt sao lưu bắt buộc có Privilege 15 (có thể dùng 1 user TACACS+ riêng như "tnac-backup").')}),
                      jsx('li', {children: tr('Auto-Backup on Change: Enable Command Accounting so write memory / configure terminal triggers an instant snapshot attributed to the operator.', 'Tự động khi đổi cấu hình: Bật Command Accounting để lệnh write memory / configure terminal tự chụp bản mới kèm tên người sửa.')}),
                      jsx('li', {children: tr('Secret Masking: Passwords, TACACS keys, and SNMP communities are replaced with <REDACTED> before storing in PostgreSQL.', 'Ẩn bí mật: Mật khẩu, khóa TACACS+ và SNMP community tự động thay bằng <REDACTED> trước khi lưu vào PostgreSQL.')}),
                    ],
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-doc-panel',
                children: [
                  jsx('h3', {children: tr('SSH Host-Key Pinning (TOFU)', 'Cơ chế ghim khóa SSH (Host Key TOFU)')}),
                  jsxs('ul', {
                    children: [
                      jsx('li', {children: tr('First backup: TNAC+ pins the switch SHA-256 host key fingerprint into device_ssh_host_keys.', 'Lần sao lưu đầu tiên: TNAC+ tự lưu dấu vân tay SHA-256 của khóa SSH Switch vào bảng device_ssh_host_keys.')}),
                      jsx('li', {children: tr('Subsequent backups: Verified during key exchange before any credentials are sent, preventing MITM interception.', 'Các lần sau: Kiểm tra khớp khóa ngay khi bắt tay SSH (trước khi gửi mật khẩu) để chống tấn công giả mạo MITM.')}),
                      jsx('li', {children: tr('Key change / hardware swap: Blocked with HostKeyMismatchError and shows a red "Trust new key" button once you verify the switch.', 'Khi thay thiết bị / tạo lại khóa RSA: Hệ thống chặn với HostKeyMismatchError và hiện nút đỏ "Tin cậy khóa mới". Chỉ bấm sau khi đã kiểm tra đúng Switch.')}),
                      jsx('li', {children: tr('Legacy SSH algorithms: DH group1 and AES-CBC are off by default; enable only for legacy IOS 12.x hardware.', 'Thuật toán SSH cũ: Mặc định tắt DH group1 và AES-CBC; chỉ bật trong Cài đặt sao lưu nếu có switch IOS 12.x quá cũ.')}),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // TAB 4: ALERTS & SYSLOG
          paneVisible('alerts') && jsxs('div', {
            className: 'tnac-doc-pane tnac-doc-grid2',
            children: [
              jsxs('div', {
                className: 'tnac-doc-panel',
                children: [
                  jsx('h3', {children: tr('Slack / Mattermost Webhooks', 'Cấu hình Webhook Slack / Mattermost')}),
                  jsxs('ul', {
                    children: [
                      jsx('li', {children: tr('Slack: Create a Slack App → enable Incoming Webhooks → select your SOC channel → copy the webhook URL.', 'Slack: Tạo Slack App → bật Incoming Webhooks → chọn kênh SOC → copy URL webhook.')}),
                      jsx('li', {children: tr('Mattermost: Integrations → Incoming Webhooks → Add Incoming Webhook → paste into Integrations → Alerts & Webhooks.', 'Mattermost: Integrations → Incoming Webhooks → Add Incoming Webhook → dán vào Tích hợp → Cảnh báo & Webhook.')}),
                      jsx('li', {children: tr('SOC badges: 🟢 Login success / Recovery · 🔴 Service error / AuthZ denied / Failure burst · 🟡 Resource limit · • Command / Web audit.', 'Ký hiệu SOC: 🟢 Đăng nhập thành công / Khôi phục · 🔴 Lỗi dịch vụ / Từ chối quyền / Bùng phát sai mật khẩu · 🟡 Vượt ngưỡng tài nguyên · • Lệnh / Thao tác Web.')}),
                      jsx('li', {children: tr('Anti-spam: Service failures require two consecutive failed checks before firing; repeats follow Reminder interval.', 'Chống spam: Lỗi dịch vụ cần 2 chu kỳ kiểm tra hỏng liên tiếp mới báo; nhắc lại theo Chu kỳ nhắc lại.')}),
                    ],
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-doc-panel',
                children: [
                  jsx('h3', {children: tr('Device Syslog Collector (UDP/514)', 'Thu nhận Syslog thiết bị (UDP/514)')}),
                  jsxs('ul', {
                    children: [
                      jsx('li', {children: tr('Point switches to your TNAC+ IP on UDP/514 (e.g. logging host 192.0.2.10).', 'Trỏ log từ Switch về IP máy chủ TNAC+ qua UDP/514 (vd: logging host 192.0.2.10).')}),
                      jsx('li', {children: tr('Retained automatically for 30 days under the dedicated Device Syslog menu.', 'Lưu trữ tự động 30 ngày và truy cập trực tiếp tại mục Syslog thiết bị trên thanh điều hướng.')}),
                      jsx('li', {children: tr('Use Manage device profiles to map source IPs to friendly Switch / Router / Firewall labels.', 'Dùng Quản lý profile thiết bị để gắn tên gợi nhớ (Switch / Router / Firewall) theo IP nguồn.')}),
                      jsx('li', {children: tr('Device-scoped Web accounts only see syslog from switches inside their permitted scope.', 'Tài khoản Web bị giới hạn Phạm vi thiết bị chỉ thấy Syslog của đúng các Switch được phân quyền.')}),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // TAB 5: RBAC & TROUBLESHOOTING
          paneVisible('trouble') && jsxs('div', {
            className: 'tnac-doc-pane',
            children: [
              jsx('div', {
                className: 'tnac-doc-table-wrap',
                children: jsxs('table', {
                  className: 'tnac-doc-table',
                  children: [
                    jsx('thead', {
                      children: jsxs('tr', {
                        children: [
                          jsx('th', {children: tr('Symptom / Error', 'Triệu chứng / Lỗi gặp phải')}),
                          jsx('th', {children: tr('Common Cause', 'Nguyên nhân phổ biến')}),
                          jsx('th', {children: tr('30-Second Fix', 'Cách xử lý nhanh (30 giây)')}),
                        ],
                      }),
                    }),
                    jsx('tbody', {
                      children: TROUBLE_ROWS.map(([sym, tone, why, fix], idx) => jsxs('tr', {
                        children: [
                          jsx('td', {children: jsx('span', {className: `tnac-doc-tag ${tone}`, children: sym})}),
                          jsx('td', {children: why}),
                          jsx('td', {children: fix}),
                        ],
                      }, idx)),
                    }),
                  ],
                }),
              }),
            ],
          }),
        ],
      }),
    ],
  });
};
