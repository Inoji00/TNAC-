import type { UserWebAccessProps, WebAccessProfile, WebAdminsProps } from "./types";
export type { UserWebAccessProps, WebAdminsProps };

type PresetKey = "super_admin" | "soc_viewer" | "site_operator" | "user_helpdesk" | "custom";
type ScopeMode = "all" | "scoped";
type ScopeTab = "groups" | "devices";
type ModalMode = "create" | "edit" | null;
type AdminOperation = "disable" | "enable" | "unlock";

interface WebAdminGroup {
  id: string;
  name: string;
}

interface WebAdminDevice {
  name: string;
  address: string;
}

interface WebAdminMember {
  id: string;
  username: string;
  enabled?: boolean;
  locked?: boolean;
  installation?: boolean;
  device_user?: boolean;
  access?: WebAccessProfile | null;
}

interface WebAdminsPayload {
  actor: string;
  items: WebAdminMember[];
  available_groups?: WebAdminGroup[];
  available_devices?: WebAdminDevice[];
}

interface WebAdminToast {
  text: string;
  error: boolean;
}

interface ConfirmAdminAction {
  member: WebAdminMember;
  operation: AdminOperation;
  label: string;
  danger: boolean;
}

interface PresetMeta {
  label: string;
  desc: string;
  features: string[];
  badgeBg?: string;
  badgeColor?: string;
  badgeBorder?: string;
}

interface AccessSavePayload {
  role_preset: string;
  scope_mode: ScopeMode;
  features?: string[];
  device_group_ids?: string[];
  device_addresses?: string[];
}

interface WebAdminUserRecord {
  id: string;
  username: string;
  editable?: boolean;
  console_permissions?: string[];
  web_access?: WebAccessProfile | null;
}

type ChangeEventLike = { target: { value: string; checked?: boolean } };
type ClickBackdropEvent = { target: EventTarget | null; currentTarget: EventTarget | null };
type SubmitEventLike = { preventDefault: () => void };

