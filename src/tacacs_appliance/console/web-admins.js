globalThis.TnacWebAdmins = function WebAdmins({hooks, jsx, jsxs, vietnamese}) {
  const t = (en, vi) => vietnamese ? vi : en;
  const [data, setData] = hooks.useState(null);
  const [busy, setBusy] = hooks.useState(false);
  const [toast, setToast] = hooks.useState(null);
  const [modalMode, setModalMode] = hooks.useState(null); // null | 'create' | 'edit'
  const [editMember, setEditMember] = hooks.useState(null);
  const [username, setUsername] = hooks.useState('');
  const [password, setPassword] = hooks.useState('');
  const [showPass, setShowPass] = hooks.useState(false);
  const [rolePreset, setRolePreset] = hooks.useState('super_admin');
  const [features, setFeatures] = hooks.useState([]);
  const [scopeMode, setScopeMode] = hooks.useState('all');
  const [scopeTab, setScopeTab] = hooks.useState('groups'); // 'groups' | 'devices'
  const [groupIds, setGroupIds] = hooks.useState([]);
  const [deviceAddrs, setDeviceAddrs] = hooks.useState([]);
  const [groupQuery, setGroupQuery] = hooks.useState('');
  const [deviceQuery, setDeviceQuery] = hooks.useState('');
  const [confirmAction, setConfirmAction] = hooks.useState(null);
  const endpoint = '/api/web-admins';

  const PRESETS = {
    super_admin: {
      label: t('Admin', 'Admin (Toàn quyền)'),
      desc: t('Full Web UI access across all features, devices, and administrators.', 'Toàn quyền trên Web UI: mọi tính năng, thiết bị và tài khoản quản trị.'),
      features: [
        'overview.view', 'network.view', 'network.manage',
        'identity.view', 'identity.manage', 'device_access.view', 'device_access.manage',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view', 'system.manage',
      ],
      badgeBg: 'var(--neu-success-bg)', badgeColor: 'var(--neu-success)', badgeBorder: 'var(--neu-success-bdr)',
    },
    soc_viewer: {
      label: t('Read-Only', 'Read-Only (Chỉ xem)'),
      desc: t('View Dashboard, Devices, Users, and Logs without editing or revealing keys.', 'Chỉ xem Dashboard, Devices, Users, Logs & Syslog — không sửa, xóa hay xem Shared Key.'),
      features: [
        'overview.view', 'network.view', 'identity.view', 'device_access.view',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view',
      ],
      badgeBg: 'var(--neu-info-bg)', badgeColor: 'var(--neu-info)', badgeBorder: 'var(--neu-info-bdr)',
    },
    site_operator: {
      label: t('Operator', 'Vận hành'),
      desc: t('Manage assigned devices & groups, view AAA logs and Syslog.', 'Quản lý thiết bị & group được giao, xem AAA Logs và Syslog.'),
      features: ['overview.view', 'network.view', 'network.manage', 'logs.aaa.view', 'logs.syslog.view'],
      badgeBg: 'var(--neu-info-bg)', badgeColor: 'var(--neu-info)', badgeBorder: 'var(--neu-info-bdr)',
    },
    user_helpdesk: {
      label: t('Helpdesk', 'Hỗ trợ user'),
      desc: t('Manage device users & identity groups.', 'Quản lý user đăng nhập thiết bị và identity groups.'),
      features: ['identity.view', 'identity.manage'],
      badgeBg: 'var(--neu-warn-bg)', badgeColor: 'var(--neu-warn)', badgeBorder: 'var(--neu-warn-bdr)',
    },
    custom: {
      label: t('Custom', 'Tùy chỉnh'),
      desc: t('Choose exact feature permissions and device scope below.', 'Tự chọn chi tiết từng nhóm tính năng và phạm vi thiết bị.'),
      features: ['overview.view'],
      badgeBg: 'var(--neu-surface-alt)', badgeColor: 'var(--neu-ink)', badgeBorder: 'var(--neu-line)',
    },
  };

  async function load() {
    const response = await fetch(endpoint, {cache: 'no-store'});
    if (!response.ok) throw Error();
    setData(await response.json());
  }

  hooks.useEffect(() => {
    load().catch(() => setToast({
      text: t('Web administrator access requires Super Admin permission.', 'Cần quyền Quản trị toàn quyền (Super Admin) để quản lý mục này.'),
      error: true,
    }));
  }, []);

  hooks.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  hooks.useEffect(() => {
    if (!modalMode && !confirmAction) return;
    const onKey = e => {
      if (e.key === 'Escape' && !busy) {
        setModalMode(null);
        setConfirmAction(null);
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [modalMode, confirmAction, busy]);

  async function save(fields, successMsg) {
    setBusy(true);
    try {
      const session = await fetch('/api/session', {cache: 'no-store'});
      if (!session.ok) throw Error();
      const {csrf_token} = await session.json();
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf_token},
        body: JSON.stringify(fields),
      });
      if (!response.ok) throw Error();
      await load();
      setToast({text: successMsg || t('Changes saved.', 'Đã lưu thay đổi.'), error: false});
      return true;
    } catch {
      setToast({
        text: t('Unable to save. Check permissions, inputs, and password rules.', 'Không lưu được. Kiểm tra quyền, dữ liệu nhập và quy tắc mật khẩu.'),
        error: true,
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
    if (presetKey === 'super_admin') {
      setScopeMode('all');
      setGroupIds([]);
      setDeviceAddrs([]);
    }
  }

  function openCreate() {
    setEditMember(null);
    setUsername('');
    setPassword('');
    setShowPass(false);
    applyPreset('soc_viewer');
    setScopeMode('all');
    setScopeTab('groups');
    setGroupIds([]);
    setDeviceAddrs([]);
    setGroupQuery('');
    setDeviceQuery('');
    setModalMode('create');
  }

  function openEdit(member) {
    const acc = member.access || {
      role_preset: 'super_admin',
      features: PRESETS.super_admin.features,
      scope_mode: 'all',
      device_group_ids: [],
      device_addresses: [],
    };
    setEditMember(member);
    setRolePreset(acc.role_preset || 'super_admin');
    setFeatures([...(acc.features || [])]);
    setScopeMode(acc.scope_mode || 'all');
    setScopeTab('groups');
    setGroupIds([...(acc.device_group_ids || [])]);
    setDeviceAddrs([...(acc.device_addresses || [])]);
    setGroupQuery('');
    setDeviceQuery('');
    setModalMode('edit');
  }

  function setModuleLevel(prefix, level) {
    setRolePreset('custom');
    setFeatures(prev => {
      const next = prev.filter(f => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== 'system.manage');
      if (level === 'view') next.push(`${prefix}.view`);
      if (level === 'manage') next.push(`${prefix}.view`, `${prefix}.manage`);
      return next;
    });
  }

  function toggleFeature(feat) {
    setRolePreset('custom');
    setFeatures(prev => {
      const cleaned = prev.filter(f => f !== 'system.manage');
      return cleaned.includes(feat) ? cleaned.filter(f => f !== feat) : [...cleaned, feat];
    });
  }

  function toggleId(list, setter, id) {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  function buildAccessPayload() {
    if (rolePreset === 'super_admin') {
      return {role_preset: 'super_admin', scope_mode: 'all'};
    }
    return {
      role_preset: rolePreset,
      features: features.filter(f => f !== 'system.manage'),
      scope_mode: scopeMode,
      device_group_ids: scopeMode === 'scoped' ? groupIds : [],
      device_addresses: scopeMode === 'scoped' ? deviceAddrs : [],
    };
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    const access = buildAccessPayload();
    if (access.role_preset !== 'super_admin' && (!access.features || !access.features.length)) {
      setToast({text: t('Select at least one feature permission.', 'Chọn ít nhất một quyền tính năng.'), error: true});
      return;
    }
    if (modalMode === 'create') {
      const ok = await save(
        {username: username.trim(), password, access},
        t('Administrator added.', 'Đã thêm tài khoản Web.')
      );
      if (ok) setModalMode(null);
    } else if (modalMode === 'edit' && editMember) {
      const ok = await save(
        {subject: editMember.id, access},
        t('Access permissions updated.', 'Đã cập nhật quyền truy cập.')
      );
      if (ok) setModalMode(null);
    }
  }

  function roleBadge(member) {
    const acc = member.access || {role_preset: 'super_admin', features: PRESETS.super_admin.features};
    const meta = PRESETS[acc.role_preset] || PRESETS.custom;
    return jsx('span', {
      style: {
        display: 'inline-block', padding: '2px 10px', borderRadius: '999px',
        fontSize: '12px', fontWeight: 600,
        background: meta.badgeBg, color: meta.badgeColor, border: `1px solid ${meta.badgeBorder}`,
      },
      children: acc.role_preset === 'custom'
        ? `${meta.label} (${(acc.features || []).length})`
        : meta.label,
    });
  }

  function scopeBadge(member) {
    const acc = member.access || {scope_mode: 'all'};
    if (acc.scope_mode !== 'scoped') {
      return jsx('span', {style: {fontSize: '12px', color: '#475569'}, children: t('All devices', 'Tất cả thiết bị')});
    }
    const gc = (acc.device_group_ids || []).length;
    const dc = (acc.device_addresses || []).length;
    const parts = [];
    if (gc) parts.push(t(`${gc} group${gc > 1 ? 's' : ''}`, `${gc} group`));
    if (dc) parts.push(t(`${dc} device${dc > 1 ? 's' : ''}`, `${dc} thiết bị`));
    return jsx('span', {
      style: {
        display: 'inline-block', padding: '2px 8px', borderRadius: '6px',
        fontSize: '12px', fontWeight: 500, background: 'var(--neu-warn-bg)', color: 'var(--neu-warn)', border: '1px solid var(--neu-warn-bdr)',
      },
      children: parts.length ? parts.join(' · ') : t('No devices', 'Chưa chọn thiết bị'),
    });
  }

  function statusBadge(m) {
    if (!m.enabled) {
      return jsx('span', {
        style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: 'var(--neu-surface-alt)', color: 'var(--neu-muted)', border: '1px solid var(--neu-line)'},
        children: t('Disabled', 'Đã tắt'),
      });
    }
    if (m.locked) {
      return jsx('span', {
        style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: 'var(--neu-danger-bg)', color: 'var(--neu-danger)', border: '1px solid var(--neu-danger-bdr)'},
        children: t('Locked', 'Đã khóa'),
      });
    }
    return jsx('span', {
      style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: 'var(--neu-success-bg)', color: 'var(--neu-success)', border: '1px solid var(--neu-success-bdr)'},
      children: t('Enabled', 'Đang hoạt động'),
    });
  }

  function actionBtn(member, operation, label, danger) {
    return jsx('button', {
      type: 'button',
      className: danger ? 'danger' : 'secondary',
      disabled: busy || member.id === data.actor,
      onClick: () => setConfirmAction({member, operation, label, danger}),
      children: label,
    }, operation);
  }

  function levelOf(prefix) {
    if (features.includes(`${prefix}.manage`)) return 'manage';
    if (features.includes(`${prefix}.view`)) return 'view';
    return 'none';
  }

  const availGroups = (data && data.available_groups) || [];
  const availDevices = (data && data.available_devices) || [];
  const filteredGroups = availGroups.filter(g => !groupQuery.trim() || g.name.toLowerCase().includes(groupQuery.trim().toLowerCase()));
  const filteredDevices = availDevices.filter(d => {
    const q = deviceQuery.trim().toLowerCase();
    return !q || d.name.toLowerCase().includes(q) || d.address.includes(q);
  });

  function renderAccessModal() {
    if (!modalMode) return null;
    const isCreate = modalMode === 'create';
    const isSuper = rolePreset === 'super_admin';
    const activePreset = PRESETS[rolePreset] || PRESETS.custom;
    const scopeSummary = isSuper || scopeMode === 'all'
      ? t('All devices', 'Tất cả thiết bị')
      : t(`${groupIds.length} group(s), ${deviceAddrs.length} device(s)`, `${groupIds.length} group, ${deviceAddrs.length} thiết bị`);

    return jsx('div', {
      className: 'tnac-confirm-backdrop',
      onClick: e => { if (e.target === e.currentTarget && !busy) setModalMode(null); },
      children: jsxs('form', {
        className: 'tnac-rbac-modal',
        role: 'dialog',
        'aria-modal': 'true',
        onSubmit: handleModalSubmit,
        children: [
          // Header
          jsxs('div', {
            className: 'tnac-rbac-header',
            children: [
              jsx('h3', {
                children: isCreate
                  ? t('Add Web Console Account', 'Thêm tài khoản Web Console')
                  : t(`Edit Access — ${editMember.username}`, `Phân quyền — ${editMember.username}`),
              }),
              jsx('button', {
                type: 'button',
                className: 'tnac-rbac-close',
                'aria-label': t('Close', 'Đóng'),
                disabled: busy,
                onClick: () => setModalMode(null),
                children: '×',
              }),
            ],
          }),
          // Body (2-column compact layout fits 100% zoom)
          jsxs('div', {
            className: 'tnac-rbac-body',
            children: [
              isCreate && jsxs('div', {
                className: 'tnac-rbac-cred-row',
                children: [
                  jsxs('label', {
                    style: {margin: 0},
                    children: [
                      jsx('span', {style: {display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155'}, children: t('Username', 'Tên tài khoản')}),
                      jsx('input', {
                        value: username,
                        onChange: e => setUsername(e.target.value),
                        placeholder: t('e.g. operator.north', 'VD: operator.bac'),
                        autoComplete: 'off',
                        required: true,
                        style: {margin: 0, padding: '7px 10px', fontSize: '13px'},
                      }),
                    ],
                  }),
                  jsxs('label', {
                    style: {margin: 0},
                    children: [
                      jsx('span', {style: {display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: '#334155'}, children: t('Password (12+ chars, A-z, 0-9, symbol)', 'Mật khẩu (≥ 12 ký tự, hoa/thường/số/ký tự đặc biệt)')}),
                      jsxs('div', {
                        style: {display: 'flex', gap: '6px'},
                        children: [
                          jsx('input', {
                            type: showPass ? 'text' : 'password',
                            value: password,
                            onChange: e => setPassword(e.target.value),
                            autoComplete: 'new-password',
                            required: true,
                            style: {flex: 1, margin: 0, padding: '7px 10px', fontSize: '13px'},
                          }),
                          jsx('button', {
                            type: 'button',
                            className: 'secondary',
                            onClick: () => setShowPass(v => !v),
                            style: {whiteSpace: 'nowrap', padding: '6px 10px', fontSize: '12px', minHeight: '34px'},
                            children: showPass ? t('Hide', 'Ẩn') : t('Show', 'Hiện'),
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              // Role Preset Bar
              jsxs('div', {
                className: 'tnac-rbac-presets',
                children: [
                  jsx('span', {style: {fontSize: '12px', fontWeight: 700, color: '#475569', marginRight: '4px'}, children: t('Role:', 'Vai trò:')}),
                  ...['super_admin', 'soc_viewer', 'custom'].map(key => {
                    const meta = PRESETS[key];
                    return jsx('button', {
                      type: 'button',
                      className: rolePreset === key ? '' : 'secondary',
                      onClick: () => applyPreset(key),
                      children: meta.label,
                    }, key);
                  }),
                  jsx('span', {style: {fontSize: '12px', color: '#64748b', marginLeft: 'auto'}, children: activePreset.desc}),
                ],
              }),
              // Main 2-column grid (or compact Super Admin notice)
              isSuper
                ? jsx('div', {
                    className: 'tnac-rbac-panel',
                    style: {background: 'var(--neu-success-bg)', borderColor: 'var(--neu-success-bdr)', color: 'var(--neu-success)', fontSize: '13px'},
                    children: t(
                      'Super Admin has unrestricted access to all modules, devices, logs, alerts, and Web administrator management.',
                      'Toàn quyền (Super Admin) có đầy đủ quyền trên mọi tính năng, thiết bị, nhật ký, cảnh báo và quản lý tài khoản Web.'
                    ),
                  })
                : jsxs('div', {
                    className: 'tnac-rbac-grid',
                    children: [
                      // Left Column: Feature Permissions
                      jsxs('div', {
                        className: 'tnac-rbac-panel',
                        children: [
                          jsx('div', {className: 'tnac-rbac-panel-title', children: t('Feature Permissions', 'Quyền tính năng')}),
                          jsxs('div', {
                            className: 'tnac-rbac-row',
                            children: [
                              jsx('span', {style: {fontWeight: 600}, children: t('Overview (Dashboard)', 'Tổng quan (Dashboard)')}),
                              jsxs('label', {
                                className: features.includes('overview.view') ? 'tnac-rbac-pill active' : 'tnac-rbac-pill',
                                children: [
                                  jsx('input', {
                                    type: 'checkbox',
                                    checked: features.includes('overview.view'),
                                    onChange: () => toggleFeature('overview.view'),
                                  }),
                                  t('View', 'Xem'),
                                ],
                              }),
                            ],
                          }),
                          ...[
                            ['network', t('Network Resources', 'Tài nguyên mạng')],
                            ['identity', t('Users & Identity', 'Người dùng & Nhóm')],
                            ['device_access', t('Device Access', 'Quyền thiết bị')],
                          ].map(([prefix, label]) => jsxs('div', {
                            className: 'tnac-rbac-row',
                            children: [
                              jsx('span', {style: {fontWeight: 600}, children: label}),
                              jsx('select', {
                                'aria-label': label,
                                value: levelOf(prefix),
                                onChange: e => setModuleLevel(prefix, e.target.value),
                                children: [
                                  jsx('option', {value: 'none', children: t('Hidden', 'Ẩn')}, 'none'),
                                  jsx('option', {value: 'view', children: t('View only', 'Chỉ xem')}, 'view'),
                                  jsx('option', {value: 'manage', children: t('View & Manage', 'Xem & Quản lý')}, 'manage'),
                                ],
                              }),
                            ],
                          }, prefix)),
                          jsxs('div', {
                            className: 'tnac-rbac-row',
                            style: {flexDirection: 'column', alignItems: 'stretch', gap: '6px'},
                            children: [
                              jsx('span', {style: {fontWeight: 600}, children: t('Logging & Reports (View)', 'Nhật ký & Báo cáo (Chỉ xem)')}),
                              jsx('div', {
                                className: 'tnac-rbac-checks',
                                children: [
                                  ['logs.aaa.view', t('AAA Logs', 'AAA Logs')],
                                  ['logs.syslog.view', t('Device Syslog', 'Device Syslog')],
                                  ['logs.audit.view', t('Audit Log', 'Audit Log')],
                                ].map(([feat, label]) => jsxs('label', {
                                  className: features.includes(feat) ? 'tnac-rbac-pill active' : 'tnac-rbac-pill',
                                  children: [
                                    jsx('input', {
                                      type: 'checkbox',
                                      checked: features.includes(feat),
                                      onChange: () => toggleFeature(feat),
                                    }),
                                    label,
                                  ],
                                }, feat)),
                              }),
                            ],
                          }),
                        ],
                      }),
                      // Right Column: Device Scope
                      jsxs('div', {
                        className: 'tnac-rbac-panel',
                        children: [
                          jsx('div', {className: 'tnac-rbac-panel-title', children: t('Device Scope', 'Phạm vi thiết bị')}),
                          jsxs('div', {
                            className: 'tnac-rbac-tabs',
                            children: [
                              jsx('button', {
                                type: 'button',
                                className: scopeMode === 'all' ? '' : 'secondary',
                                onClick: () => setScopeMode('all'),
                                children: t('All devices', 'Tất cả thiết bị'),
                              }),
                              jsx('button', {
                                type: 'button',
                                className: scopeMode === 'scoped' ? '' : 'secondary',
                                onClick: () => setScopeMode('scoped'),
                                children: t('Restricted scope', 'Giới hạn thiết bị'),
                              }),
                            ],
                          }),
                          scopeMode === 'all'
                            ? jsx('div', {
                                style: {background: 'var(--neu-surface-alt)', border: '1px solid var(--neu-line)', borderRadius: '10px', padding: '12px', fontSize: '12.5px', color: 'var(--neu-muted)', lineHeight: 1.5},
                                children: t(
                                  'This account can view devices, groups, AAA logs, and Syslog across all registered devices (within the granted features).',
                                  'Tài khoản này thấy toàn bộ thiết bị, Device Group, AAA Logs và Syslog trong phạm vi các tính năng đã cấp.'
                                ),
                              })
                            : jsxs('div', {
                                style: {display: 'grid', gap: '8px'},
                                children: [
                                  jsxs('div', {
                                    className: 'tnac-rbac-tabs',
                                    children: [
                                      jsx('button', {
                                        type: 'button',
                                        className: scopeTab === 'groups' ? '' : 'secondary',
                                        onClick: () => setScopeTab('groups'),
                                        children: t(`Groups (${groupIds.length})`, `Group (${groupIds.length})`),
                                      }),
                                      jsx('button', {
                                        type: 'button',
                                        className: scopeTab === 'devices' ? '' : 'secondary',
                                        onClick: () => setScopeTab('devices'),
                                        children: t(`Devices (${deviceAddrs.length})`, `Thiết bị (${deviceAddrs.length})`),
                                      }),
                                    ],
                                  }),
                                  scopeTab === 'groups'
                                    ? jsxs('div', {
                                        style: {display: 'grid', gap: '6px'},
                                        children: [
                                          jsx('input', {
                                            value: groupQuery,
                                            onChange: e => setGroupQuery(e.target.value),
                                            placeholder: t('Filter device groups...', 'Tìm Device Group...'),
                                            style: {margin: 0, padding: '6px 9px', fontSize: '12px'},
                                          }),
                                          jsx('div', {
                                            className: 'tnac-rbac-list',
                                            children: filteredGroups.length
                                              ? filteredGroups.map(g => jsxs('label', {
                                                  children: [
                                                    jsx('input', {
                                                      type: 'checkbox',
                                                      checked: groupIds.includes(g.id),
                                                      onChange: () => toggleId(groupIds, setGroupIds, g.id),
                                                    }),
                                                    g.name,
                                                  ],
                                                }, g.id))
                                              : jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('No device groups', 'Chưa có device group')}),
                                          }),
                                        ],
                                      })
                                    : jsxs('div', {
                                        style: {display: 'grid', gap: '6px'},
                                        children: [
                                          jsx('input', {
                                            value: deviceQuery,
                                            onChange: e => setDeviceQuery(e.target.value),
                                            placeholder: t('Filter name or IP...', 'Tìm tên hoặc IP...'),
                                            style: {margin: 0, padding: '6px 9px', fontSize: '12px'},
                                          }),
                                          jsx('div', {
                                            className: 'tnac-rbac-list',
                                            children: filteredDevices.length
                                              ? filteredDevices.map(d => jsxs('label', {
                                                  children: [
                                                    jsx('input', {
                                                      type: 'checkbox',
                                                      checked: deviceAddrs.includes(d.address),
                                                      onChange: () => toggleId(deviceAddrs, setDeviceAddrs, d.address),
                                                    }),
                                                    `${d.name} (${d.address})`,
                                                  ],
                                                }, d.address))
                                              : jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('No devices found', 'Không có thiết bị')}),
                                          }),
                                        ],
                                      }),
                                ],
                              }),
                        ],
                      }),
                    ],
                  }),
            ],
          }),
          // Footer
          jsxs('div', {
            className: 'tnac-rbac-footer',
            children: [
              jsx('span', {
                className: 'tnac-rbac-summary',
                children: `${activePreset.label} · ${scopeSummary}`,
              }),
              jsxs('div', {
                className: 'tnac-confirm-actions',
                children: [
                  jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setModalMode(null), children: t('Cancel', 'Hủy')}),
                  jsx('button', {
                    type: 'submit',
                    disabled: busy || (isCreate && (!username.trim() || !password)),
                    children: busy
                      ? t('Saving...', 'Đang lưu...')
                      : isCreate ? t('Create account', 'Tạo tài khoản') : t('Save permissions', 'Lưu phân quyền'),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    });
  }

  return jsxs('section', {className: 'card', children: [
    jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap'}, children: [
      jsx('h2', {style: {margin: 0}, children: t('Administrators', 'Quản trị viên & Phân quyền Web')}),
      data && jsx('button', {
        type: 'button',
        disabled: busy,
        onClick: openCreate,
        children: t('+ Add administrator', '+ Thêm tài khoản Web'),
      }),
    ]}),
    jsx('p', {className: 'hint', style: {marginTop: '8px'}, children: t(
      'Manage Web Console accounts, feature permissions, and device scopes (independent from TACACS+ switch users). Changes take effect immediately.',
      'Quản lý tài khoản đăng nhập Web Console, phân quyền tính năng và phạm vi thiết bị được phép xem/thao tác (tách biệt với User SSH switch). Mọi thay đổi có hiệu lực ngay.'
    )}),
    toast && jsx('p', {
      className: toast.error ? 'tnac-toast error' : 'tnac-toast',
      role: 'status',
      onClick: () => setToast(null),
      children: toast.text,
    }),
    data && jsxs('div', {style: {overflowX: 'auto', marginTop: '12px'}, children: [
      jsxs('table', {
        style: {width: '100%', borderCollapse: 'collapse'},
        children: [
          jsx('thead', {
            children: jsxs('tr', {
              children: [
                jsx('th', {style: {textAlign: 'left'}, children: t('Administrator', 'Tài khoản')}),
                jsx('th', {style: {textAlign: 'left'}, children: t('Role / Features', 'Vai trò / Tính năng')}),
                jsx('th', {style: {textAlign: 'left'}, children: t('Device Scope', 'Phạm vi thiết bị')}),
                jsx('th', {style: {textAlign: 'left'}, children: t('Status', 'Trạng thái')}),
                jsx('th', {style: {textAlign: 'right'}, children: t('Actions', 'Thao tác')}),
              ],
            }),
          }),
          jsx('tbody', {
            children: data.items.map(member => jsxs('tr', {
              children: [
                jsxs('td', {
                  style: {fontWeight: 600},
                  children: [
                    member.username,
                    member.installation && jsx('span', {
                      style: {marginLeft: '8px', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', fontWeight: 500, background: 'var(--neu-surface-alt)', color: 'var(--neu-muted)'},
                      children: t('Installation', 'Khởi tạo'),
                    }),
                    member.device_user && jsx('span', {
                      style: {marginLeft: '6px', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', fontWeight: 500, background: 'var(--neu-info-bg)', color: 'var(--neu-info)', border: '1px solid var(--neu-info-bdr)'},
                      children: t('SSH + Web', 'SSH + Web'),
                    }),
                    member.id === data.actor && jsx('span', {
                      style: {marginLeft: '6px', padding: '2px 7px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, background: 'var(--neu-info-bg)', color: 'var(--neu-info)'},
                      children: t('Current', 'Hiện tại'),
                    }),
                  ],
                }),
                jsx('td', {children: roleBadge(member)}),
                jsx('td', {children: scopeBadge(member)}),
                jsx('td', {children: statusBadge(member)}),
                jsx('td', {
                  style: {textAlign: 'right'},
                  children: jsxs('div', {
                    style: {display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end'},
                    children: [
                      !member.installation && member.id !== data.actor && jsx('button', {
                        type: 'button',
                        className: 'secondary',
                        disabled: busy,
                        onClick: () => openEdit(member),
                        children: t('Edit access', 'Phân quyền'),
                      }),
                      member.device_user && !member.installation && member.id !== data.actor && jsx('button', {
                        type: 'button',
                        className: 'secondary',
                        style: {color: '#fecdd3', borderColor: 'rgba(251, 113, 133, 0.40)', background: 'rgba(244, 63, 94, 0.22)'},
                        disabled: busy,
                        onClick: () => save(
                          {subject: member.id, enabled: false},
                          t('Web access revoked (SSH account kept).', 'Đã thu hồi quyền Web (vẫn giữ tài khoản SSH).')
                        ),
                        children: t('Revoke Web', 'Thu hồi Web'),
                      }),
                      !member.device_user && (member.enabled
                        ? actionBtn(member, 'disable', t('Disable', 'Tắt'), true)
                        : !member.installation && actionBtn(member, 'enable', t('Enable', 'Bật'), false)),
                      !member.device_user && member.locked && !member.installation && actionBtn(member, 'unlock', t('Unlock', 'Mở khóa'), false),
                    ],
                  }),
                }),
              ],
            }, member.id)),
          }),
        ],
      }),
    ]}),
    renderAccessModal(),
    confirmAction && jsx('div', {
      className: 'tnac-confirm-backdrop',
      onClick: e => { if (e.target === e.currentTarget && !busy) setConfirmAction(null); },
      children: jsxs('div', {
        className: 'tnac-confirm-modal',
        role: 'dialog',
        'aria-modal': 'true',
        children: [
          jsx('h3', {
            children: confirmAction.operation === 'disable'
              ? t('Disable administrator?', 'Tắt tài khoản quản trị?')
              : confirmAction.operation === 'enable'
                ? t('Enable administrator?', 'Bật lại tài khoản quản trị?')
                : t('Unlock administrator?', 'Mở khóa tài khoản quản trị?'),
          }),
          jsx('p', {
            children: confirmAction.operation === 'disable'
              ? t(`Revoke Web sign-in for "${confirmAction.member.username}"? Active sessions will end immediately.`, `Thu hồi quyền đăng nhập Web của "${confirmAction.member.username}"? Phiên đang mở sẽ bị ngắt ngay lập tức.`)
              : confirmAction.operation === 'enable'
                ? t(`Allow "${confirmAction.member.username}" to sign in to Web Admin again?`, `Cho phép "${confirmAction.member.username}" đăng nhập lại vào Web Admin?`)
                : t(`Clear lockout for "${confirmAction.member.username}"?`, `Xóa trạng thái khóa cho "${confirmAction.member.username}"?`),
          }),
          jsxs('div', {
            className: 'tnac-confirm-actions',
            children: [
              jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setConfirmAction(null), children: t('Cancel', 'Hủy')}),
              jsx('button', {
                type: 'button',
                className: confirmAction.danger ? 'tnac-btn-danger' : '',
                disabled: busy,
                onClick: async () => {
                  const target = confirmAction;
                  setConfirmAction(null);
                  await save(
                    {subject: target.member.id, operation: target.operation},
                    t('Administrator status updated.', 'Đã cập nhật trạng thái quản trị viên.')
                  );
                },
                children: confirmAction.label,
              }),
            ],
          }),
        ],
      }),
    }),
  ]});
};

globalThis.TnacUserWebAccessCell = function UserWebAccessCell({hooks, jsx, jsxs, user, self, vietnamese, onSaved}) {
  const t = (en, vi) => vietnamese ? vi : en;
  const [open, setOpen] = hooks.useState(false);
  const [busy, setBusy] = hooks.useState(false);
  const [err, setErr] = hooks.useState('');
  const [enabled, setEnabled] = hooks.useState(false);
  const [rolePreset, setRolePreset] = hooks.useState('soc_viewer');
  const [features, setFeatures] = hooks.useState([]);
  const [scopeMode, setScopeMode] = hooks.useState('all');
  const [scopeTab, setScopeTab] = hooks.useState('groups');
  const [groupIds, setGroupIds] = hooks.useState([]);
  const [deviceAddrs, setDeviceAddrs] = hooks.useState([]);
  const [availGroups, setAvailGroups] = hooks.useState([]);
  const [availDevices, setAvailDevices] = hooks.useState([]);
  const [groupQuery, setGroupQuery] = hooks.useState('');
  const [deviceQuery, setDeviceQuery] = hooks.useState('');

  const PRESETS = {
    super_admin: {
      label: t('Admin', 'Admin (Toàn quyền)'),
      desc: t('Full Web UI access across all features & devices.', 'Toàn quyền trên Web UI: mọi tính năng và thiết bị.'),
      features: [
        'overview.view', 'network.view', 'network.manage',
        'identity.view', 'identity.manage', 'device_access.view', 'device_access.manage',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view', 'system.manage',
      ],
    },
    soc_viewer: {
      label: t('Read-Only', 'Read-Only (Chỉ xem)'),
      desc: t('View Dashboard, Devices, Users, and Logs without editing.', 'Chỉ xem Dashboard, Devices, Users, Logs & Syslog — không sửa/xóa.'),
      features: [
        'overview.view', 'network.view', 'identity.view', 'device_access.view',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view',
      ],
    },
    custom: {
      label: t('Custom', 'Tùy chỉnh'),
      desc: t('Choose exact features and device scope.', 'Tự chọn chi tiết từng tính năng và phạm vi thiết bị.'),
      features: ['overview.view'],
    },
  };

  const myAccess = globalThis.__tnacWebAccess;
  const canManageWeb = !myAccess || (myAccess.features || []).includes('system.manage');
  const isStandaloneAdmin = !user.editable && !user.web_access && (user.console_permissions || []).length > 0;
  const acc = user.web_access || null;

  hooks.useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape' && !busy) setOpen(false); };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [open, busy]);

  function applyPreset(key) {
    setRolePreset(key);
    setFeatures([...(PRESETS[key] || PRESETS.custom).features]);
    if (key === 'super_admin') {
      setScopeMode('all');
      setGroupIds([]);
      setDeviceAddrs([]);
    }
  }

  async function openModal() {
    setErr('');
    setEnabled(!!acc);
    if (acc) {
      const p = PRESETS[acc.role_preset] ? acc.role_preset : 'custom';
      setRolePreset(p);
      setFeatures([...(acc.features || PRESETS[p].features)]);
      setScopeMode(acc.scope_mode || 'all');
      setGroupIds([...(acc.device_group_ids || [])]);
      setDeviceAddrs([...(acc.device_addresses || [])]);
    } else {
      applyPreset('soc_viewer');
      setScopeMode('all');
      setGroupIds([]);
      setDeviceAddrs([]);
    }
    setScopeTab('groups');
    setGroupQuery('');
    setDeviceQuery('');
    setOpen(true);
    try {
      const res = await fetch('/api/web-admins', {cache: 'no-store'});
      if (res.ok) {
        const d = await res.json();
        setAvailGroups(d.available_groups || []);
        setAvailDevices(d.available_devices || []);
      }
    } catch {}
  }

  function levelOf(prefix) {
    if (features.includes(`${prefix}.manage`)) return 'manage';
    if (features.includes(`${prefix}.view`)) return 'view';
    return 'none';
  }

  function setModuleLevel(prefix, level) {
    setRolePreset('custom');
    setFeatures(prev => {
      const next = prev.filter(f => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== 'system.manage');
      if (level === 'view') next.push(`${prefix}.view`);
      if (level === 'manage') next.push(`${prefix}.view`, `${prefix}.manage`);
      return next;
    });
  }

  function toggleFeature(feat) {
    setRolePreset('custom');
    setFeatures(prev => {
      const cleaned = prev.filter(f => f !== 'system.manage');
      return cleaned.includes(feat) ? cleaned.filter(f => f !== feat) : [...cleaned, feat];
    });
  }

  function toggleId(list, setter, id) {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    const body = {subject: user.id, enabled};
    if (enabled) {
      if (rolePreset === 'super_admin') {
        body.access = {role_preset: 'super_admin', scope_mode: 'all'};
      } else {
        const clean = features.filter(f => f !== 'system.manage');
        if (!clean.length) {
          setErr(t('Select at least one feature.', 'Chọn ít nhất một tính năng.'));
          return;
        }
        body.access = {
          role_preset: rolePreset,
          features: clean,
          scope_mode: scopeMode,
          device_group_ids: scopeMode === 'scoped' ? groupIds : [],
          device_addresses: scopeMode === 'scoped' ? deviceAddrs : [],
        };
      }
    }
    setBusy(true);
    try {
      const sess = await fetch('/api/session', {cache: 'no-store'});
      if (!sess.ok) throw Error();
      const {csrf_token} = await sess.json();
      const res = await fetch('/api/web-admins', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf_token},
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error();
      setOpen(false);
      if (onSaved) onSaved();
    } catch {
      setErr(t('Unable to save Web access.', 'Không lưu được quyền Web.'));
    } finally {
      setBusy(false);
    }
  }

  function renderBadge() {
    if (isStandaloneAdmin) {
      return jsx('span', {
        style: {display: 'inline-block', padding: '2px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: 'var(--neu-success-bg)', color: 'var(--neu-success)', border: '1px solid var(--neu-success-bdr)'},
        children: t('Admin', 'Admin'),
      });
    }
    if (!acc) {
      return jsx('span', {style: {fontSize: '12px', color: 'var(--neu-muted)'}, children: t('None (SSH only)', 'Không (Chỉ SSH)')});
    }
    const isSup = acc.role_preset === 'super_admin';
    const isRo = acc.role_preset === 'soc_viewer';
    const label = isSup ? t('Admin', 'Admin') : isRo ? t('Read-Only', 'Read-Only') : t('Custom', 'Tùy chỉnh');
    const bg = isSup ? 'var(--neu-success-bg)' : isRo ? 'var(--neu-info-bg)' : 'var(--neu-surface-alt)';
    const col = isSup ? 'var(--neu-success)' : isRo ? 'var(--neu-info)' : 'var(--neu-ink)';
    const bdr = isSup ? 'var(--neu-success-bdr)' : isRo ? 'var(--neu-info-bdr)' : 'var(--neu-line)';
    return jsx('span', {
      style: {display: 'inline-block', padding: '2px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: bg, color: col, border: `1px solid ${bdr}`},
      children: label,
    });
  }

  const filteredGroups = availGroups.filter(g => !groupQuery.trim() || g.name.toLowerCase().includes(groupQuery.trim().toLowerCase()));
  const filteredDevices = availDevices.filter(d => {
    const q = deviceQuery.trim().toLowerCase();
    return !q || d.name.toLowerCase().includes(q) || d.address.includes(q);
  });

  return jsxs('td', {
    children: [
      jsxs('div', {
        style: {display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap'},
        children: [
          renderBadge(),
          !isStandaloneAdmin && !self && canManageWeb && jsx('button', {
            type: 'button',
            className: 'secondary',
            style: {padding: '3px 9px', fontSize: '12px', minHeight: '28px'},
            onClick: openModal,
            children: acc ? t('Edit', 'Sửa') : t('Grant', 'Cấp quyền'),
          }),
        ],
      }),
      open && jsx('div', {
        className: 'tnac-confirm-backdrop',
        onClick: e => { if (e.target === e.currentTarget && !busy) setOpen(false); },
        children: jsxs('form', {
          className: 'tnac-rbac-modal',
          role: 'dialog',
          'aria-modal': 'true',
          onSubmit: submit,
          children: [
            jsxs('div', {
              className: 'tnac-rbac-header',
              children: [
                jsx('h3', {children: t(`Web Console Access — ${user.username}`, `Quyền Web Console — ${user.username}`)}),
                jsx('button', {type: 'button', className: 'tnac-rbac-close', disabled: busy, onClick: () => setOpen(false), children: '×'}),
              ],
            }),
            jsxs('div', {
              className: 'tnac-rbac-body',
              children: [
                jsxs('div', {
                  className: 'tnac-rbac-presets',
                  children: [
                    jsxs('label', {
                      className: enabled ? 'tnac-rbac-pill active' : 'tnac-rbac-pill',
                      children: [
                        jsx('input', {type: 'checkbox', checked: enabled, onChange: e => setEnabled(e.target.checked)}),
                        t('Allow Web Console sign-in', 'Cho phép đăng nhập Web Console'),
                      ],
                    }),
                    enabled && ['super_admin', 'soc_viewer', 'custom'].map(key => jsx('button', {
                      type: 'button',
                      className: rolePreset === key ? '' : 'secondary',
                      onClick: () => applyPreset(key),
                      children: PRESETS[key].label,
                    }, key)),
                  ],
                }),
                !enabled
                  ? jsx('div', {
                      className: 'tnac-rbac-panel',
                      style: {fontSize: '13px', color: '#475569'},
                      children: t(
                        'Web Console access is disabled. This account can only sign in to network devices via TACACS+.',
                        'Quyền Web Console đang tắt. Tài khoản này chỉ dùng để SSH vào thiết bị mạng qua TACACS+.'
                      ),
                    })
                  : rolePreset === 'super_admin'
                    ? jsx('div', {
                        className: 'tnac-rbac-panel',
                        style: {background: 'var(--neu-success-bg)', borderColor: 'var(--neu-success-bdr)', color: 'var(--neu-success)', fontSize: '13px'},
                        children: t(
                          'Full Web UI Admin access across all modules, devices, logs, and settings.',
                          'Toàn quyền quản trị trên Web UI (tất cả tính năng, thiết bị, nhật ký và cấu hình).'
                        ),
                      })
                    : jsxs('div', {
                        className: 'tnac-rbac-grid',
                        children: [
                          jsxs('div', {
                            className: 'tnac-rbac-panel',
                            children: [
                              jsx('div', {className: 'tnac-rbac-panel-title', children: t('Feature Permissions', 'Quyền tính năng')}),
                              jsxs('div', {
                                className: 'tnac-rbac-row',
                                children: [
                                  jsx('span', {style: {fontWeight: 600}, children: t('Overview (Dashboard)', 'Tổng quan (Dashboard)')}),
                                  jsxs('label', {
                                    className: features.includes('overview.view') ? 'tnac-rbac-pill active' : 'tnac-rbac-pill',
                                    children: [
                                      jsx('input', {type: 'checkbox', checked: features.includes('overview.view'), onChange: () => toggleFeature('overview.view')}),
                                      t('View', 'Xem'),
                                    ],
                                  }),
                                ],
                              }),
                              ...[
                                ['network', t('Network Resources', 'Tài nguyên mạng')],
                                ['identity', t('Users & Identity', 'Người dùng & Nhóm')],
                                ['device_access', t('Device Access', 'Quyền thiết bị')],
                              ].map(([prefix, label]) => jsxs('div', {
                                className: 'tnac-rbac-row',
                                children: [
                                  jsx('span', {style: {fontWeight: 600}, children: label}),
                                  jsx('select', {
                                    'aria-label': label,
                                    value: levelOf(prefix),
                                    onChange: e => setModuleLevel(prefix, e.target.value),
                                    children: [
                                      jsx('option', {value: 'none', children: t('Hidden', 'Ẩn')}, 'none'),
                                      jsx('option', {value: 'view', children: t('View only', 'Chỉ xem')}, 'view'),
                                      jsx('option', {value: 'manage', children: t('View & Manage', 'Xem & Quản lý')}, 'manage'),
                                    ],
                                  }),
                                ],
                              }, prefix)),
                              jsxs('div', {
                                className: 'tnac-rbac-row',
                                style: {flexDirection: 'column', alignItems: 'stretch', gap: '6px'},
                                children: [
                                  jsx('span', {style: {fontWeight: 600}, children: t('Logging & Reports (View)', 'Nhật ký & Báo cáo (Chỉ xem)')}),
                                  jsx('div', {
                                    className: 'tnac-rbac-checks',
                                    children: [
                                      ['logs.aaa.view', t('AAA Logs', 'AAA Logs')],
                                      ['logs.syslog.view', t('Device Syslog', 'Device Syslog')],
                                      ['logs.audit.view', t('Audit Log', 'Audit Log')],
                                    ].map(([feat, label]) => jsxs('label', {
                                      className: features.includes(feat) ? 'tnac-rbac-pill active' : 'tnac-rbac-pill',
                                      children: [
                                        jsx('input', {type: 'checkbox', checked: features.includes(feat), onChange: () => toggleFeature(feat)}),
                                        label,
                                      ],
                                    }, feat)),
                                  }),
                                ],
                              }),
                            ],
                          }),
                          jsxs('div', {
                            className: 'tnac-rbac-panel',
                            children: [
                              jsx('div', {className: 'tnac-rbac-panel-title', children: t('Device Scope', 'Phạm vi thiết bị')}),
                              jsxs('div', {
                                className: 'tnac-rbac-tabs',
                                children: [
                                  jsx('button', {type: 'button', className: scopeMode === 'all' ? '' : 'secondary', onClick: () => setScopeMode('all'), children: t('All devices', 'Tất cả thiết bị')}),
                                  jsx('button', {type: 'button', className: scopeMode === 'scoped' ? '' : 'secondary', onClick: () => setScopeMode('scoped'), children: t('Restricted scope', 'Giới hạn thiết bị')}),
                                ],
                              }),
                              scopeMode === 'all'
                                ? jsx('div', {
                                    style: {background: 'var(--neu-surface-alt)', border: '1px solid var(--neu-line)', borderRadius: '10px', padding: '12px', fontSize: '12.5px', color: 'var(--neu-muted)'},
                                    children: t('Applies across all registered devices & logs.', 'Áp dụng trên toàn bộ thiết bị và nhật ký.'),
                                  })
                                : jsxs('div', {
                                    style: {display: 'grid', gap: '8px'},
                                    children: [
                                      jsxs('div', {
                                        className: 'tnac-rbac-tabs',
                                        children: [
                                          jsx('button', {type: 'button', className: scopeTab === 'groups' ? '' : 'secondary', onClick: () => setScopeTab('groups'), children: t(`Groups (${groupIds.length})`, `Group (${groupIds.length})`)}),
                                          jsx('button', {type: 'button', className: scopeTab === 'devices' ? '' : 'secondary', onClick: () => setScopeTab('devices'), children: t(`Devices (${deviceAddrs.length})`, `Thiết bị (${deviceAddrs.length})`)}),
                                        ],
                                      }),
                                      scopeTab === 'groups'
                                        ? jsxs('div', {
                                            style: {display: 'grid', gap: '6px'},
                                            children: [
                                              jsx('input', {value: groupQuery, onChange: e => setGroupQuery(e.target.value), placeholder: t('Filter groups...', 'Tìm group...'), style: {margin: 0, padding: '6px 9px', fontSize: '12px'}}),
                                              jsx('div', {
                                                className: 'tnac-rbac-list',
                                                children: filteredGroups.length
                                                  ? filteredGroups.map(g => jsxs('label', {children: [jsx('input', {type: 'checkbox', checked: groupIds.includes(g.id), onChange: () => toggleId(groupIds, setGroupIds, g.id)}), g.name]}, g.id))
                                                  : jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('No device groups', 'Chưa có group')}),
                                              }),
                                            ],
                                          })
                                        : jsxs('div', {
                                            style: {display: 'grid', gap: '6px'},
                                            children: [
                                              jsx('input', {value: deviceQuery, onChange: e => setDeviceQuery(e.target.value), placeholder: t('Filter name or IP...', 'Tìm tên hoặc IP...'), style: {margin: 0, padding: '6px 9px', fontSize: '12px'}}),
                                              jsx('div', {
                                                className: 'tnac-rbac-list',
                                                children: filteredDevices.length
                                                  ? filteredDevices.map(d => jsxs('label', {children: [jsx('input', {type: 'checkbox', checked: deviceAddrs.includes(d.address), onChange: () => toggleId(deviceAddrs, setDeviceAddrs, d.address)}), `${d.name} (${d.address})`]}, d.address))
                                                  : jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('No devices found', 'Không có thiết bị')}),
                                              }),
                                            ],
                                          }),
                                    ],
                                  }),
                            ],
                          }),
                        ],
                      }),
                err && jsx('p', {style: {color: '#b91c1c', margin: 0, fontSize: '12.5px'}, children: err}),
              ],
            }),
            jsxs('div', {
              className: 'tnac-rbac-footer',
              children: [
                jsx('span', {className: 'tnac-rbac-summary', children: enabled ? (PRESETS[rolePreset] || PRESETS.custom).label : t('SSH only (No Web access)', 'Chỉ SSH (Tắt Web)')}),
                jsxs('div', {
                  className: 'tnac-confirm-actions',
                  children: [
                    jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setOpen(false), children: t('Cancel', 'Hủy')}),
                    jsx('button', {type: 'submit', disabled: busy, children: busy ? t('Saving...', 'Đang lưu...') : t('Save', 'Lưu')}),
                  ],
                }),
              ],
            }),
          ],
        }),
      }),
    ],
  });
};


/* Neumorphism Light / Dark theme toggle (auto-mounts into topbar header) */
(function initTnacNeumorphismTheme() {
  if (typeof document === 'undefined') return;
  const KEY = 'tnac-theme';
  function apply(theme) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem(KEY, mode); } catch {}
    const btn = document.getElementById('tnac-theme-toggle-btn');
    if (btn) {
      btn.textContent = mode === 'dark' ? '☀ Light' : '☾ Dark';
      btn.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
    }
  }
  let saved = 'light';
  try { saved = localStorage.getItem(KEY) || 'light'; } catch {}
  apply(saved);

  function mountToggle() {
    if (document.getElementById('tnac-theme-toggle-btn')) return;
    const header = document.querySelector('header.app-header, header');
    if (!header) return;
    const target = header.querySelector('.account-menu')?.parentElement || header;
    const btn = document.createElement('button');
    btn.id = 'tnac-theme-toggle-btn';
    btn.type = 'button';
    btn.className = 'tnac-theme-toggle';
    btn.title = 'Toggle Light / Dark Neumorphism theme';
    btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
    });
    const anchor = target.querySelector('.account-menu');
    if (anchor) target.insertBefore(btn, anchor);
    else target.appendChild(btn);
    apply(document.documentElement.dataset.theme || saved);
  }

  let cleanupNeural = null;
  function mountLoginTopology() {
    const page = document.querySelector('main.login-page');
    if (!page) {
      if (cleanupNeural) { cleanupNeural(); cleanupNeural = null; }
      document.querySelectorAll('canvas.tnac-login-canvas').forEach(c => c.remove());
      return;
    }
    if (document.querySelector('canvas.tnac-login-canvas')) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'tnac-login-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    // Mount outside React #root on document.body so React login->dashboard unmount never collides
    document.body.insertBefore(canvas, document.body.firstChild);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const COLORS = ['79, 107, 237', '56, 200, 245']; // #4F6BED & #38C8F5
    let w = 0, h = 0, dpr = 1, rafId = 0, stopped = false;
    let nodes = [], pulses = [];
    const mouse = {x: -9999, y: -9999, active: false};
    const LINK_DIST = 148;
    const MOUSE_DIST = 185;

    function buildNodes() {
      const count = Math.max(42, Math.min(68, Math.round((w * h) / 25000)));
      nodes = Array.from({length: count}, (_, idx) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: 1.8 + Math.random() * 1.5,
        rgb: COLORS[idx % 2],
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.012,
      }));
      pulses = [];
    }

    function resize() {
      dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      w = globalThis.innerWidth || 1280;
      h = globalThis.innerHeight || 800;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!nodes.length) buildNodes();
      if (reducedMotion) drawFrame(0, false);
    }

    function drawFrame(now, step) {
      ctx.clearRect(0, 0, w, h);
      const isDark = document.documentElement.dataset.theme === 'dark';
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
              n.vx += (dx / Math.sqrt(d2)) * pull;
              n.vy += (dy / Math.sqrt(d2)) * pull;
            }
          }
          n.vx *= 0.992;
          n.vy *= 0.992;
          const spd = Math.hypot(n.vx, n.vy);
          if (spd < 0.08) {
            n.vx += (Math.random() - 0.5) * 0.03;
            n.vy += (Math.random() - 0.5) * 0.03;
          } else if (spd > 0.55) {
            n.vx = (n.vx / spd) * 0.55;
            n.vy = (n.vy / spd) * 0.55;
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
            ctx.strokeStyle = `rgba(${a.rgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            if (activeLinks.length < 48) activeLinks.push([a, b]);
          }
        }
      }

      // Travelling signal pulses along nearby links
      if (step && activeLinks.length && pulses.length < 5 && Math.random() < 0.04) {
        const [a, b] = activeLinks[Math.floor(Math.random() * activeLinks.length)];
        pulses.push({a, b, t: 0, speed: 0.008 + Math.random() * 0.009, rgb: a.rgb});
      }
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        if (step) p.t += p.speed;
        if (p.t >= 1) { pulses.splice(i, 1); continue; }
        const px = p.a.x + (p.b.x - p.a.x) * p.t;
        const py = p.a.y + (p.b.y - p.a.y) * p.t;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, 8);
        grad.addColorStop(0, `rgba(${p.rgb}, 0.65)`);
        grad.addColorStop(1, `rgba(${p.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${p.rgb}, 0.85)`;
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Breathing glow nodes
      for (const n of nodes) {
        const breath = 0.72 + 0.28 * Math.sin(now * n.speed + n.phase);
        const glowR = n.r * 3.4;
        const grad = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowR);
        grad.addColorStop(0, `rgba(${n.rgb}, ${(nodeAlphaScale * 0.55 * breath).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${n.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${n.rgb}, ${(nodeAlphaScale * breath).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function loop(now) {
      if (stopped || document.hidden) return;
      drawFrame(now * 0.1, true);
      rafId = globalThis.requestAnimationFrame(loop);
    }

    function onMove(e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; }
    function onLeave() { mouse.active = false; }
    function onVis() {
      if (stopped || reducedMotion) return;
      if (document.hidden) {
        if (rafId) { globalThis.cancelAnimationFrame(rafId); rafId = 0; }
      } else if (!rafId) {
        rafId = globalThis.requestAnimationFrame(loop);
      }
    }

    resize();
    globalThis.addEventListener('resize', resize);
    globalThis.addEventListener('pointermove', onMove, {passive: true});
    globalThis.addEventListener('pointerleave', onLeave, {passive: true});
    document.addEventListener('visibilitychange', onVis);

    if (reducedMotion) {
      drawFrame(0, false);
    } else {
      rafId = globalThis.requestAnimationFrame(loop);
    }

    cleanupNeural = () => {
      stopped = true;
      if (rafId) globalThis.cancelAnimationFrame(rafId);
      globalThis.removeEventListener('resize', resize);
      globalThis.removeEventListener('pointermove', onMove);
      globalThis.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
      canvas.remove();
    };
  }

  function mountLoginHero() {
    const art = document.querySelector('main.login-page .login-art');
    if (!art || art.querySelector('.tnac-hero-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'tnac-hero-wrap';
    wrap.innerHTML =
      '<div class="tnac-hero-emblem">' +
        '<svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true">' +
          '<path d="M108 24 H64 L48 12 H14 M108 52 H70 L54 64 H24" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" />' +
          '<circle cx="14" cy="12" r="3" fill="#4F6BED" fill-opacity="0.32" />' +
          '<circle cx="24" cy="64" r="3" fill="#38C8F5" fill-opacity="0.36" />' +
        '</svg>' +
        '<div class="tnac-hero-ring">' +
          '<div class="tnac-hero-disc">' +
            '<svg class="tnac-hero-shield" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
              '<defs>' +
                '<linearGradient id="tnacShieldGrad" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">' +
                  '<stop offset="0%" stop-color="#3B4FD8" />' +
                  '<stop offset="100%" stop-color="#0B8FD0" />' +
                '</linearGradient>' +
              '</defs>' +
              '<path d="M32 6 L52 14 V30 C52 44.5 43.4 53.6 32 58 C20.6 53.6 12 44.5 12 30 V14 L32 6 Z" stroke="url(#tnacShieldGrad)" stroke-width="2.6" stroke-linejoin="round" fill="none" />' +
              '<path d="M24 27 C24 22.6 27.6 19 32 19 C36.4 19 40 22.6 40 27" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<path d="M27.5 28 C27.5 25.5 29.5 23.5 32 23.5 C34.5 23.5 36.5 25.5 36.5 28" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<rect x="25" y="34" width="14" height="11" rx="2.5" stroke="url(#tnacShieldGrad)" stroke-width="2.1" fill="none" />' +
              '<path d="M28.5 34 V31.5 C28.5 29.6 30.1 28 32 28 C33.9 28 35.5 29.6 35.5 31.5 V34" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<circle cx="32" cy="39.5" r="1.4" fill="#0B8FD0" />' +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true">' +
          '<path d="M2 24 H46 L62 12 H96 M2 52 H40 L56 64 H86" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" />' +
          '<circle cx="96" cy="12" r="3" fill="#38C8F5" fill-opacity="0.36" />' +
          '<circle cx="86" cy="64" r="3" fill="#4F6BED" fill-opacity="0.32" />' +
        '</svg>' +
      '</div>' +
      '<h1 class="tnac-hero-wordmark">TNAC+</h1>' +
      '<div class="tnac-hero-divider" aria-hidden="true"></div>' +
      '<p class="tnac-hero-tagline">TACACS+ ADMINISTRATION</p>' +
      '<div class="tnac-hero-chips">' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authentication</span>' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authorization</span>' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Accounting</span>' +
      '</div>';
    art.appendChild(wrap);
  }

  const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

  function enhanceEnterpriseTables() {
    const isOverview = Boolean(document.querySelector('.aaa-dashboard'));

    document.querySelectorAll('.workspace table').forEach(table => {
      const thead = table.querySelector('thead');
      const tbody = table.querySelector('tbody');
      if (!thead || !tbody) return;
      const ths = Array.from(thead.querySelectorAll('th'));
      const rows = Array.from(tbody.querySelectorAll('tr')).filter(r => !r.querySelector('td[colspan]'));
      const card = table.closest('section.card, .card');
      const scrollWrap = table.closest('.table-scroll, .device-syslog-table');
      if (card && !isOverview) card.classList.add('tnac-list-card');

      // 1. Sortable column headers (skip Actions column)
      ths.forEach((th, idx) => {
        const label = (th.textContent || '').trim().toLowerCase();
        if (label === 'actions' || label === 'action' || label === 'details' || th.dataset.tnacSortBound) return;
        th.dataset.tnacSortBound = '1';
        th.classList.add('tnac-sortable');
        const icon = document.createElement('span');
        icon.className = 'tnac-sort-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '↕';
        th.appendChild(icon);
        th.addEventListener('click', () => {
          const nextDir = th.dataset.sortDir === 'asc' ? 'desc' : 'asc';
          ths.forEach(h => {
            delete h.dataset.sortDir;
            const ic = h.querySelector('.tnac-sort-icon');
            if (ic) ic.textContent = '↕';
          });
          th.dataset.sortDir = nextDir;
          icon.textContent = nextDir === 'asc' ? '↑' : '↓';
          const curRows = Array.from(tbody.querySelectorAll('tr'));
          curRows.sort((ra, rb) => {
            const ta = (ra.children[idx]?.textContent || '').trim();
            const tb = (rb.children[idx]?.textContent || '').trim();
            const cmp = ta.localeCompare(tb, undefined, {numeric: true, sensitivity: 'base'});
            return nextDir === 'asc' ? cmp : -cmp;
          });
          curRows.forEach(r => tbody.appendChild(r));
        });
      });

      // 2. Hover-reveal Copy icon on IPv4 cells
      rows.forEach(row => {
        Array.from(row.children).forEach(td => {
          if (td.dataset.tnacIpBound) return;
          const codeEl = td.querySelector('code');
          const raw = (codeEl ? codeEl.textContent : td.textContent || '').trim();
          if (!IPV4_RE.test(raw)) return;
          td.dataset.tnacIpBound = '1';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tnac-ip-copy';
          btn.title = 'Copy IP';
          btn.setAttribute('aria-label', 'Copy ' + raw);
          btn.textContent = '⧉';
          btn.addEventListener('click', e => {
            e.stopPropagation();
            if (navigator.clipboard) navigator.clipboard.writeText(raw).catch(() => {});
            btn.textContent = '✓';
            btn.classList.add('copied');
            setTimeout(() => { btn.textContent = '⧉'; btn.classList.remove('copied'); }, 1400);
          });
          td.appendChild(btn);
        });
      });

      // Helper to apply client-side KPI + quick search filter on this table
      const applyRowFilters = () => {
        if (!card) return;
        const activeKpi = card.dataset.tnacKpiFilter || 'all';
        const q = (card.dataset.tnacQuickSearch || '').trim().toLowerCase();
        let shown = 0;
        Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
          if (tr.querySelector('td[colspan]')) return;
          const txt = (tr.textContent || '').toLowerCase();
          let ok = true;
          if (activeKpi === 'enabled') ok = /\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt) && !/\bdisabled\b|\blocked\b/.test(txt);
          else if (activeKpi === 'disabled') ok = /\bdisabled\b|\binactive\b/.test(txt);
          else if (activeKpi === 'nokey') ok = /\bno key\b|\bchallenge\b|\bpending\b/.test(txt);
          else if (activeKpi === 'locked') ok = /\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt);
          if (ok && q) ok = txt.includes(q);
          tr.hidden = !ok;
          if (ok) shown++;
        });
        const footerSpan = card.querySelector('.tnac-table-footer > span');
        if (footerSpan) footerSpan.textContent = `Showing ${shown ? 1 : 0}–${shown} of ${rows.length}`;
      };

      // 3. Unified Clickable KPI Summary Strip + Density Switch (on non-overview list cards)
      if (card && !isOverview && scrollWrap && rows.length > 0) {
        // Compute live status counts from rows
        let cEnabled = 0, cDisabled = 0, cNoKey = 0, cLocked = 0;
        rows.forEach(tr => {
          const txt = (tr.textContent || '').toLowerCase();
          if (/\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt)) cLocked++;
          else if (/\bno key\b|\bchallenge\b/.test(txt)) cNoKey++;
          else if (/\bdisabled\b|\binactive\b/.test(txt)) cDisabled++;
          else if (/\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt)) cEnabled++;
        });
        const sig = `${rows.length}:${cEnabled}:${cDisabled}:${cNoKey}:${cLocked}`;
        let bar = card.querySelector(':scope > .tnac-unified-bar');
        if (!bar) {
          bar = document.createElement('div');
          bar.className = 'tnac-unified-bar';
          const anchor = card.querySelector('.list-toolbar, .log-filters, .device-syslog-filters') || scrollWrap;
          card.insertBefore(bar, anchor);
        }
        if (bar.dataset.tnacSig !== sig) {
          bar.dataset.tnacSig = sig;
          bar.replaceChildren();

          // Left: Clickable KPI chips
          const kpiWrap = document.createElement('div');
          kpiWrap.className = 'tnac-kpi-strip';
          const chips = [
            {key: 'all', label: 'Total', count: rows.length, dot: 'muted'},
            ...(cEnabled > 0 ? [{key: 'enabled', label: 'Active', count: cEnabled, dot: 'good'}] : []),
            ...(cDisabled > 0 ? [{key: 'disabled', label: 'Disabled', count: cDisabled, dot: 'muted'}] : []),
            ...(cNoKey > 0 ? [{key: 'nokey', label: 'Attention', count: cNoKey, dot: 'warn'}] : []),
            ...(cLocked > 0 ? [{key: 'locked', label: 'Locked / Fail', count: cLocked, dot: 'bad'}] : []),
          ];
          const curKpi = card.dataset.tnacKpiFilter || 'all';
          chips.forEach(ch => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'secondary tnac-kpi-chip' + (curKpi === ch.key ? ' is-active' : '');
            btn.setAttribute('aria-pressed', curKpi === ch.key ? 'true' : 'false');
            const dot = document.createElement('span');
            dot.className = `tnac-kpi-dot dot-${ch.dot}`;
            const lbl = document.createElement('span');
            lbl.className = 'tnac-kpi-lbl';
            lbl.textContent = ch.label;
            const num = document.createElement('strong');
            num.className = 'tnac-kpi-num';
            num.textContent = String(ch.count);
            btn.append(dot, lbl, num);
            btn.addEventListener('click', () => {
              card.dataset.tnacKpiFilter = ch.key;
              kpiWrap.querySelectorAll('.tnac-kpi-chip').forEach(b => {
                b.classList.remove('is-active');
                b.setAttribute('aria-pressed', 'false');
              });
              btn.classList.add('is-active');
              btn.setAttribute('aria-pressed', 'true');
              applyRowFilters();
            });
            kpiWrap.appendChild(btn);
          });
          bar.appendChild(kpiWrap);

          // Right: Quick search (only if card doesn't already have its own search/filter form)
          const hasNativeSearch = Boolean(card.querySelector('form input, input[type="search"], .list-toolbar input, .log-filters input, .device-syslog-filters input'));
          if (!hasNativeSearch && rows.length >= 2) {
            const rightWrap = document.createElement('div');
            rightWrap.className = 'tnac-unified-right';
            const qInput = document.createElement('input');
            qInput.type = 'search';
            qInput.className = 'tnac-quick-search';
            qInput.placeholder = 'Quick filter…';
            qInput.value = card.dataset.tnacQuickSearch || '';
            qInput.setAttribute('aria-label', 'Quick filter rows');
            qInput.addEventListener('input', () => {
              card.dataset.tnacQuickSearch = qInput.value;
              applyRowFilters();
            });
            rightWrap.appendChild(qInput);
            bar.appendChild(rightWrap);
          }
        }
      }

      // 4. Clean table footer (only when the card does not already have built-in pagination)
      const hasBuiltInPager = Boolean(
        card && (card.querySelector('.table-pagination, .pagination, .log-pagination, [aria-label*="Pagination" i], select[aria-label*="page" i]') || /per page|mỗi trang/i.test(card.textContent || ''))
      );
      if (scrollWrap && rows.length > 0 && !hasBuiltInPager) {
        let footer = scrollWrap.nextElementSibling;
        if (!footer || !footer.classList.contains('tnac-table-footer')) {
          footer = document.createElement('div');
          footer.className = 'tnac-table-footer';
          scrollWrap.parentNode.insertBefore(footer, scrollWrap.nextSibling);
        }
        const countText = `Showing 1–${rows.length} of ${rows.length}`;
        if (footer.dataset.tnacCount !== String(rows.length)) {
          footer.dataset.tnacCount = String(rows.length);
          const span = document.createElement('span');
          span.textContent = countText;
          footer.replaceChildren(span);
        }
      } else if (scrollWrap && scrollWrap.nextElementSibling?.classList.contains('tnac-table-footer')) {
        scrollWrap.nextElementSibling.remove();
      }
    });
  }

  function mountSidebarFooter(sysMeta) {
    const sidebar = document.querySelector('aside.sidebar');
    if (!sidebar) return;
    let foot = sidebar.querySelector('.tnac-sidebar-footer');
    if (!foot) {
      foot = document.createElement('div');
      foot.className = 'tnac-sidebar-footer';
      sidebar.appendChild(foot);
    }
    const verText = sysMeta || foot.dataset.ver || 'TNAC+ · Healthy';
    if (sysMeta) foot.dataset.ver = sysMeta;
    if (foot.dataset.rendered !== verText) {
      foot.dataset.rendered = verText;
      const st = document.createElement('span');
      st.className = 'tnac-sidebar-status';
      st.textContent = 'System Online';
      const vr = document.createElement('span');
      vr.style.fontFamily = 'ui-monospace,monospace';
      vr.style.fontSize = '11px';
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
      try { mountToggle(); } catch {}
      try { document.getElementById('tnac-global-search-wrap')?.remove(); } catch {}
      try { mountLoginTopology(); } catch {}
      try { mountLoginHero(); } catch {}
      try { mountSidebarFooter(); } catch {}
      try { enhanceEnterpriseTables(); } catch {}
    } finally {
      if (domObs && document.body) {
        domObs.observe(document.body, {childList: true, subtree: true});
      }
    }
  }

  function scheduleMountAll() {
    if (mountScheduled) return;
    mountScheduled = true;
    globalThis.requestAnimationFrame(runMountAll);
  }

  domObs = new MutationObserver(scheduleMountAll);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runMountAll);
  } else {
    runMountAll();
  }
})();


/* ==========================================================================
   TNAC+ Redesigned Alerts Panel (Neumorphism Soft UI)
   ========================================================================== */
globalThis.TnacAlertsPanel = function TnacAlertsPanel({hooks, jsx, jsxs, t}) {
  const {useEffect, useState} = hooks;
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [webhook, setWebhook] = useState('');
  const [replaceHook, setReplaceHook] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toast, setToast] = useState(null);
  const [refreshedAt, setRefreshedAt] = useState('');

  const EVENT_GROUPS = [
    {
      key: 'infra',
      label: t('Infrastructure'),
      items: [
        {id: 'services', title: t('Service and endpoint failures'), desc: t('Alert when TACACS+, Web Admin, Proxy, or PostgreSQL fails health checks.'), sensitive: false},
        {id: 'resources', title: t('Resource thresholds'), desc: t('Alert when host CPU, memory, or Docker storage stays above configured limits.'), sensitive: false},
      ],
    },
    {
      key: 'security',
      label: t('Security'),
      items: [
        {id: 'authentication_failures', title: t('Authentication failure bursts'), desc: t('Alert when failed TACACS+ sign-ins cross the 5-minute threshold.'), sensitive: true},
        {id: 'locked_accounts', title: t('Account lock and unlock'), desc: t('Notify immediately when an account is locked or unlocked.'), sensitive: true},
      ],
    },
    {
      key: 'activity',
      label: t('Activity'),
      items: [
        {id: 'successful_logins', title: t('Successful device authentication'), desc: t('Notify on successful SSH/TACACS+ sign-ins to registered devices.'), sensitive: true},
        {id: 'command_accounting', title: t('Recorded device commands'), desc: t('Forward redacted command accounting sent by switches.'), sensitive: true},
        {id: 'aaa_activity', title: t('Other recorded AAA activity'), desc: t('Session start/stop and authorization outcomes.'), sensitive: true},
        {id: 'web_activity', title: t('Audited Web actions'), desc: t('Web administration logins and configuration changes.'), sensitive: true},
      ],
    },
  ];
  const ALL_EVENT_IDS = EVENT_GROUPS.flatMap(g => g.items.map(i => i.id));

  function relTime(iso) {
    if (!iso) return t('Never');
    const ms = Date.now() - Date.parse(iso);
    if (!Number.isFinite(ms) || ms < 0) return iso;
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  async function loadAlerts() {
    try {
      const r = await fetch('/api/alerts', {cache: 'no-store'});
      if (!r.ok) throw Error();
      const d = await r.json();
      setSaved(d);
      setDraft({
        enabled: !!d.enabled,
        name: d.name || 'TNAC+',
        events: [...(d.events || [])],
        cpu_percent: d.cpu_percent ?? 90,
        memory_percent: d.memory_percent ?? 90,
        disk_percent: d.disk_percent ?? 85,
        resource_seconds: d.resource_seconds ?? 300,
        failure_threshold: d.failure_threshold ?? 10,
        repeat_minutes: Math.max(1, Math.round((d.repeat_seconds ?? 1800) / 60)),
      });
      setWebhook('');
      setReplaceHook(!d.webhook_configured);
      setRefreshedAt(new Date().toTimeString().slice(0, 5));
    } catch {
      setToast({text: t('Unable to load alert settings.'), error: true});
    }
  }

  useEffect(() => { loadAlerts(); }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  function isDirty() {
    if (!saved || !draft) return false;
    if (webhook.trim()) return true;
    const savedEv = [...(saved.events || [])].sort().join(',');
    const draftEv = [...(draft.events || [])].sort().join(',');
    return (
      Boolean(saved.enabled) !== Boolean(draft.enabled) ||
      (saved.name || 'TNAC+') !== draft.name ||
      savedEv !== draftEv ||
      Number(saved.cpu_percent) !== Number(draft.cpu_percent) ||
      Number(saved.memory_percent) !== Number(draft.memory_percent) ||
      Number(saved.disk_percent) !== Number(draft.disk_percent) ||
      Number(saved.resource_seconds) !== Number(draft.resource_seconds) ||
      Number(saved.failure_threshold) !== Number(draft.failure_threshold) ||
      Math.max(1, Math.round((saved.repeat_seconds ?? 1800) / 60)) !== Number(draft.repeat_minutes)
    );
  }

  function validateErrors() {
    if (!draft) return {};
    const errs = {};
    for (const [k, label] of [['cpu_percent', 'CPU'], ['memory_percent', 'Memory'], ['disk_percent', 'Docker storage']]) {
      const v = Number(draft[k]);
      if (!Number.isInteger(v) || v < 1 || v > 100) errs[k] = `${label}: 1–100%`;
    }
    if (!Number.isInteger(Number(draft.resource_seconds)) || Number(draft.resource_seconds) < 60) errs.resource_seconds = 'Min 60s';
    if (!Number.isInteger(Number(draft.failure_threshold)) || Number(draft.failure_threshold) < 1) errs.failure_threshold = 'Min 1';
    if (!Number.isInteger(Number(draft.repeat_minutes)) || Number(draft.repeat_minutes) < 1) errs.repeat_minutes = 'Min 1 min';
    return errs;
  }

  async function csrf() {
    const r = await fetch('/api/session', {cache: 'no-store'});
    if (!r.ok) throw Error();
    return (await r.json()).csrf_token;
  }

  async function handleSave() {
    const errs = validateErrors();
    if (Object.keys(errs).length) {
      setToast({text: t('Check threshold values before saving.'), error: true});
      return;
    }
    setBusy(true);
    try {
      const token = await csrf();
      const body = {
        enabled: !!draft.enabled,
        name: draft.name.trim() || 'TNAC+',
        events: draft.events,
        cpu_percent: Number(draft.cpu_percent),
        memory_percent: Number(draft.memory_percent),
        disk_percent: Number(draft.disk_percent),
        resource_seconds: Number(draft.resource_seconds),
        failure_threshold: Number(draft.failure_threshold),
        repeat_seconds: Number(draft.repeat_minutes) * 60,
      };
      if (webhook.trim()) body.webhook_url = webhook.trim();
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error();
      await loadAlerts();
      setToast({text: t('Alert settings saved.'), error: false});
    } catch {
      setToast({text: t('Unable to save alert settings. Check webhook URL and values.'), error: true});
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    try {
      const token = await csrf();
      const res = await fetch('/api/alerts/test', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
        body: '{}',
      });
      if (!res.ok) throw Error();
      setToast({text: t('Test alert queued for delivery.'), error: false});
      setTimeout(loadAlerts, 1500);
    } catch {
      setToast({text: t('Test alert failed or cooldown active.'), error: true});
    } finally {
      setTesting(false);
    }
  }

  function discard() {
    if (!saved) return;
    setDraft({
      enabled: !!saved.enabled,
      name: saved.name || 'TNAC+',
      events: [...(saved.events || [])],
      cpu_percent: saved.cpu_percent ?? 90,
      memory_percent: saved.memory_percent ?? 90,
      disk_percent: saved.disk_percent ?? 85,
      resource_seconds: saved.resource_seconds ?? 300,
      failure_threshold: saved.failure_threshold ?? 10,
      repeat_minutes: Math.max(1, Math.round((saved.repeat_seconds ?? 1800) / 60)),
    });
    setWebhook('');
    setReplaceHook(!saved.webhook_configured);
  }

  function renderSwitch(checked, onToggle, label, disabled) {
    return jsx('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': checked ? 'true' : 'false',
      'aria-label': label,
      className: 'tnac-switch-btn',
      disabled,
      onClick: onToggle,
      children: jsx('span', {className: 'tnac-switch-track', children: jsx('span', {className: 'tnac-switch-knob'})}),
    });
  }

  if (!draft || !saved) {
    return jsx('section', {className: 'card', children: jsx('p', {className: 'hint', children: t('Loading…')})});
  }

  const dirty = isDirty();
  const errs = validateErrors();
  const hasErr = Object.keys(errs).length > 0;
  const enabledCount = draft.events.filter(id => ALL_EVENT_IDS.includes(id)).length;
  const deliveryOk = !saved.last_error;

  return jsxs('div', {
    className: 'tnac-alerts-wrap',
    children: [
      toast && jsx('p', {
        className: toast.error ? 'tnac-toast error' : 'tnac-toast',
        role: 'status',
        onClick: () => setToast(null),
        children: toast.text,
      }),
      // 1. Page Header Action Bar
      jsxs('div', {
        className: 'tnac-alerts-head',
        children: [
          jsx('p', {className: 'hint', style: {margin: 0}, children: t('Send TNAC+ events to Slack or Mattermost.')}),
          jsxs('div', {
            className: 'tnac-alerts-head-actions',
            children: [
              jsxs('div', {
                style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                children: [
                  jsx('span', {style: {fontSize: '13px', fontWeight: 600, color: 'var(--neu-ink)'}, children: t('Alerts enabled')}),
                  renderSwitch(draft.enabled, () => setDraft({...draft, enabled: !draft.enabled}), t('Alerts enabled'), busy),
                ],
              }),
              jsx('button', {
                type: 'button',
                className: 'secondary',
                disabled: busy || testing || !saved.webhook_configured,
                onClick: handleTest,
                children: testing ? t('Sending…') : t('Send test alert'),
              }),
              jsx('button', {
                type: 'button',
                disabled: busy || !dirty || hasErr,
                onClick: handleSave,
                children: [
                  dirty && jsx('span', {className: 'tnac-dirty-dot', 'aria-hidden': 'true'}),
                  busy ? t('Saving…') : t('Save changes'),
                ],
              }),
            ],
          }),
        ],
      }),

      // 2. Delivery Status Strip
      jsxs('section', {
        className: 'tnac-delivery-card',
        children: [
          jsxs('div', {
            className: 'tnac-delivery-top',
            children: [
              jsx('span', {style: {fontWeight: 700, color: 'var(--neu-ink)'}, children: t('Delivery status')}),
              jsxs('div', {
                style: {display: 'inline-flex', alignItems: 'center', gap: '10px'},
                children: [
                  jsx('span', {style: {fontFamily: 'ui-monospace,monospace'}, children: `Auto-updated ${refreshedAt}`}),
                  jsx('button', {
                    type: 'button',
                    className: 'secondary',
                    style: {padding: '4px 9px', minHeight: '28px', fontSize: '13px'},
                    title: t('Refresh'),
                    'aria-label': t('Refresh'),
                    onClick: loadAlerts,
                    children: '↻',
                  }),
                ],
              }),
            ],
          }),
          jsxs('div', {
            className: 'tnac-delivery-grid',
            children: [
              jsxs('div', {
                className: 'tnac-delivery-stat',
                children: [
                  jsx('span', {className: 'tnac-delivery-label', children: t('Delivery')}),
                  jsxs('span', {
                    className: 'tnac-delivery-val',
                    title: saved.last_error || '',
                    children: [
                      jsx('span', {className: deliveryOk ? 'tnac-dot ok' : 'tnac-dot bad'}),
                      deliveryOk ? t('Healthy') : t('Error'),
                    ],
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-delivery-stat',
                children: [
                  jsx('span', {className: 'tnac-delivery-label', children: t('Last delivery')}),
                  jsx('span', {
                    className: 'tnac-delivery-val',
                    title: saved.last_success || '',
                    children: relTime(saved.last_success),
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-delivery-stat',
                children: [
                  jsx('span', {className: 'tnac-delivery-label', children: t('Queued alerts')}),
                  jsx('span', {
                    className: 'tnac-delivery-val',
                    style: (saved.pending || 0) > 0 ? {color: 'var(--neu-warn)'} : {},
                    children: String(saved.pending ?? 0),
                  }),
                ],
              }),
              jsxs('div', {
                className: 'tnac-delivery-stat',
                children: [
                  jsx('span', {className: 'tnac-delivery-label', children: t('Last monitor / activity check')}),
                  jsx('span', {
                    className: 'tnac-delivery-val',
                    title: saved.last_activity_check || saved.last_checked || '',
                    children: relTime(saved.last_activity_check || saved.last_checked),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),

      // 3. Two-Column Configuration Grid
      jsxs('div', {
        className: draft.enabled ? 'tnac-alerts-grid' : 'tnac-alerts-grid dimmed',
        children: [
          // Left Column: Destination + Events
          jsxs('div', {
            className: 'tnac-alerts-col',
            children: [
              // Card A: Destination (compact 1-row grid)
              jsxs('section', {
                className: 'tnac-alerts-card',
                children: [
                  jsx('div', {className: 'tnac-alerts-card-head', children: jsx('h3', {children: t('Destination')})}),
                  jsxs('div', {
                    className: 'tnac-dest-row',
                    children: [
                      jsxs('div', {
                        className: 'tnac-alerts-field',
                        children: [
                          jsx('label', {htmlFor: 'tnac-alert-name', children: t('Installation name')}),
                          jsx('input', {
                            id: 'tnac-alert-name',
                            value: draft.name,
                            onChange: e => setDraft({...draft, name: e.target.value}),
                            placeholder: 'TNAC+',
                          }),
                        ],
                      }),
                      jsxs('div', {
                        className: 'tnac-alerts-field',
                        children: [
                          jsx('label', {htmlFor: 'tnac-alert-hook', children: t('Webhook URL (Slack / Mattermost)')}),
                          saved.webhook_configured && !replaceHook
                            ? jsxs('div', {
                                className: 'tnac-webhook-row',
                                children: [
                                  jsx('div', {className: 'tnac-webhook-saved', children: '🔒 Saved · ••••••••••••••••'}),
                                  jsx('button', {type: 'button', className: 'secondary', style: {padding: '5px 10px', fontSize: '12px'}, onClick: () => setReplaceHook(true), children: t('Replace')}),
                                  jsx('button', {type: 'button', className: 'secondary', style: {padding: '5px 10px', fontSize: '12px'}, disabled: testing, onClick: handleTest, children: t('Test')}),
                                ],
                              })
                            : jsxs('div', {
                                className: 'tnac-webhook-row',
                                children: [
                                  jsx('input', {
                                    id: 'tnac-alert-hook',
                                    type: 'password',
                                    value: webhook,
                                    onChange: e => setWebhook(e.target.value),
                                    placeholder: 'https://hooks.slack.com/services/...',
                                    style: {flex: 1, fontFamily: 'ui-monospace,monospace'},
                                    autoComplete: 'off',
                                  }),
                                  saved.webhook_configured && jsx('button', {
                                    type: 'button',
                                    className: 'secondary',
                                    style: {padding: '5px 10px', fontSize: '12px'},
                                    onClick: () => { setWebhook(''); setReplaceHook(false); },
                                    children: t('Cancel'),
                                  }),
                                ],
                              }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),

              // Card B: Events to notify
              jsxs('section', {
                className: 'tnac-alerts-card',
                children: [
                  jsxs('div', {
                    className: 'tnac-alerts-card-head',
                    children: [
                      jsx('h3', {children: t('Events to notify')}),
                      jsx('span', {
                        style: {fontSize: '12px', fontWeight: 600, color: 'var(--neu-accent)'},
                        children: `${enabledCount} of ${ALL_EVENT_IDS.length} enabled`,
                      }),
                    ],
                  }),
                  ...EVENT_GROUPS.map(group => {
                    const ids = group.items.map(i => i.id);
                    const allOn = ids.every(id => draft.events.includes(id));
                    function toggleGroup() {
                      const next = allOn
                        ? draft.events.filter(id => !ids.includes(id))
                        : Array.from(new Set([...draft.events, ...ids]));
                      setDraft({...draft, events: next});
                    }
                    return jsxs('div', {
                      className: 'tnac-ev-group',
                      children: [
                        jsxs('div', {
                          className: 'tnac-ev-group-head',
                          children: [
                            jsx('span', {children: group.label}),
                            renderSwitch(allOn, toggleGroup, `Toggle all ${group.label}`, busy),
                          ],
                        }),
                        ...group.items.map(item => {
                          const on = draft.events.includes(item.id);
                          return jsxs('div', {
                            className: 'tnac-ev-row',
                            title: item.desc,
                            children: [
                              jsx('div', {
                                className: 'tnac-ev-title',
                                children: item.title,
                              }),
                              renderSwitch(
                                on,
                                () => {
                                  const next = on ? draft.events.filter(x => x !== item.id) : [...draft.events, item.id];
                                  setDraft({...draft, events: next});
                                },
                                item.title,
                                busy
                              ),
                            ],
                          }, item.id);
                        }),
                      ],
                    }, group.key);
                  }),
                ],
              }),
            ],
          }),

          // Right Column: Thresholds + Good to know
          jsxs('div', {
            className: 'tnac-alerts-col',
            children: [
              // Card C: Thresholds (2x3 grid with inline units)
              jsxs('section', {
                className: 'tnac-alerts-card',
                children: [
                  jsx('div', {className: 'tnac-alerts-card-head', children: jsx('h3', {children: t('Thresholds')})}),
                  jsxs('div', {
                    className: 'tnac-thresh-grid',
                    children: [
                      ...[
                        ['cpu_percent', t('CPU limit'), '%', 1, 100, t('Alert when CPU stays above this.')],
                        ['memory_percent', t('Memory limit'), '%', 1, 100, t('Alert when RAM stays above this.')],
                        ['disk_percent', t('Docker storage'), '%', 1, 100, t('Alert when disk usage exceeds this.')],
                        ['resource_seconds', t('Duration'), 's', 60, 3600, t('Sustained seconds before alerting.')],
                        ['failure_threshold', t('Failed auths (5m)'), 'cnt', 1, 1000, t('Failures in 5 minutes to trigger burst.')],
                        ['repeat_minutes', t('Reminder interval'), 'min', 1, 1440, `${Number(draft.repeat_minutes || 30) * 60}s between repeats.`],
                      ].map(([key, label, unit, min, max, helper]) => jsxs('div', {
                        className: 'tnac-alerts-field',
                        children: [
                          jsx('label', {htmlFor: `tnac-${key}`, children: label}),
                          jsxs('div', {
                            className: 'tnac-suffix-wrap',
                            children: [
                              jsx('input', {
                                id: `tnac-${key}`,
                                type: 'number',
                                min,
                                max,
                                value: draft[key],
                                onChange: e => setDraft({...draft, [key]: e.target.value === '' ? '' : Number(e.target.value)}),
                              }),
                              jsx('span', {className: 'tnac-suffix-unit', children: unit}),
                            ],
                          }),
                          errs[key]
                            ? jsx('span', {className: 'tnac-inline-err', children: errs[key]})
                            : jsx('p', {className: 'tnac-alerts-helper', children: helper}),
                        ],
                      }, key)),
                    ],
                  }),
                ],
              }),

              // Amber baseline reset callout (only when dirty)
              dirty && jsx('div', {
                className: 'tnac-reset-callout',
                children: '⚠ Saving alert settings resets the active monitoring baseline.',
              }),

              // Card D: Good to know (collapsed by default)
              jsx('section', {
                className: 'tnac-alerts-card',
                children: jsxs('details', {
                  className: 'tnac-info-details',
                  children: [
                    jsxs('summary', {children: [jsx('span', {children: 'ℹ Good to know'}), jsx('span', {style: {fontSize: '12px', color: 'var(--neu-muted)'}, children: '▾'})]}),
                    jsxs('ul', {
                      children: [
                        jsx('li', {children: t('Security and activity alerts include usernames and device IP addresses.')}),
                        jsx('li', {children: t('Recorded commands are redacted before delivery and require command accounting on the device.')}),
                        jsx('li', {children: t('Service failures require two consecutive failed checks; saving settings resets the monitoring baseline.')}),
                      ],
                    }),
                  ],
                }),
              }),
            ],
          }),
        ],
      }),

      // Floating Sticky Unsaved-Changes Bar
      dirty && jsxs('div', {
        className: 'tnac-sticky-save',
        role: 'region',
        'aria-label': 'Unsaved changes',
        children: [
          jsx('span', {children: 'You have unsaved changes'}),
          jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: discard, children: t('Discard')}),
          jsx('button', {type: 'button', disabled: busy || hasErr, onClick: handleSave, children: busy ? t('Saving…') : t('Save')}),
        ],
      }),
    ],
  });
};


/* ==========================================================================
   TNAC+ Sidebar Sub-Menu Enhancer
   - No initial animation on page load (active group starts expanded immediately)
   - Applies .is-animating (overflow:hidden + will-change) ONLY during 260ms slide
   - Collapsed-sidebar flyout panel (150ms fade, positioned beside icon, Esc closes)
   - Keyboard navigation (ArrowDown/ArrowUp across visible items, Esc closes flyout)
   ========================================================================== */
(function initSidebarSubmenuEnhancer() {
  if (typeof window === 'undefined' || window.__tnacSidebarInit) return;
  window.__tnacSidebarInit = true;

  const animTimers = new WeakMap();

  function markAnimating(el) {
    if (!el || !el.classList) return;
    el.classList.add('is-animating');
    const prev = animTimers.get(el);
    if (prev) window.clearTimeout(prev);
    const cleanup = () => {
      el.classList.remove('is-animating');
      el.removeEventListener('transitionend', onEnd);
      animTimers.delete(el);
    };
    const onEnd = e => {
      if (e.target === el && e.propertyName === 'grid-template-rows') cleanup();
    };
    el.addEventListener('transitionend', onEnd);
    animTimers.set(el, window.setTimeout(cleanup, 300));
  }

  function closeAllFlyouts(returnFocusBtn) {
    document.querySelectorAll('.nav-children[data-flyout="true"]').forEach(el => {
      el.removeAttribute('data-flyout');
      el.querySelectorAll('.nav-child').forEach(a => a.setAttribute('tabindex', '-1'));
      const btn = el.closest('.nav-group')?.querySelector('.nav-item');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
    if (returnFocusBtn && typeof returnFocusBtn.focus === 'function') {
      returnFocusBtn.focus();
    }
  }

  function openFlyout(group) {
    const children = group?.querySelector('.nav-children');
    const btn = group?.querySelector('.nav-item');
    if (!children || !btn) return;
    const wasOpen = children.getAttribute('data-flyout') === 'true';
    closeAllFlyouts();
    if (wasOpen) return;
    children.setAttribute('data-flyout', 'true');
    btn.setAttribute('aria-expanded', 'true');
    children.querySelectorAll('.nav-child').forEach(a => a.setAttribute('tabindex', '0'));
  }

  function bindNav(nav) {
    if (!nav || nav.dataset.tnacEnhanced === '1') return;
    nav.dataset.tnacEnhanced = '1';

    // Enable transitions only after initial layout paint so active group loads without animating
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        nav.classList.add('tnac-nav-ready');
      });
    });

    // Observe data-open toggles to apply .is-animating only while transitioning
    const attrObs = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'data-open' && m.target.classList?.contains('nav-children')) {
          if (nav.classList.contains('tnac-nav-ready')) {
            markAnimating(m.target);
          }
        }
      }
    });
    attrObs.observe(nav, {attributes: true, subtree: true, attributeFilter: ['data-open']});

    // Collapsed sidebar flyout click & hover handling
    nav.addEventListener('click', e => {
      const workspace = nav.closest('.workspace');
      const isCollapsed = workspace?.classList.contains('menu-collapsed') || document.querySelector('.menu-collapsed')?.contains(nav);
      const itemBtn = e.target.closest('.nav-item');
      if (isCollapsed && itemBtn) {
        const group = itemBtn.closest('.nav-group');
        if (group?.querySelector('.nav-children')) {
          e.preventDefault();
          openFlyout(group);
        }
        return;
      }
      if (e.target.closest('.nav-child')) {
        closeAllFlyouts();
      }
    });

    // Keyboard navigation: ArrowDown / ArrowUp / Escape
    nav.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const openFly = nav.querySelector('.nav-children[data-flyout="true"]');
        if (openFly) {
          e.preventDefault();
          const btn = openFly.closest('.nav-group')?.querySelector('.nav-item');
          closeAllFlyouts(btn);
        }
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const focusables = Array.from(nav.querySelectorAll('.nav-item, .nav-child')).filter(el => {
        if (el.classList.contains('nav-item')) return true;
        const wrap = el.closest('.nav-children');
        return wrap && (wrap.getAttribute('data-open') === 'true' || wrap.getAttribute('data-flyout') === 'true');
      });
      if (!focusables.length) return;
      const curIdx = focusables.indexOf(document.activeElement);
      if (curIdx === -1) return;
      e.preventDefault();
      const nextIdx = e.key === 'ArrowDown'
        ? (curIdx + 1) % focusables.length
        : (curIdx - 1 + focusables.length) % focusables.length;
      focusables[nextIdx].focus();
    });
  }

  document.addEventListener('pointerdown', e => {
    const nav = document.getElementById('workspace-navigation');
    if (nav && !nav.contains(e.target)) closeAllFlyouts();
  });

  let navCheckScheduled = false;
  const rootObs = new MutationObserver(() => {
    if (navCheckScheduled) return;
    navCheckScheduled = true;
    window.requestAnimationFrame(() => {
      navCheckScheduled = false;
      const nav = document.getElementById('workspace-navigation');
      if (nav && nav.dataset.tnacEnhanced !== '1') bindNav(nav);
    });
  });

  function start() {
    const nav = document.getElementById('workspace-navigation');
    if (nav) bindNav(nav);
    rootObs.observe(document.body, {childList: true, subtree: true});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();


/* ==========================================================================
   TNAC+ Line-Free Neumorphism Overview Dashboard
   Zero gridlines, zero dividers, zero borders. Structure purely via spacing,
   soft tonal surfaces, and depth (#E6EAF2 light / #1E2330 dark, #4F6BED).
   ========================================================================== */
window.TnacOverviewDashboard = function TnacOverviewDashboard({
  data,
  deployment,
  error,
  busy,
  navigate,
  hooks,
  jsx,
  jsxs,
  Fragment,
  t,
  language,
  formatTime,
}) {
  const {useState, useEffect, useMemo} = hooks;
  const [win, setWin] = useState('24h'); // '24h' | '7d' | '30d'
  const [winCache, setWinCache] = useState({});
  const [hoverKey, setHoverKey] = useState(null);
  const countProg = 1;

  // Fetch matching window data (7d / 30d) so Top Failed Auth & 30d chart stay 100% in sync
  useEffect(() => {
    if (win === '24h') return;
    let alive = true;
    fetch(`/api/dashboard?window=${encodeURIComponent(win)}`, {credentials: 'same-origin', cache: 'no-store'})
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (alive && json) setWinCache(prev => ({...prev, [win]: json}));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [win, data?.observed_at]);

  const activeData = win === '24h' ? data : (winCache[win] || data);

  const numFmt = useMemo(() => new Intl.NumberFormat(language || 'en-US'), [language]);

  // Build consistent time-series buckets for 24h / 7d / 30d
  const series = useMemo(() => {
    const base = new Date(data?.observed_at ?? Date.now());
    base.setUTCMinutes(0, 0, 0);

    // 24h -> 12 two-hour rounded bars so wide 24-32px bars look super clean!
    const h24 = Array.from({length: 24}, (_, idx) => {
      const dt = new Date(base.getTime() - (23 - idx) * 3600000);
      const hits = (data?.activity || []).filter(a => Date.parse(a.hour) === dt.getTime() && a.action === 'aaa.authentication');
      return {
        dt,
        pass: hits.filter(a => a.result === 'pass').reduce((s, a) => s + a.count, 0),
        fail: hits.filter(a => a.result === 'fail').reduce((s, a) => s + a.count, 0),
      };
    });
    const b24 = Array.from({length: 12}, (_, i) => {
      const a = h24[i * 2];
      const b = h24[i * 2 + 1];
      const lbl = formatTime ? formatTime(b.dt.toISOString()).slice(-8, -3) : `${String(b.dt.getUTCHours()).padStart(2, '0')}:00`;
      return {
        key: b.dt.toISOString(),
        label: lbl,
        fullLabel: formatTime ? formatTime(b.dt.toISOString()) : lbl,
        pass: a.pass + b.pass,
        fail: a.fail + b.fail,
        isCurrent: i === 11,
      };
    });

    const dUtc7 = new Date(base.getTime() + 7 * 3600000);
    dUtc7.setUTCHours(0, 0, 0, 0);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const makeDays = count => Array.from({length: count}, (_, idx) => {
      const dt = new Date(dUtc7.getTime() - (count - 1 - idx) * 86400000);
      const isoDay = dt.toISOString().slice(0, 10);
      const found = (activeData?.daily_auth || []).find(d => d.day === isoDay);
      const dd = isoDay.slice(8, 10);
      const wd = dayNames[dt.getUTCDay()];
      return {
        key: isoDay,
        label: `${wd} ${dd}`,
        fullLabel: `${wd} ${dd}/${isoDay.slice(5, 7)}`,
        pass: found?.passed ?? 0,
        fail: found?.failed ?? 0,
        isCurrent: idx === count - 1,
      };
    });

    const b7 = makeDays(7);
    // 30d grouped into 10 three-day buckets from real 30-day daily_auth
    const raw30 = makeDays(30);
    const d30 = Array.from({length: 10}, (_, g) => {
      const slice = raw30.slice(g * 3, g * 3 + 3);
      const first = slice[0];
      const last = slice[slice.length - 1];
      return {
        key: last.key,
        label: last.key.slice(8, 10) + '/' + last.key.slice(5, 7),
        fullLabel: `${first.key.slice(8, 10)}/${first.key.slice(5, 7)} – ${last.key.slice(8, 10)}/${last.key.slice(5, 7)}`,
        pass: slice.reduce((s, x) => s + x.pass, 0),
        fail: slice.reduce((s, x) => s + x.fail, 0),
        isCurrent: g === 9,
      };
    });
    return {'24h': b24, '7d': b7, '30d': d30};
  }, [data, activeData, formatTime]);

  const bars = series[win] || series['24h'];
  const totalPass = bars.reduce((s, b) => s + b.pass, 0);
  const totalFail = bars.reduce((s, b) => s + b.fail, 0);
  const totalAuth = totalPass + totalFail;
  const successRate = totalAuth > 0 ? Math.round((totalPass / totalAuth) * 100) : 100;
  const maxBar = Math.max(1, ...bars.map(b => b.pass + b.fail));
  const highestKey = useMemo(() => {
    let best = null;
    let bestVal = 0;
    bars.forEach(b => {
      const v = b.pass + b.fail;
      if (v > bestVal) { bestVal = v; best = b.key; }
    });
    return best;
  }, [bars]);

  // Delta calculation (second half vs first half of active window)
  const half = Math.floor(bars.length / 2);
  const prevPass = bars.slice(0, half).reduce((s, b) => s + b.pass, 0);
  const curPass = bars.slice(half).reduce((s, b) => s + b.pass, 0);
  const prevFail = bars.slice(0, half).reduce((s, b) => s + b.fail, 0);
  const curFail = bars.slice(half).reduce((s, b) => s + b.fail, 0);
  const deltaPct = (cur, prev) => {
    if (prev === 0 && cur === 0) return {txt: '0% steady', dir: 'flat'};
    if (prev === 0) return {txt: `+${cur} new`, dir: 'up'};
    const pct = Math.round(((cur - prev) / prev) * 100);
    return {txt: `${pct >= 0 ? '+' : ''}${pct}%`, dir: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'};
  };
  const passDelta = deltaPct(curPass, prevPass);
  const failDelta = deltaPct(curFail, prevFail);

  // Deployment / Services / Resources
  const isSnap = deployment?.state === 'snapshot';
  const sysInfo = deployment?.live_resources?.system ?? (isSnap ? deployment?.system : null);
  const svcKeys = [
    ['app', 'TACACS+'],
    ['admin', 'Web Admin'],
    ['proxy', 'HTTPS Proxy'],
    ['postgres', 'PostgreSQL'],
  ];
  const services = svcKeys.map(([key, label]) => {
    const statusStr = isSnap ? deployment?.services?.[key] : null;
    const online = ['healthy', 'unhealthy', 'starting', 'running'].includes(statusStr);
    const offline = ['exited', 'created', 'paused', 'restarting', 'dead', 'removing', 'missing'].includes(statusStr);
    const ok = statusStr ? online : Boolean(data);
    const latency = online && typeof deployment?.probe_latency_ms?.[key] === 'number'
      ? deployment.probe_latency_ms[key].toFixed(1)
      : null;
    const started = online ? deployment?.service_started_at?.[key] : null;
    let ago = '';
    if (started && deployment?.observed_at) {
      const sec = Math.max(0, Math.floor((Date.parse(deployment.observed_at) - Date.parse(started)) / 1000));
      ago = sec >= 86400 ? `${Math.floor(sec / 86400)}d` : sec >= 3600 ? `${Math.floor(sec / 3600)}h` : sec >= 60 ? `${Math.floor(sec / 60)}m` : `${sec}s`;
    }
    const stateLabel = online ? t('Online') : offline ? t('Offline') : t('Pending');
    return {key, label, ok, ms: latency, ago, stateLabel};
  });
  const onlineCount = services.filter(s => s.ok).length;
  const inv = data?.inventory || {};
  const enabledDevices = inv.enabled_devices ?? 0;
  const totalDevices = inv.devices ?? 0;

  // Format uptime compactly
  const uptimeStr = useMemo(() => {
    const sec = sysInfo?.uptime_seconds;
    if (sec == null) return '';
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    return d > 0 ? `up ${d}d ${h}h` : `up ${h}h`;
  }, [sysInfo]);

  const iconSvg = (name, size = 18) => {
    const paths = {
      checkShield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 12l2 2 4-4',
      alertShield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M12 8v4 M12 16h.01',
      server: 'M4 5h16v5H4z M4 14h16v5H4z M8 7.5h.01 M8 16.5h.01',
      switch: 'M4 7h16v10H4z M8 12h.01 M12 12h.01 M16 12h.01',
      activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
      cpu: 'M6 6h12v12H6z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M1 9h3 M1 15h3 M20 9h3 M20 15h3',
      layers: 'M12 2L2 7l10 5 10-5-10-5z M2 17l10 5 10-5 M2 12l10 5 10-5',
      clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2',
    };
    return jsx('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      children: jsx('path', {d: paths[name] || paths.activity}),
    });
  };

  // Mini rounded bar sparkline (8-10 bars, 4px wide, 6px radius, no axes)
  const miniSpark = (vals, tone) => {
    const mx = Math.max(1, ...vals);
    return jsx('div', {
      className: `tnac-spark tnac-spark-${tone}`,
      'aria-hidden': true,
      children: vals.map((v, i) => jsx('span', {
        style: {height: `${Math.max(18, Math.round((v / mx) * 100))}%`},
      }, i)),
    });
  };

  const failSummary = activeData?.failure_summary || {};
  const failRows = activeData?.failures || [];
  const maxFailRow = Math.max(1, ...failRows.map(r => r.count || 0));

  const resColor = v => (v == null ? 'good' : v > 85 ? 'bad' : v >= 70 ? 'warn' : 'good');
  const updatedTime = data?.observed_at && formatTime ? formatTime(data.observed_at).slice(-8) : '';
  const resObserved = deployment?.live_resources?.observed_at ?? (isSnap ? deployment?.observed_at : null);
  const resUpdatedTime = resObserved && formatTime ? formatTime(resObserved).slice(-8) : updatedTime;

  // Skeleton loader before first data arrives
  if (!data && busy) {
    return jsxs('div', {
      className: 'aaa-dashboard tnac-dash',
      'aria-busy': true,
      children: [
        jsx('div', {
          className: 'tnac-dash-kpis',
          children: [0, 1, 2, 3].map(i => jsx('div', {className: 'tnac-dash-card tnac-dash-skel', style: {height: '154px'}}, i)),
        }),
        jsxs('div', {
          className: 'tnac-dash-row-main',
          children: [
            jsx('div', {className: 'tnac-dash-card tnac-dash-skel', style: {height: '360px'}}),
            jsx('div', {className: 'tnac-dash-card tnac-dash-skel', style: {height: '360px'}}),
          ],
        }),
      ],
    });
  }

  return jsxs('div', {
    className: 'aaa-dashboard tnac-dash',
    'aria-busy': busy,
    children: [
      error && jsx('div', {
        className: 'tnac-dash-alert',
        role: 'alert',
        children: t('Dashboard unavailable. Check access permissions or try again. Previously loaded data may be stale.'),
      }),

      // Subtle global status meta (no borders, single line)
      jsxs('div', {
        className: 'tnac-dash-meta-row',
        children: [
          jsxs('span', {
            className: 'tnac-dash-meta-pill',
            children: [
              jsx('i', {className: `tnac-dot ${onlineCount === services.length ? 'dot-good' : 'dot-warn'}`}),
              data?.version ? `v${data.version}` : 'TNAC+',
              uptimeStr ? ` · ${uptimeStr}` : '',
            ],
          }),
          updatedTime && jsx('span', {
            className: 'tnac-dash-meta-time',
            children: `Updated ${updatedTime} · auto-refresh 5s`,
          }),
        ],
      }),

      // 1. KPI ROW (4 equal raised tiles, 20px gaps, NO lines)
      jsxs('div', {
        className: 'tnac-dash-kpis',
        children: [
          // KPI 1: Auth Success Rate
          jsxs('article', {
            className: 'tnac-dash-card tnac-kpi-tile',
            children: [
              jsxs('div', {
                className: 'tnac-kpi-top',
                children: [
                  jsxs('div', {
                    children: [
                      jsx('span', {className: 'tnac-kpi-label', children: t('Auth success rate')}),
                      jsx('span', {className: 'tnac-win-tag', children: win}),
                    ],
                  }),
                  jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('checkShield', 18)}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-val-row',
                children: [
                  jsx('strong', {className: 'tnac-kpi-num-lg', children: `${Math.round(successRate * countProg)}%`}),
                  jsx('span', {className: `tnac-delta-chip delta-${passDelta.dir}`, children: `${passDelta.dir === 'up' ? '↑' : passDelta.dir === 'down' ? '↓' : '•'} ${passDelta.txt}`}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-foot',
                children: [
                  jsxs('span', {
                    className: `tnac-status-pill ${successRate >= 80 || totalAuth === 0 ? 'pill-good' : 'pill-warn'}`,
                    children: [
                      jsx('span', {'aria-hidden': true, children: successRate >= 80 || totalAuth === 0 ? '✓' : '▲'}),
                      jsx('span', {children: successRate >= 80 || totalAuth === 0 ? t('Healthy') : t('Review needed')}),
                    ],
                  }),
                  miniSpark(bars.slice(-10).map(b => b.pass), 'indigo'),
                ],
              }),
            ],
          }),

          // KPI 2: Failed Auth
          jsxs('article', {
            className: 'tnac-dash-card tnac-kpi-tile',
            onClick: () => navigate('monitor'),
            style: {cursor: 'pointer'},
            children: [
              jsxs('div', {
                className: 'tnac-kpi-top',
                children: [
                  jsxs('div', {
                    children: [
                      jsx('span', {className: 'tnac-kpi-label', children: t('Failed auth')}),
                      jsx('span', {className: 'tnac-win-tag', children: win}),
                    ],
                  }),
                  jsx('span', {className: `tnac-icon-badge ${totalFail > 0 ? 'tone-red' : 'tone-green'}`, children: iconSvg('alertShield', 18)}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-val-row',
                children: [
                  jsx('strong', {className: 'tnac-kpi-num-lg', children: numFmt.format(Math.round(totalFail * countProg))}),
                  jsx('span', {className: `tnac-delta-chip ${totalFail > 0 ? 'delta-bad' : 'delta-flat'}`, children: `${failDelta.dir === 'up' ? '↑' : failDelta.dir === 'down' ? '↓' : '•'} ${failDelta.txt}`}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-foot',
                children: [
                  jsxs('span', {
                    className: `tnac-status-pill ${totalFail > 0 ? 'pill-bad' : 'pill-good'}`,
                    children: [
                      jsx('span', {'aria-hidden': true, children: totalFail > 0 ? '▲' : '✓'}),
                      jsx('span', {children: totalFail > 0 ? t('Review needed') : t('Healthy')}),
                    ],
                  }),
                  miniSpark(bars.slice(-10).map(b => b.fail), 'red'),
                ],
              }),
            ],
          }),

          // KPI 3: Services Online
          jsxs('article', {
            className: 'tnac-dash-card tnac-kpi-tile',
            onClick: () => navigate('diagnostics'),
            style: {cursor: 'pointer'},
            children: [
              jsxs('div', {
                className: 'tnac-kpi-top',
                children: [
                  jsxs('div', {
                    children: [
                      jsx('span', {className: 'tnac-kpi-label', children: t('Services online')}),
                      jsx('span', {className: 'tnac-win-tag', children: 'live'}),
                    ],
                  }),
                  jsx('span', {className: 'tnac-icon-badge tone-green', children: iconSvg('server', 18)}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-val-row',
                children: [
                  jsx('strong', {className: 'tnac-kpi-num-lg', children: `${onlineCount}/${services.length}`}),
                  jsx('span', {className: `tnac-delta-chip ${onlineCount === services.length ? 'delta-up' : 'delta-bad'}`, children: onlineCount === services.length ? '100% up' : 'Degraded'}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-foot',
                children: [
                  jsxs('span', {
                    className: `tnac-status-pill ${onlineCount === services.length ? 'pill-good' : 'pill-warn'}`,
                    children: [
                      jsx('span', {'aria-hidden': true, children: onlineCount === services.length ? '✓' : '▲'}),
                      jsx('span', {children: onlineCount === services.length ? t('Healthy') : t('Check services')}),
                    ],
                  }),
                  miniSpark([9, 10, 10, 9, 10, 10, 10, onlineCount * 2.5], 'green'),
                ],
              }),
            ],
          }),

          // KPI 4: Active Devices
          jsxs('article', {
            className: 'tnac-dash-card tnac-kpi-tile',
            onClick: () => { window.location.hash = '/devices?status=enabled'; },
            style: {cursor: 'pointer'},
            children: [
              jsxs('div', {
                className: 'tnac-kpi-top',
                children: [
                  jsxs('div', {
                    children: [
                      jsx('span', {className: 'tnac-kpi-label', children: t('Active devices')}),
                      jsx('span', {className: 'tnac-win-tag', children: `${totalDevices} total`}),
                    ],
                  }),
                  jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('switch', 18)}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-val-row',
                children: [
                  jsx('strong', {className: 'tnac-kpi-num-lg', children: numFmt.format(Math.round(enabledDevices * countProg))}),
                  jsx('span', {className: 'tnac-delta-chip delta-flat', children: `${inv.users ?? 0} users`}),
                ],
              }),
              jsxs('div', {
                className: 'tnac-kpi-foot',
                children: [
                  jsxs('span', {
                    className: `tnac-status-pill ${enabledDevices > 0 ? 'pill-good' : 'pill-warn'}`,
                    children: [
                      jsx('span', {'aria-hidden': true, children: enabledDevices > 0 ? '✓' : '▲'}),
                      jsx('span', {children: enabledDevices > 0 ? t('Healthy') : t('No active devices')}),
                    ],
                  }),
                  miniSpark([4, 5, 5, 6, 6, 7, 7, Math.max(1, enabledDevices)], 'indigo'),
                ],
              }),
            ],
          }),
        ],
      }),

      // 2. MAIN ROW (12-col: AAA Activity 8 cols + Top Failed Auth 4 cols, equal height)
      jsxs('div', {
        className: 'tnac-dash-row-main',
        children: [
          // Hero Card: AAA Activity Chart (NO gridlines, NO axis lines, ghost pill tracks)
          jsxs('section', {
            className: 'tnac-dash-card tnac-chart-card',
            children: [
              jsxs('div', {
                className: 'tnac-card-head',
                children: [
                  jsxs('div', {
                    className: 'tnac-card-title-group',
                    children: [
                      jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('activity', 18)}),
                      jsxs('div', {
                        children: [
                          jsxs('div', {
                            className: 'tnac-title-line',
                            children: [
                              jsx('h2', {children: t('AAA activity')}),
                              jsx('span', {className: 'tnac-win-tag', children: win}),
                            ],
                          }),
                          jsxs('div', {
                            className: 'tnac-inline-legend',
                            children: [
                              jsxs('span', {children: [jsx('i', {className: 'tnac-dot dot-pass'}), t('Passed')]}),
                              jsxs('span', {children: [jsx('i', {className: 'tnac-dot dot-fail'}), t('Failed')]}),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),

                  jsxs('div', {
                    className: 'tnac-chart-head-right',
                    children: [
                      // 3 inline stat chips at top-right
                      jsxs('div', {
                        className: 'tnac-chart-stats',
                        children: [
                          jsxs('span', {className: 'tnac-stat-chip chip-pass', children: [t('Passed'), ' ', jsx('b', {children: numFmt.format(totalPass)})]}),
                          jsxs('span', {className: 'tnac-stat-chip chip-fail', children: [t('Failed'), ' ', jsx('b', {children: numFmt.format(totalFail)})]}),
                          jsxs('span', {className: 'tnac-stat-chip chip-rate', children: [jsx('b', {children: `${successRate}%`})]}),
                        ],
                      }),
                      // Segmented control: 24h / 7d / 30d (inset track, raised active knob)
                      jsx('div', {
                        className: 'tnac-win-seg',
                        role: 'group',
                        'aria-label': 'Time window',
                        children: ['24h', '7d', '30d'].map(w => jsx('button', {
                          type: 'button',
                          className: `tnac-win-btn${win === w ? ' is-active' : ''}`,
                          'aria-pressed': win === w ? 'true' : 'false',
                          onClick: () => { setWin(w); setHoverKey(null); },
                          children: w,
                        }, w)),
                      }),
                    ],
                  }),
                ],
              }),

              // Line-free Bar Chart with ghost pill tracks & direct data labels
              jsx('div', {
                className: 'tnac-bars-stage',
                role: 'group',
                'aria-label': t('TACACS+ authentication results'),
                onPointerLeave: () => setHoverKey(null),
                children: bars.map((b, idx) => {
                  const tot = b.pass + b.fail;
                  const passPct = (b.pass / maxBar) * 100;
                  const failPct = (b.fail / maxBar) * 100;
                  const isHov = hoverKey === b.key;
                  const showVal = (isHov || (b.key === highestKey && tot > 0)) && tot > 0;
                  const rate = tot > 0 ? Math.round((b.pass / tot) * 100) : 0;
                  return jsxs('div', {
                    className: `tnac-bar-col${b.isCurrent ? ' is-today' : ''}${isHov ? ' is-hovered' : ''}`,
                    style: {'--stagger': `${idx * 40}ms`},
                    onPointerEnter: () => setHoverKey(b.key),
                    children: [
                      // Floating tooltip on hover
                      isHov && jsxs('div', {
                        className: 'tnac-bar-tip',
                        children: [
                          jsx('strong', {children: b.fullLabel}),
                          jsxs('span', {children: [`Passed: ${b.pass} · Failed: ${b.fail}`]}),
                          tot > 0 && jsxs('span', {className: 'tip-rate', children: [`Success: ${rate}%`]}),
                        ],
                      }),
                      // Direct data label above bar
                      jsx('span', {
                        className: `tnac-bar-val${showVal ? ' is-vis' : ''}`,
                        children: tot > 0 ? numFmt.format(tot) : '',
                      }),
                      // Ghost pill track + stacked gradient bar
                      jsx('div', {
                        className: 'tnac-bar-track',
                        children: jsxs('div', {
                          className: 'tnac-bar-stack',
                          children: [
                            b.fail > 0 && jsx('div', {
                              className: 'tnac-seg-fail',
                              style: {height: `${Math.max(8, failPct)}%`},
                            }),
                            b.pass > 0 && jsx('div', {
                              className: 'tnac-seg-pass',
                              style: {height: `${Math.max(8, passPct)}%`},
                            }),
                          ],
                        }),
                      }),
                      // Day/hour pill label (no axis line)
                      jsx('span', {className: 'tnac-day-pill', children: b.label}),
                    ],
                  }, `${win}-${b.key}`);
                }),
              }),
            ],
          }),

          // 3. TOP FAILED AUTH CARD (4 cols, aligned height, ZERO dividers)
          jsxs('section', {
            className: 'tnac-dash-card tnac-failed-card',
            children: [
              jsxs('div', {
                className: 'tnac-card-head',
                children: [
                  jsxs('div', {
                    className: 'tnac-card-title-group',
                    children: [
                      jsx('span', {className: `tnac-icon-badge ${failRows.length ? 'tone-red' : 'tone-green'}`, children: iconSvg(failRows.length ? 'alertShield' : 'checkShield', 18)}),
                      jsxs('div', {
                        children: [
                          jsxs('div', {
                            className: 'tnac-title-line',
                            children: [
                              jsx('h2', {children: t('Top failed auth')}),
                              jsx('span', {className: 'tnac-win-tag', children: win}),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                  jsx('button', {
                    type: 'button',
                    className: 'dash-text-button tnac-link-action',
                    onClick: () => navigate('monitor'),
                    children: `${t('View logs')} →`,
                  }),
                ],
              }),

              // Compact summary row: 3 soft tonal chips (NO vertical lines)
              jsxs('div', {
                className: 'tnac-soft-chips-row',
                children: [
                  jsxs('div', {className: 'tnac-soft-chip', children: [jsx('span', {children: t('Failures')}), jsx('strong', {children: numFmt.format(failSummary.total ?? 0)})]}),
                  jsxs('div', {className: 'tnac-soft-chip', children: [jsx('span', {children: t('Users')}), jsx('strong', {children: numFmt.format(failSummary.users ?? 0)})]}),
                  jsxs('div', {className: 'tnac-soft-chip', children: [jsx('span', {children: t('Source IPs')}), jsx('strong', {children: numFmt.format(failSummary.source_ips ?? 0)})]}),
                ],
              }),

              // Ranked list with proportional soft fill bar OR calm illustrated empty state
              failRows.length > 0
                ? jsx('div', {
                    className: 'tnac-offender-list',
                    children: failRows.slice(0, 6).map(r => {
                      const pct = Math.max(12, Math.round((r.count / maxFailRow) * 100));
                      return jsxs('div', {
                        className: 'tnac-offender-row',
                        children: [
                          jsx('div', {className: 'tnac-offender-fill', style: {width: `${pct}%`}}),
                          jsxs('div', {
                            className: 'tnac-offender-info',
                            children: [
                              jsx('strong', {children: r.username || t('Unknown')}),
                              jsx('code', {children: r.device || '—'}),
                            ],
                          }),
                          jsx('span', {className: 'tnac-offender-cnt', children: numFmt.format(r.count)}),
                        ],
                      }, `${r.username}-${r.device}`);
                    }),
                  })
                : jsxs('div', {
                    className: 'tnac-calm-empty',
                    children: [
                      jsx('div', {className: 'tnac-calm-shield', children: iconSvg('checkShield', 28)}),
                      jsx('strong', {children: t(`No failed authentications in ${win}`)}),
                      jsx('span', {children: t('All TACACS+ login attempts succeeded cleanly.')}),
                    ],
                  }),
            ],
          }),
        ],
      }),

      // 4. SUPPORTING ROW (Services 4 + System Resources 4 + Inventory 4 — all line-free!)
      jsxs('div', {
        className: 'tnac-dash-row-sub',
        children: [
          // Services
          jsxs('section', {
            className: 'tnac-dash-card',
            children: [
              jsxs('div', {
                className: 'tnac-card-head',
                children: [
                  jsxs('div', {
                    className: 'tnac-card-title-group',
                    children: [
                      jsx('span', {className: 'tnac-icon-badge tone-green', children: iconSvg('server', 17)}),
                      jsx('h2', {children: t('Services')}),
                    ],
                  }),
                  jsx('button', {
                    type: 'button',
                    className: 'dash-text-button tnac-link-action',
                    onClick: () => navigate('diagnostics'),
                    children: `${t('Details')} →`,
                  }),
                ],
              }),
              jsx('div', {
                className: 'tnac-svc-list',
                children: services.map(s => jsxs('div', {
                  className: 'tnac-svc-row',
                  children: [
                    jsxs('span', {
                      className: 'tnac-svc-name',
                      children: [jsx('i', {className: `tnac-dot ${s.ok ? 'dot-good' : 'dot-bad'}`}), s.label],
                    }),
                    jsx('span', {
                      className: `tnac-svc-meta ${s.ok ? 'is-ok' : 'is-bad'}`,
                      children: s.ok
                        ? [s.ms != null ? `${s.ms} ms` : s.stateLabel, s.ago ? ` · ${s.ago}` : ''].join('')
                        : s.stateLabel,
                    }),
                  ],
                }, s.key)),
              }),
            ],
          }),

          // System Resources (clean threshold bars + live realtime update timestamp)
          jsxs('section', {
            className: 'tnac-dash-card',
            children: [
              jsxs('div', {
                className: 'tnac-card-head',
                children: [
                  jsxs('div', {
                    className: 'tnac-card-title-group',
                    children: [
                      jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('cpu', 17)}),
                      jsx('h2', {children: t('System resources')}),
                    ],
                  }),
                  resUpdatedTime && jsxs('span', {
                    className: 'tnac-res-live',
                    title: t('Auto-updates every 5 seconds'),
                    children: [
                      jsx('i', {className: 'tnac-live-pulse'}),
                      `Live · ${resUpdatedTime}`,
                    ],
                  }),
                ],
              }),
              jsx('div', {
                className: 'tnac-res-list',
                children: [
                  ['CPU', sysInfo?.cpu_percent],
                  ['Memory', sysInfo?.memory_percent],
                  ['Docker storage', sysInfo?.disk_percent],
                ].map(([lbl, val]) => {
                  const pct = val != null ? Math.min(100, Math.max(0, Number(val))) : null;
                  const tone = resColor(pct);
                  return jsxs('div', {
                    className: 'tnac-res-item',
                    children: [
                      jsxs('div', {
                        className: 'tnac-res-top',
                        children: [
                          jsx('span', {children: t(lbl)}),
                          jsx('strong', {children: pct != null ? `${pct.toFixed(1)}%` : '—'}),
                        ],
                      }),
                      jsx('div', {
                        className: 'tnac-res-track',
                        children: jsx('div', {className: `tnac-res-fill fill-${tone}`, style: {width: `${pct ?? 0}%`}}),
                      }),
                    ],
                  }, lbl);
                }),
              }),
            ],
          }),

          // Inventory (soft tonal tiles, zero borders)
          jsxs('section', {
            className: 'tnac-dash-card',
            children: [
              jsxs('div', {
                className: 'tnac-card-head',
                children: [
                  jsxs('div', {
                    className: 'tnac-card-title-group',
                    children: [
                      jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('layers', 17)}),
                      jsx('h2', {children: t('Inventory')}),
                    ],
                  }),
                ],
              }),
              jsx('div', {
                className: 'tnac-inv-grid',
                children: [
                  ['Devices', inv.devices, () => navigate('network'), false],
                  ['Active devices', inv.enabled_devices, () => { window.location.hash = '/devices?status=enabled'; }, false],
                  ['Users', inv.users, () => navigate('identity'), false],
                  ['User groups', inv.groups, () => navigate('groups'), false],
                  ['Locked accounts', inv.locked_users, () => navigate('identity'), true],
                ].map(([lbl, val, fn, fullWidth]) => jsxs('button', {
                  type: 'button',
                  className: `secondary tnac-inv-tile${fullWidth ? ' is-wide' : ''}${fullWidth && (val ?? 0) > 0 ? ' is-warn' : ''}`,
                  onClick: fn,
                  children: [
                    jsxs('div', {
                      className: 'tnac-inv-tile-main',
                      children: [
                        jsx('strong', {children: val != null ? numFmt.format(val) : '—'}),
                        jsx('span', {children: t(lbl)}),
                      ],
                    }),
                    jsx('span', {className: 'tnac-inv-arrow', 'aria-hidden': true, children: '↗'}),
                  ],
                }, lbl)),
              }),
            ],
          }),
        ],
      }),

      // 5. RECENT ADMINISTRATIVE CHANGES (rich operational details, borderless tonal rows)
      jsxs('section', {
        className: 'tnac-dash-card',
        children: [
          jsxs('div', {
            className: 'tnac-card-head',
            children: [
              jsxs('div', {
                className: 'tnac-card-title-group',
                children: [
                  jsx('span', {className: 'tnac-icon-badge tone-indigo', children: iconSvg('clock', 17)}),
                  jsxs('div', {
                    children: [
                      jsxs('div', {
                        className: 'tnac-title-line',
                        children: [
                          jsx('h2', {children: t('Administrative changes')}),
                          jsx('span', {className: 'tnac-win-tag', children: `${data?.recent?.length ?? 0} latest`}),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              jsx('button', {
                type: 'button',
                className: 'dash-text-button tnac-link-action',
                onClick: () => navigate('audit'),
                children: `${t('View logs')} →`,
              }),
            ],
          }),
          data?.recent?.length > 0
            ? jsxs('div', {
                className: 'tnac-changes-list',
                children: [
                  // Subtle borderless column labels
                  jsxs('div', {
                    className: 'tnac-change-head',
                    'aria-hidden': true,
                    children: [
                      jsx('span', {children: t('Action & Source')}),
                      jsx('span', {children: t('Actor')}),
                      jsx('span', {children: t('Target')}),
                      jsx('span', {children: t('Client IP')}),
                      jsx('span', {children: t('Result')}),
                      jsx('span', {style: {textAlign: 'right'}, children: t('Time (UTC+07:00)')}),
                    ],
                  }),
                  ...data.recent.slice(0, 6).map((r, i) => {
                    const resLower = String(r.result || '').toLowerCase();
                    const resTone = ['pass', 'allow', 'success', 'committed'].includes(resLower)
                      ? 'good'
                      : ['fail', 'deny', 'error'].includes(resLower)
                        ? 'bad'
                        : 'warn';
                    const resIco = resTone === 'good' ? '✓' : resTone === 'bad' ? '✕' : '•';
                    const actorName = r.actor || 'system';
                    const tgtText = r.target_name || r.target || '—';
                    const ipText = r.source_ip || '—';
                    const friendlyAct = String(r.action || '')
                      .replace(/^web\./, 'Web ')
                      .replace(/^device\./, 'Device ')
                      .replace(/^user\./, 'User ')
                      .replace(/^admin\./, 'Admin ')
                      .replace(/[._-]+/g, ' ')
                      .replace(/\b\w/g, c => c.toUpperCase());
                    const tsMs = Date.parse(r.timestamp);
                    const diffSec = Number.isFinite(tsMs) ? Math.max(0, Math.floor((Date.now() - tsMs) / 1000)) : -1;
                    const rel = diffSec < 0 ? '' : diffSec < 60 ? 'Just now' : diffSec < 3600 ? `${Math.floor(diffSec / 60)}m ago` : diffSec < 86400 ? `${Math.floor(diffSec / 3600)}h ago` : `${Math.floor(diffSec / 86400)}d ago`;
                    return jsxs('div', {
                      className: 'tnac-change-row',
                      onClick: () => navigate('audit'),
                      role: 'button',
                      tabIndex: 0,
                      onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('audit'); } },
                      children: [
                        jsxs('div', {
                          className: 'tnac-change-act-col',
                          children: [
                            jsx('span', {className: `tnac-dot dot-${resTone}`}),
                            jsxs('div', {
                              className: 'tnac-change-stack',
                              children: [
                                jsx('strong', {children: friendlyAct || t(r.action)}),
                                jsx('span', {className: 'tnac-change-sub', children: [r.action, r.source].filter(Boolean).join(' · ')}),
                              ],
                            }),
                          ],
                        }),
                        jsx('div', {
                          className: 'tnac-change-actor-col',
                          children: jsx('span', {className: 'tnac-change-actor', children: actorName}),
                        }),
                        jsx('div', {
                          className: 'tnac-change-tgt-col',
                          children: jsx('code', {className: 'tnac-change-tgt', children: tgtText}),
                        }),
                        jsx('div', {
                          className: 'tnac-change-ip-col',
                          children: jsx('span', {className: 'tnac-change-ip', children: ipText}),
                        }),
                        jsx('div', {
                          children: jsxs('span', {
                            className: `tnac-status-pill pill-${resTone}`,
                            children: [
                              jsx('span', {'aria-hidden': true, children: resIco}),
                              jsx('span', {children: t(r.result || 'recorded')}),
                            ],
                          }),
                        }),
                        jsxs('div', {
                          className: 'tnac-change-time-col',
                          children: [
                            rel && jsx('span', {className: 'tnac-change-rel', children: rel}),
                            jsx('time', {className: 'tnac-change-time', children: formatTime ? formatTime(r.timestamp) : r.timestamp}),
                          ],
                        }),
                      ],
                    }, i);
                  }),
                ],
              })
            : jsx('div', {
                className: 'tnac-calm-empty',
                style: {padding: '18px 12px'},
                children: jsx('span', {children: t('No administrative changes recorded.')}),
              }),
        ],
      }),
    ],
  });
};


/* ==========================================================================
   TNAC+ Switch Config Backups & Diff Viewer (v1.6.0)
   Neumorphism Soft UI · RBAC & Device Scope enforced server-side
   ========================================================================== */
window.TnacConfigBackupsPanel = function TnacConfigBackupsPanel({
  hooks,
  jsx,
  jsxs,
  Fragment,
  t,
  formatTime,
  canManage,
}) {
  const {useState, useEffect, useCallback} = hooks;

  const [devices, setDevices] = useState([]);
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(true);
  const [runningIp, setRunningIp] = useState('');
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Version history & Diff modal/panel
  const [activeDev, setActiveDev] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [diffData, setDiffData] = useState(null);
  const [diffBusy, setDiffBusy] = useState(false);
  const [viewMode, setViewMode] = useState('diff'); // 'diff' | 'full'

  const showToast = useCallback(msg => {
    setToast(msg);
    window.clearTimeout(window.__tnacCbToast);
    window.__tnacCbToast = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const apiCall = useCallback(async (path, payload) => {
    const opts = {credentials: 'same-origin', cache: 'no-store'};
    if (payload !== undefined) {
      const sRes = await fetch('/api/session', opts);
      if (!sRes.ok) throw new Error('Session expired');
      const sess = await sRes.json();
      opts.method = 'POST';
      opts.headers = {'Content-Type': 'application/json', 'X-CSRF-Token': sess.csrf_token};
      opts.body = JSON.stringify(payload);
    }
    const res = await fetch(path, opts);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Request failed');
    return body;
  }, []);

  const loadAll = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const data = await apiCall('/api/config-backups/devices');
      setDevices(data.devices || []);
      setSettings(data.settings || null);
    } catch (e) {
      setErr(e.message || 'Unable to load configuration backups.');
    } finally {
      setBusy(false);
    }
  }, [apiCall]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadDiff = useCallback(async (ip, fId, tId) => {
    setDiffBusy(true);
    try {
      const qs = new URLSearchParams({device: ip});
      if (fId) qs.set('from', fId);
      if (tId) qs.set('to', tId);
      const data = await apiCall(`/api/config-backups/diff?${qs.toString()}`);
      setDiffData(data);
    } catch (e) {
      setDiffData(null);
      showToast(e.message || 'No snapshot available yet');
    } finally {
      setDiffBusy(false);
    }
  }, [apiCall, showToast]);

  const openHistory = async dev => {
    setActiveDev(dev);
    setDiffData(null);
    setSnapshots([]);
    setViewMode('diff');
    try {
      const res = await apiCall(`/api/config-backups/snapshots?device=${encodeURIComponent(dev.address)}&limit=50`);
      const list = res.snapshots || [];
      setSnapshots(list);
      const okSnaps = list.filter(s => s.status === 'ok');
      const latest = okSnaps[0]?.id || '';
      const prev = okSnaps[1]?.id || '';
      setToId(latest);
      setFromId(prev);
      if (latest) await loadDiff(dev.address, prev, latest);
    } catch (e) {
      showToast(e.message || 'Failed to load snapshots');
    }
  };

  const runBackup = async ip => {
    setRunningIp(ip || 'all');
    setErr('');
    try {
      const payload = ip ? {device: ip} : {all: true};
      const res = await apiCall('/api/config-backups/run', payload);
      if (ip) {
        const msg = res.status === 'ok'
          ? `Backed up ${res.device_name} (+${res.lines_added} / -${res.lines_removed})`
          : res.status === 'unchanged'
            ? `${res.device_name}: no config changes`
            : `${res.device_name} failed: ${res.error_summary}`;
        showToast(msg);
      } else {
        const okCnt = (res.results || []).filter(r => r.status !== 'error').length;
        showToast(`Backup completed: ${okCnt}/${res.count} devices`);
      }
      await loadAll();
      if (activeDev && (!ip || activeDev.address === ip)) {
        await openHistory(activeDev);
      }
    } catch (e) {
      setErr(e.message || 'Backup failed');
    } finally {
      setRunningIp('');
    }
  };

  const openSettings = () => {
    setDraft({
      enabled: Boolean(settings?.enabled),
      ssh_username: settings?.ssh_username || '',
      ssh_password: '',
      enable_password: '',
      ssh_port: settings?.ssh_port || 22,
      vendor_profile: settings?.vendor_profile || 'cisco_ios',
      schedule_cron: settings?.schedule_cron || '0 2 * * *',
      auto_on_change: settings?.auto_on_change !== false,
      retention_count: settings?.retention_count || 30,
      redact_secrets: settings?.redact_secrets !== false,
      allow_legacy_ssh: Boolean(settings?.allow_legacy_ssh),
    });
    setSettingsOpen(true);
  };

  const resetHostKey = async address => {
    setErr('');
    try {
      await apiCall('/api/config-backups/hostkey', {device: address, action: 'reset'});
      showToast('SSH host key reset — next backup will pin the new key');
      await loadDevices();
    } catch (ex) {
      setErr(ex.message || 'Unable to reset SSH host key');
    }
  };

  const saveSettings = async e => {
    e.preventDefault();
    setSavingSettings(true);
    setErr('');
    try {
      const saved = await apiCall('/api/config-backups/settings', draft);
      setSettings(saved);
      setSettingsOpen(false);
      showToast('Backup settings saved');
    } catch (ex) {
      setErr(ex.message || 'Unable to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const downloadConfig = () => {
    if (!diffData?.config_text) return;
    const name = `${diffData.device_name || diffData.device}_${(diffData.to?.captured_at || '').slice(0, 10)}.cfg`;
    const url = URL.createObjectURL(new Blob([diffData.config_text], {type: 'text/plain;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copyConfig = () => {
    if (!diffData?.config_text) return;
    navigator.clipboard?.writeText(diffData.config_text).then(() => showToast('Config copied')).catch(() => {});
  };

  const triggerLabel = src => (
    src === 'accounting_change' ? 'Auto (write mem)' : src === 'scheduled' ? 'Scheduled' : src === 'manual' ? 'Manual' : '—'
  );

  // KPI counts & filtered rows
  const cBacked = devices.filter(d => d.version_count > 0).length;
  const cErr = devices.filter(d => d.last_status === 'error').length;
  const cNever = devices.filter(d => d.version_count === 0 && d.last_status !== 'error').length;
  const filtered = devices.filter(d => {
    if (filter === 'ok' && d.version_count === 0) return false;
    if (filter === 'error' && d.last_status !== 'error') return false;
    if (filter === 'never' && (d.version_count > 0 || d.last_status === 'error')) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return d.name.toLowerCase().includes(q) || d.address.includes(q) || (d.last_changed_by || '').toLowerCase().includes(q);
  });

  const okSnaps = snapshots.filter(s => s.status === 'ok');

  return jsxs('div', {
    className: 'tnac-cb-wrap',
    children: [
      jsxs('section', {
        className: 'card tnac-list-card',
        children: [
          jsxs('div', {
            className: 'section-heading',
            children: [
              jsxs('div', {
                style: {display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap'},
                children: [
                  jsx('h2', {children: t('Switch Config Backups')}),
                  settings && jsx('span', {
                    className: `tnac-cb-pill ${settings.enabled ? 'is-on' : 'is-off'}`,
                    children: settings.enabled
                      ? (settings.auto_on_change ? 'Auto + On Change' : `Scheduled (${settings.schedule_cron})`)
                      : 'Auto-backup Off',
                  }),
                ],
              }),
              jsxs('div', {
                className: 'actions',
                children: [
                  canManage && jsx('button', {
                    type: 'button',
                    className: 'secondary',
                    onClick: openSettings,
                    children: t('Backup Settings'),
                  }),
                  canManage && jsx('button', {
                    type: 'button',
                    disabled: Boolean(runningIp) || !devices.length,
                    onClick: () => runBackup(''),
                    children: runningIp === 'all' ? t('Backing up…') : t('Backup All'),
                  }),
                ],
              }),
            ],
          }),

          err && jsx('p', {className: 'error', role: 'alert', children: err}),

          // Unified KPI strip + search
          jsxs('div', {
            className: 'tnac-unified-bar',
            children: [
              jsxs('div', {
                className: 'tnac-kpi-strip',
                children: [
                  ['all', 'Total', devices.length, 'muted'],
                  ['ok', 'Backed up', cBacked, 'good'],
                  ['never', 'Pending', cNever, 'warn'],
                  ...(cErr > 0 ? [['error', 'Errors', cErr, 'bad']] : []),
                ].map(([k, lbl, cnt, dot]) => jsxs('button', {
                  type: 'button',
                  className: `secondary tnac-kpi-chip${filter === k ? ' is-active' : ''}`,
                  'aria-pressed': filter === k ? 'true' : 'false',
                  onClick: () => setFilter(k),
                  children: [
                    jsx('span', {className: `tnac-kpi-dot dot-${dot}`}),
                    jsx('span', {className: 'tnac-kpi-lbl', children: lbl}),
                    jsx('strong', {className: 'tnac-kpi-num', children: String(cnt)}),
                  ],
                }, k)),
              }),
              jsx('div', {
                className: 'tnac-unified-right',
                children: jsx('input', {
                  type: 'search',
                  className: 'tnac-quick-search',
                  placeholder: t('Filter switch, IP, user…'),
                  value: search,
                  onChange: e => setSearch(e.target.value),
                }),
              }),
            ],
          }),

          // Devices Backup Table
          jsx('div', {
            className: 'table-scroll',
            children: jsxs('table', {
              children: [
                jsx('thead', {
                  children: jsxs('tr', {
                    children: [
                      jsx('th', {children: t('Device')}),
                      jsx('th', {children: t('Source IP')}),
                      jsx('th', {children: t('Versions')}),
                      jsx('th', {children: t('Last Backup')}),
                      jsx('th', {children: t('Changed By')}),
                      jsx('th', {children: t('Last Diff')}),
                      jsx('th', {children: t('Status')}),
                      jsx('th', {style: {textAlign: 'right'}, children: t('Actions')}),
                    ],
                  }),
                }),
                jsx('tbody', {
                  children: busy && !devices.length
                    ? jsx('tr', {children: jsx('td', {colSpan: 8, className: 'empty-state', children: t('Loading…')})})
                    : !filtered.length
                      ? jsx('tr', {children: jsx('td', {colSpan: 8, className: 'empty-state', children: t('No devices found in your scope.')})})
                      : filtered.map(d => {
                          const stTone = d.last_status === 'ok' || d.last_status === 'unchanged'
                            ? 'good'
                            : d.last_status === 'error'
                              ? 'bad'
                              : 'muted';
                          const stLbl = d.last_status === 'ok'
                            ? 'Backed up'
                            : d.last_status === 'unchanged'
                              ? 'Unchanged'
                              : d.last_status === 'error'
                                ? 'Error'
                                : 'Never';
                          return jsxs('tr', {
                            children: [
                              jsx('td', {children: d.name}),
                              jsx('td', {children: jsx('code', {children: d.address})}),
                              jsx('td', {children: jsx('span', {className: 'tnac-cb-ver-badge', children: `${d.version_count} rev`})}),
                              jsx('td', {children: d.last_captured_at && formatTime ? formatTime(d.last_captured_at) : '—'}),
                              jsx('td', {
                                children: d.last_changed_by
                                  ? jsxs('span', {
                                      children: [
                                        jsx('strong', {style: {fontWeight: 600}, children: d.last_changed_by}),
                                        ' ',
                                        jsx('small', {style: {color: 'var(--neu-muted)'}, children: `(${triggerLabel(d.last_trigger)})`}),
                                      ],
                                    })
                                  : '—',
                              }),
                              jsx('td', {
                                children: d.version_count > 0
                                  ? jsxs('span', {
                                      className: 'tnac-cb-diff-mini',
                                      children: [
                                        jsx('span', {className: 'add', children: `+${d.lines_added}`}),
                                        ' ',
                                        jsx('span', {className: 'del', children: `-${d.lines_removed}`}),
                                      ],
                                    })
                                  : '—',
                              }),
                              jsx('td', {
                                title: d.error_summary || '',
                                children: jsxs('span', {
                                  className: `tnac-cb-status st-${stTone}`,
                                  children: [jsx('i', {className: `tnac-kpi-dot dot-${stTone}`}), stLbl],
                                }),
                              }),
                              jsx('td', {
                                style: {textAlign: 'right'},
                                children: jsxs('div', {
                                  style: {display: 'inline-flex', gap: '6px'},
                                  children: [
                                    jsx('button', {
                                      type: 'button',
                                      className: 'secondary',
                                      style: {padding: '4px 10px', minHeight: '28px', fontSize: '12px'},
                                      onClick: () => openHistory(d),
                                      children: t('History & Diff'),
                                    }),
                                    canManage && (d.error_summary || '').includes('HostKeyMismatchError') && jsx('button', {
                                      type: 'button',
                                      className: 'secondary',
                                      style: {padding: '4px 10px', minHeight: '28px', fontSize: '12px', color: 'var(--tnac-danger, #dc2626)'},
                                      onClick: () => resetHostKey(d.address),
                                      children: t('Trust new key'),
                                    }),
                                    canManage && jsx('button', {
                                      type: 'button',
                                      className: 'secondary',
                                      style: {padding: '4px 10px', minHeight: '28px', fontSize: '12px'},
                                      disabled: Boolean(runningIp),
                                      onClick: () => runBackup(d.address),
                                      children: runningIp === d.address ? '…' : t('Backup'),
                                    }),
                                  ],
                                }),
                              }),
                            ],
                          }, d.address);
                        }),
                }),
              ],
            }),
          }),
        ],
      }),

      // Version History & Diff Viewer Card (when a switch is selected)
      activeDev && jsxs('section', {
        className: 'card tnac-list-card tnac-cb-diff-card',
        children: [
          jsxs('div', {
            className: 'section-heading',
            children: [
              jsxs('div', {
                children: [
                  jsx('h2', {children: `${activeDev.name} (${activeDev.address}) — Config History & Diff`}),
                  diffData?.to && jsxs('p', {
                    className: 'tnac-cb-sub',
                    children: [
                      `Changed by `,
                      jsx('strong', {children: diffData.to.triggered_by || 'system'}),
                      ` · ${triggerLabel(diffData.to.trigger_source)} · `,
                      formatTime ? formatTime(diffData.to.captured_at) : diffData.to.captured_at,
                    ],
                  }),
                ],
              }),
              jsxs('div', {
                className: 'actions',
                children: [
                  diffData && jsx('button', {type: 'button', className: 'secondary', onClick: copyConfig, children: t('Copy Config')}),
                  diffData && jsx('button', {type: 'button', className: 'secondary', onClick: downloadConfig, children: t('Download .cfg')}),
                  jsx('button', {type: 'button', className: 'secondary', onClick: () => setActiveDev(null), children: t('Close')}),
                ],
              }),
            ],
          }),

          okSnaps.length > 0
            ? jsxs(Fragment, {
                children: [
                  jsxs('div', {
                    className: 'tnac-cb-controls',
                    children: [
                      jsxs('label', {
                        children: [
                          jsx('span', {children: t('Compare From')}),
                          jsxs('select', {
                            value: fromId,
                            onChange: e => { setFromId(e.target.value); loadDiff(activeDev.address, e.target.value, toId); },
                            children: [
                              jsx('option', {value: '', children: t('(Initial / Empty)')}),
                              okSnaps.map(s => jsx('option', {
                                value: s.id,
                                children: `${formatTime ? formatTime(s.captured_at) : s.captured_at} · ${s.triggered_by || 'system'} (${s.line_count} lines)`,
                              }, s.id)),
                            ],
                          }),
                        ],
                      }),
                      jsxs('label', {
                        children: [
                          jsx('span', {children: t('To Version')}),
                          jsx('select', {
                            value: toId,
                            onChange: e => { setToId(e.target.value); loadDiff(activeDev.address, fromId, e.target.value); },
                            children: okSnaps.map(s => jsx('option', {
                              value: s.id,
                              children: `${formatTime ? formatTime(s.captured_at) : s.captured_at} · ${s.triggered_by || 'system'} (+${s.lines_added}/-${s.lines_removed})`,
                            }, s.id)),
                          }),
                        ],
                      }),
                      jsxs('div', {
                        className: 'tnac-cb-mode-seg',
                        children: [
                          jsx('button', {
                            type: 'button',
                            className: `secondary${viewMode === 'diff' ? ' is-active' : ''}`,
                            'aria-pressed': viewMode === 'diff' ? 'true' : 'false',
                            onClick: () => setViewMode('diff'),
                            children: t('Diff View'),
                          }),
                          jsx('button', {
                            type: 'button',
                            className: `secondary${viewMode === 'full' ? ' is-active' : ''}`,
                            'aria-pressed': viewMode === 'full' ? 'true' : 'false',
                            onClick: () => setViewMode('full'),
                            children: t('Full Config'),
                          }),
                        ],
                      }),
                    ],
                  }),

                  diffBusy
                    ? jsx('p', {className: 'empty-state', children: t('Computing diff…')})
                    : diffData && viewMode === 'full'
                      ? jsx('pre', {className: 'tnac-cb-full-pre', children: diffData.config_text})
                      : diffData && jsx('div', {
                          className: 'tnac-cb-diff-box',
                          children: diffData.diff.rows.length
                            ? diffData.diff.rows.map((row, idx) => jsxs('div', {
                                className: `tnac-cb-dline d-${row.type}`,
                                children: [
                                  jsx('span', {className: 'ln', children: row.old_line ?? ''}),
                                  jsx('span', {className: 'ln', children: row.new_line ?? ''}),
                                  jsx('span', {className: 'sig', children: row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}),
                                  jsx('code', {children: row.text}),
                                ],
                              }, idx))
                            : jsx('p', {className: 'empty-state', children: t('No differences between the selected versions.')}),
                        }),
                ],
              })
            : jsx('p', {
                className: 'empty-state',
                children: t('No configuration snapshots captured for this switch yet. Configure SSH backup credentials and click Backup.'),
              }),
        ],
      }),

      // Backup Settings Modal
      settingsOpen && draft && jsx('div', {
        className: 'tnac-confirm-backdrop',
        onClick: e => { if (e.target === e.currentTarget && !savingSettings) setSettingsOpen(false); },
        children: jsxs('form', {
          className: 'tnac-rbac-modal tnac-cb-modal',
          role: 'dialog',
          'aria-modal': 'true',
          onSubmit: saveSettings,
          children: [
            jsxs('div', {
              className: 'tnac-rbac-header',
              children: [
                jsx('h3', {children: t('Switch Config Backup Settings')}),
                jsx('button', {type: 'button', className: 'tnac-rbac-close', onClick: () => setSettingsOpen(false), children: '×'}),
              ],
            }),
            jsxs('div', {
              className: 'tnac-rbac-body tnac-cb-form-grid',
              children: [
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: draft.enabled, onChange: e => setDraft({...draft, enabled: e.target.checked})}),
                    jsx('span', {children: t('Enable automated switch config backups')}),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: draft.auto_on_change, onChange: e => setDraft({...draft, auto_on_change: e.target.checked})}),
                    jsx('span', {children: t('Auto-backup when TACACS+ Accounting detects write memory / configure terminal')}),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: draft.redact_secrets, onChange: e => setDraft({...draft, redact_secrets: e.target.checked})}),
                    jsx('span', {children: t('Redact passwords, TACACS keys & SNMP communities before saving')}),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: Boolean(draft.allow_legacy_ssh), onChange: e => setDraft({...draft, allow_legacy_ssh: e.target.checked})}),
                    jsx('span', {children: t('Allow legacy SSH algorithms (DH group1 / AES-CBC, older switches only)')}),
                  ],
                }),
                jsxs('div', {
                  className: 'tnac-cb-two',
                  children: [
                    jsxs('label', {
                      children: [
                        t('SSH Backup Username'),
                        jsx('input', {type: 'text', value: draft.ssh_username, placeholder: 'tnac-backup', onChange: e => setDraft({...draft, ssh_username: e.target.value})}),
                      ],
                    }),
                    jsxs('label', {
                      children: [
                        t('SSH Port'),
                        jsx('input', {type: 'number', min: 1, max: 65535, value: draft.ssh_port, onChange: e => setDraft({...draft, ssh_port: Number(e.target.value)})}),
                      ],
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'tnac-cb-two',
                  children: [
                    jsxs('label', {
                      children: [
                        settings?.has_ssh_password ? t('SSH Password (Saved — leave blank to keep)') : t('SSH Password'),
                        jsx('input', {type: 'password', value: draft.ssh_password, placeholder: '••••••••', onChange: e => setDraft({...draft, ssh_password: e.target.value})}),
                      ],
                    }),
                    jsxs('label', {
                      children: [
                        t('Enable Password (optional)'),
                        jsx('input', {type: 'password', value: draft.enable_password, placeholder: '••••••••', onChange: e => setDraft({...draft, enable_password: e.target.value})}),
                      ],
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'tnac-cb-two',
                  children: [
                    jsxs('label', {
                      children: [
                        t('Vendor Profile'),
                        jsxs('select', {
                          value: draft.vendor_profile,
                          onChange: e => setDraft({...draft, vendor_profile: e.target.value}),
                          children: [
                            jsx('option', {value: 'cisco_ios', children: 'Cisco IOS / IOS-XE'}),
                            jsx('option', {value: 'fortigate', children: 'FortiGate (FortiOS)'}),
                            jsx('option', {value: 'aruba_oscx', children: 'Aruba OS-CX'}),
                            jsx('option', {value: 'generic', children: 'Generic SSH'}),
                          ],
                        }),
                      ],
                    }),
                    jsxs('label', {
                      children: [
                        t('Daily Schedule (Cron, UTC+07:00)'),
                        jsx('input', {type: 'text', value: draft.schedule_cron, placeholder: '0 2 * * *', onChange: e => setDraft({...draft, schedule_cron: e.target.value})}),
                      ],
                    }),
                  ],
                }),
                jsxs('label', {
                  children: [
                    t('Max Retained Versions per Switch (1–365)'),
                    jsx('input', {type: 'number', min: 1, max: 365, value: draft.retention_count, onChange: e => setDraft({...draft, retention_count: Number(e.target.value)})}),
                  ],
                }),
              ],
            }),
            jsxs('div', {
              className: 'tnac-rbac-footer',
              children: [
                jsx('span', {style: {fontSize: '12px', color: 'var(--neu-muted)'}, children: t('Credentials are encrypted with AES-256-GCM.')}),
                jsxs('div', {
                  style: {display: 'flex', gap: '8px'},
                  children: [
                    jsx('button', {type: 'button', className: 'secondary', disabled: savingSettings, onClick: () => setSettingsOpen(false), children: t('Cancel')}),
                    jsx('button', {type: 'submit', disabled: savingSettings, children: savingSettings ? t('Saving…') : t('Save Settings')}),
                  ],
                }),
              ],
            }),
          ],
        }),
      }),

      toast && jsx('div', {className: 'tnac-cb-toast', role: 'status', children: toast}),
    ],
  });
};