globalThis.TnacWebAdmins = function WebAdmins({hooks, jsx, jsxs, vietnamese}: WebAdminsProps) {
  const t = (en: string, vi: string): string => vietnamese ? vi : en;
  const [data, setData] = hooks.useState<WebAdminsPayload | null>(null);
  const [busy, setBusy] = hooks.useState<boolean>(false);
  const [toast, setToast] = hooks.useState<WebAdminToast | null>(null);
  const [modalMode, setModalMode] = hooks.useState<ModalMode>(null); // null | 'create' | 'edit'
  const [editMember, setEditMember] = hooks.useState<WebAdminMember | null>(null);
  const [username, setUsername] = hooks.useState<string>('');
  const [password, setPassword] = hooks.useState<string>('');
  const [showPass, setShowPass] = hooks.useState<boolean>(false);
  const [rolePreset, setRolePreset] = hooks.useState<PresetKey>('super_admin');
  const [features, setFeatures] = hooks.useState<string[]>([]);
  const [scopeMode, setScopeMode] = hooks.useState<ScopeMode>('all');
  const [scopeTab, setScopeTab] = hooks.useState<ScopeTab>('groups'); // 'groups' | 'devices'
  const [groupIds, setGroupIds] = hooks.useState<string[]>([]);
  const [deviceAddrs, setDeviceAddrs] = hooks.useState<string[]>([]);
  const [groupQuery, setGroupQuery] = hooks.useState<string>('');
  const [deviceQuery, setDeviceQuery] = hooks.useState<string>('');
  const [confirmAction, setConfirmAction] = hooks.useState<ConfirmAdminAction | null>(null);
  const endpoint = '/api/web-admins';

  const PRESETS: Record<PresetKey, PresetMeta> = {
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setModalMode(null);
        setConfirmAction(null);
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [modalMode, confirmAction, busy]);

  async function save(fields: Record<string, unknown>, successMsg?: string): Promise<boolean> {
    setBusy(true);
    try {
      const session = await fetch('/api/session', {cache: 'no-store'});
      if (!session.ok) throw Error();
      const {csrf_token} = (await session.json()) as { csrf_token: string };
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

  function applyPreset(presetKey: PresetKey): void {
    setRolePreset(presetKey);
    const p = PRESETS[presetKey] || PRESETS.custom;
    setFeatures([...p.features]);
    if (presetKey === 'super_admin') {
      setScopeMode('all');
      setGroupIds([]);
      setDeviceAddrs([]);
    }
  }

  function openCreate(): void {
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

  function openEdit(member: WebAdminMember): void {
    const acc: WebAccessProfile = member.access || {
      role_preset: 'super_admin',
      features: PRESETS.super_admin.features,
      scope_mode: 'all',
      device_group_ids: [],
      device_addresses: [],
    };
    setEditMember(member);
    const presetKey = (acc.role_preset && acc.role_preset in PRESETS ? acc.role_preset : 'custom') as PresetKey;
    setRolePreset(presetKey);
    setFeatures([...(acc.features || [])]);
    setScopeMode(acc.scope_mode === 'scoped' ? 'scoped' : 'all');
    setScopeTab('groups');
    setGroupIds([...(acc.device_group_ids || [])]);
    setDeviceAddrs([...(acc.device_addresses || [])]);
    setGroupQuery('');
    setDeviceQuery('');
    setModalMode('edit');
  }

  function setModuleLevel(prefix: string, level: string): void {
    setRolePreset('custom');
    setFeatures(prev => {
      const next = prev.filter(f => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== 'system.manage');
      if (level === 'view') next.push(`${prefix}.view`);
      if (level === 'manage') next.push(`${prefix}.view`, `${prefix}.manage`);
      return next;
    });
  }

  function toggleFeature(feat: string): void {
    setRolePreset('custom');
    setFeatures(prev => {
      const cleaned = prev.filter(f => f !== 'system.manage');
      return cleaned.includes(feat) ? cleaned.filter(f => f !== feat) : [...cleaned, feat];
    });
  }

  function toggleId(list: string[], setter: (next: string[]) => void, id: string): void {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  function buildAccessPayload(): AccessSavePayload {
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

  async function handleModalSubmit(e: SubmitEventLike): Promise<void> {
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

  function roleBadge(member: WebAdminMember) {
    const acc = member.access || {role_preset: 'super_admin', features: PRESETS.super_admin.features};
    const meta = (acc.role_preset && acc.role_preset in PRESETS ? PRESETS[acc.role_preset as PresetKey] : PRESETS.custom);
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

  function scopeBadge(member: WebAdminMember) {
    const acc = member.access || {scope_mode: 'all'};
    if (acc.scope_mode !== 'scoped') {
      return jsx('span', {style: {fontSize: '12px', color: '#475569'}, children: t('All devices', 'Tất cả thiết bị')});
    }
    const gc = (acc.device_group_ids || []).length;
    const dc = (acc.device_addresses || []).length;
    const parts: string[] = [];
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

  function statusBadge(m: WebAdminMember) {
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

  function actionBtn(member: WebAdminMember, operation: AdminOperation, label: string, danger: boolean) {
    return jsx('button', {
      type: 'button',
      className: danger ? 'danger' : 'secondary',
      disabled: busy || member.id === data?.actor,
      onClick: () => setConfirmAction({member, operation, label, danger}),
      children: label,
    }, operation);
  }

  function levelOf(prefix: string): string {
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
      onClick: (e: ClickBackdropEvent) => { if (e.target === e.currentTarget && !busy) setModalMode(null); },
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
                  : t(`Edit Access — ${editMember?.username ?? ''}`, `Phân quyền — ${editMember?.username ?? ''}`),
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
                        onChange: (e: ChangeEventLike) => setUsername(e.target.value),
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
                            onChange: (e: ChangeEventLike) => setPassword(e.target.value),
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
                  jsxs('span', {
                    style: {display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 700, color: '#475569', marginRight: '4px'},
                    children: [
                      t('Role:', 'Vai trò:'),
                      jsx(globalThis.TnacInfoTip, {
                        hooks, jsx, jsxs,
                        text: t('Pick a quick role preset or switch to Custom for per-module permissions.', 'Chọn mẫu quyền nhanh hoặc Tùy chỉnh để cấp quyền từng mục.'),
                      }),
                    ],
                  }),
                  ...(['super_admin', 'soc_viewer', 'custom'] as PresetKey[]).map(key => {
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
                          jsxs('div', {
                            className: 'tnac-rbac-panel-title',
                            style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                            children: [
                              t('Feature Permissions', 'Quyền tính năng'),
                              jsx(globalThis.TnacInfoTip, {
                                hooks, jsx, jsxs,
                                text: t('Controls which console screens this account can view or modify.', 'Quy định các màn hình Web Console tài khoản này được xem hoặc sửa.'),
                              }),
                            ],
                          }),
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
                            ['network', t('Network Devices', 'Thiết bị mạng')],
                            ['identity', t('Identity & Access', 'Danh tính & Truy cập')],
                            ['device_access', t('Device Permissions', 'Quyền thiết bị')],
                          ].map(([prefix, label]) => jsxs('div', {
                            className: 'tnac-rbac-row',
                            children: [
                              jsx('span', {style: {fontWeight: 600}, children: label}),
                              jsx('select', {
                                'aria-label': label,
                                value: levelOf(prefix),
                                onChange: (e: ChangeEventLike) => setModuleLevel(prefix, e.target.value),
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
                              jsx('span', {style: {fontWeight: 600}, children: t('Logs & Monitoring (View)', 'Nhật ký & Giám sát (Chỉ xem)')}),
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
                          jsxs('div', {
                            className: 'tnac-rbac-panel-title',
                            style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                            children: [
                              t('Device Scope', 'Phạm vi thiết bị'),
                              jsx(globalThis.TnacInfoTip, {
                                hooks, jsx, jsxs,
                                text: t('Restricts visible switches across Overview, Devices, Config Backups, Logs, and Syslog.', 'Giới hạn switch được thấy ở Tổng quan, Thiết bị, Sao lưu, Logs và Syslog.'),
                              }),
                            ],
                          }),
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
                                            onChange: (e: ChangeEventLike) => setGroupQuery(e.target.value),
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
                                            onChange: (e: ChangeEventLike) => setDeviceQuery(e.target.value),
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
      onClick: (e: ClickBackdropEvent) => { if (e.target === e.currentTarget && !busy) setConfirmAction(null); },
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

globalThis.TnacUserWebAccessCell = function UserWebAccessCell({hooks, jsx, jsxs, user: rawUser, self, vietnamese, onSaved}: UserWebAccessProps) {
  const user = rawUser as WebAdminUserRecord;
  const t = (en: string, vi: string): string => vietnamese ? vi : en;
  const [open, setOpen] = hooks.useState<boolean>(false);
  const [busy, setBusy] = hooks.useState<boolean>(false);
  const [err, setErr] = hooks.useState<string>('');
  const [enabled, setEnabled] = hooks.useState<boolean>(false);
  const [rolePreset, setRolePreset] = hooks.useState<'super_admin' | 'soc_viewer' | 'custom'>('soc_viewer');
  const [features, setFeatures] = hooks.useState<string[]>([]);
  const [scopeMode, setScopeMode] = hooks.useState<ScopeMode>('all');
  const [scopeTab, setScopeTab] = hooks.useState<ScopeTab>('groups');
  const [groupIds, setGroupIds] = hooks.useState<string[]>([]);
  const [deviceAddrs, setDeviceAddrs] = hooks.useState<string[]>([]);
  const [availGroups, setAvailGroups] = hooks.useState<WebAdminGroup[]>([]);
  const [availDevices, setAvailDevices] = hooks.useState<WebAdminDevice[]>([]);
  const [groupQuery, setGroupQuery] = hooks.useState<string>('');
  const [deviceQuery, setDeviceQuery] = hooks.useState<string>('');

  const PRESETS: Record<'super_admin' | 'soc_viewer' | 'custom', PresetMeta> = {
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
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) setOpen(false); };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [open, busy]);

  function applyPreset(key: 'super_admin' | 'soc_viewer' | 'custom'): void {
    setRolePreset(key);
    setFeatures([...(PRESETS[key] || PRESETS.custom).features]);
    if (key === 'super_admin') {
      setScopeMode('all');
      setGroupIds([]);
      setDeviceAddrs([]);
    }
  }

  async function openModal(): Promise<void> {
    setErr('');
    setEnabled(!!acc);
    if (acc) {
      const p: 'super_admin' | 'soc_viewer' | 'custom' =
        acc.role_preset === 'super_admin' || acc.role_preset === 'soc_viewer' || acc.role_preset === 'custom'
          ? acc.role_preset
          : 'custom';
      setRolePreset(p);
      setFeatures([...(acc.features || PRESETS[p].features)]);
      setScopeMode(acc.scope_mode === 'scoped' ? 'scoped' : 'all');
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
        const d = (await res.json()) as WebAdminsPayload;
        setAvailGroups(d.available_groups || []);
        setAvailDevices(d.available_devices || []);
      }
    } catch {}
  }

  function levelOf(prefix: string): string {
    if (features.includes(`${prefix}.manage`)) return 'manage';
    if (features.includes(`${prefix}.view`)) return 'view';
    return 'none';
  }

  function setModuleLevel(prefix: string, level: string): void {
    setRolePreset('custom');
    setFeatures(prev => {
      const next = prev.filter(f => f !== `${prefix}.view` && f !== `${prefix}.manage` && f !== 'system.manage');
      if (level === 'view') next.push(`${prefix}.view`);
      if (level === 'manage') next.push(`${prefix}.view`, `${prefix}.manage`);
      return next;
    });
  }

  function toggleFeature(feat: string): void {
    setRolePreset('custom');
    setFeatures(prev => {
      const cleaned = prev.filter(f => f !== 'system.manage');
      return cleaned.includes(feat) ? cleaned.filter(f => f !== feat) : [...cleaned, feat];
    });
  }

  function toggleId(list: string[], setter: (next: string[]) => void, id: string): void {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  async function submit(e: SubmitEventLike): Promise<void> {
    e.preventDefault();
    setErr('');
    const body: { subject: string; enabled: boolean; access?: AccessSavePayload } = {subject: user.id, enabled};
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
        onClick: (e: ClickBackdropEvent) => { if (e.target === e.currentTarget && !busy) setOpen(false); },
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
                        jsx('input', {type: 'checkbox', checked: enabled, onChange: (e: ChangeEventLike) => setEnabled(Boolean(e.target.checked))}),
                        t('Allow Web Console sign-in', 'Cho phép đăng nhập Web Console'),
                      ],
                    }),
                    enabled && (['super_admin', 'soc_viewer', 'custom'] as ('super_admin' | 'soc_viewer' | 'custom')[]).map(key => jsx('button', {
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
                              jsxs('div', {
                            className: 'tnac-rbac-panel-title',
                            style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                            children: [
                              t('Feature Permissions', 'Quyền tính năng'),
                              jsx(globalThis.TnacInfoTip, {
                                hooks, jsx, jsxs,
                                text: t('Controls which console screens this account can view or modify.', 'Quy định các màn hình Web Console tài khoản này được xem hoặc sửa.'),
                              }),
                            ],
                          }),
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
                                    onChange: (e: ChangeEventLike) => setModuleLevel(prefix, e.target.value),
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
                                  jsx('span', {style: {fontWeight: 600}, children: t('Logs & Monitoring (View)', 'Nhật ký & Giám sát (Chỉ xem)')}),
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
                              jsxs('div', {
                            className: 'tnac-rbac-panel-title',
                            style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                            children: [
                              t('Device Scope', 'Phạm vi thiết bị'),
                              jsx(globalThis.TnacInfoTip, {
                                hooks, jsx, jsxs,
                                text: t('Restricts visible switches across Overview, Devices, Config Backups, Logs, and Syslog.', 'Giới hạn switch được thấy ở Tổng quan, Thiết bị, Sao lưu, Logs và Syslog.'),
                              }),
                            ],
                          }),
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
                                              jsx('input', {value: groupQuery, onChange: (e: ChangeEventLike) => setGroupQuery(e.target.value), placeholder: t('Filter groups...', 'Tìm group...'), style: {margin: 0, padding: '6px 9px', fontSize: '12px'}}),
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
                                              jsx('input', {value: deviceQuery, onChange: (e: ChangeEventLike) => setDeviceQuery(e.target.value), placeholder: t('Filter name or IP...', 'Tìm tên hoặc IP...'), style: {margin: 0, padding: '6px 9px', fontSize: '12px'}}),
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
