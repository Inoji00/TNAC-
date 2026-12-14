globalThis.TnacDeviceAccessMappings = function DeviceAccessConsole({hooks, jsx, jsxs, vietnamese, mode = 'groups'}) {
  const t = (en, vi) => vietnamese ? vi : en;
  const [groups, setGroups] = hooks.useState([]);
  const [readOnly, setReadOnly] = hooks.useState(false);
  const [allDevices, setAllDevices] = hooks.useState([]);
  const [deviceGroups, setDeviceGroups] = hooks.useState([]);
  const [identityGroups, setIdentityGroups] = hooks.useState([]);
  const [busy, setBusy] = hooks.useState(false);
  const [notice, setNotice] = hooks.useState('');

  // Device Groups view state (mode === 'groups')
  const [view, setView] = hooks.useState('list');
  const [editingId, setEditingId] = hooks.useState(null);
  const [name, setName] = hooks.useState('');
  const [desc, setDesc] = hooks.useState('');
  const [secret, setSecret] = hooks.useState('');
  const [showKey, setShowKey] = hooks.useState(false);
  const [preservedMappings, setPreservedMappings] = hooks.useState([]);
  const [selectedDevices, setSelectedDevices] = hooks.useState([]);
  const [revealModal, setRevealModal] = hooks.useState(null); // {group, password, secret, error}
  const [confirmModal, setConfirmModal] = hooks.useState(null); // {title, target, message, danger, onConfirm}
  const [modal, setModal] = hooks.useState(null); // null | 'add-devices' | 'create-device'
  const [deviceSearch, setDeviceSearch] = hooks.useState('');
  const [showNewDevKey, setShowNewDevKey] = hooks.useState(false);
  const [newDev, setNewDev] = hooks.useState({
    name: '', address: '', description: '', location_id: '', device_type_id: '', enabled: true, secret: '',
  });

  // Access Mappings view state (mode === 'mappings')
  const [tab, setTab] = hooks.useState('groups'); // 'groups' | 'devices'
  const [mapFilter, setMapFilter] = hooks.useState('');
  const [editingTarget, setEditingTarget] = hooks.useState(null); // {kind:'group'|'device', item}
  const [editMappings, setEditMappings] = hooks.useState([]);

  async function load() {
    const [gRes, dRes, dgRes, iRes] = await Promise.all([
      fetch('/api/device-access-groups', {cache: 'no-store'}),
      fetch('/api/devices?limit=200', {cache: 'no-store'}),
      fetch('/api/device-groups', {cache: 'no-store'}),
      fetch('/api/inventory', {cache: 'no-store'}),
    ]);
    if (!gRes.ok) throw Error();
    const gData = await gRes.json();
    setGroups(gData.groups || []);
    setReadOnly(Boolean(gData.read_only));
    if (dRes.ok) setAllDevices((await dRes.json()).devices || []);
    if (dgRes.ok) setDeviceGroups((await dgRes.json()).groups || []);
    if (iRes.ok) setIdentityGroups(((await iRes.json()).groups || []).map(x => x.name));
  }

  hooks.useEffect(() => {
    setNotice('');
    setEditingTarget(null);
    setView('list');
    setModal(null);
    setRevealModal(null);
    setConfirmModal(null);
    load().catch(() => setNotice(t('Unable to load data.', 'Không tải được dữ liệu.')));
  }, [mode]);

  hooks.useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function apiPost(url, payload) {
    const session = await fetch('/api/session', {cache: 'no-store'});
    if (!session.ok) throw Error();
    const {csrf_token} = await session.json();
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf_token},
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'request failed');
    return body;
  }

  function genKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=';
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => chars[b % chars.length]).join('');
  }

  async function copyText(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice(t('Key copied.', 'Đã sao chép khóa.'));
    } catch {
      setNotice(t('Clipboard unavailable.', 'Không truy cập được bộ nhớ tạm.'));
    }
  }

  function privLabel(p, m) {
    if (m === 'read_only') return t('1 — Read-only (show)', '1 — Chỉ đọc (show)');
    if (p === 15) return t('15 — Privileged EXEC', '15 — Privileged EXEC');
    if (p === 1) return t('1 — User EXEC', '1 — User EXEC');
    return String(p);
  }

  const groupById = Object.fromEntries(groups.map(g => [g.id, g.name]));
  const locations = deviceGroups.filter(g => g.kind === 'location');
  const deviceTypes = deviceGroups.filter(g => g.kind === 'device_type');

  const overlayStyle = {
    position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px',
  };
  const modalBoxStyle = {
    background: 'var(--surface, #fff)', color: 'var(--text, #111827)',
    borderRadius: '10px', width: '100%', maxWidth: '680px', maxHeight: '88vh',
    overflowY: 'auto', padding: '20px 24px', boxShadow: '0 20px 45px rgba(0,0,0,0.2)',
  };
  const mintBtnStyle = {
    background: '#e6f4ef', color: '#0f6d52', border: '1px solid #c5e6da',
    fontWeight: 600, padding: '8px 14px', borderRadius: '6px', cursor: 'pointer',
  };

  function keyInputRow({value, onChange, shown, onToggleShow, placeholder, required}) {
    return jsxs('div', {
      style: {display: 'flex', alignItems: 'stretch', gap: '4px'},
      children: [
        jsx('input', {
          type: shown ? 'text' : 'password',
          value,
          required: Boolean(required),
          autoComplete: 'new-password',
          placeholder,
          onChange,
          style: {flex: 1, margin: 0},
        }),
        jsx('button', {
          type: 'button', className: 'secondary', title: t('Copy key', 'Sao chép khóa'),
          onClick: () => copyText(value), style: {padding: '0 10px'}, children: '⧉',
        }),
        jsx('button', {
          type: 'button', className: 'secondary', title: shown ? t('Hide key', 'Ẩn khóa') : t('Show key', 'Hiện khóa'),
          onClick: onToggleShow, style: {padding: '0 10px'}, children: shown ? '🙈' : '👁',
        }),
        jsx('button', {
          type: 'button', title: t('Generate key', 'Tạo khóa ngẫu nhiên'),
          onClick: () => { onChange({target: {value: genKey()}}); if (!shown) onToggleShow(); },
          style: {padding: '0 12px', background: 'var(--neu-info-bg)', color: 'var(--neu-info)', border: '1px solid var(--neu-info-bdr)'},
          children: '🔑',
        }),
      ],
    });
  }

  // ===================== MODE 2: DEVICE ACCESS MAPPINGS =====================
  if (mode === 'mappings') {
    function openMappingEditor(kind, item) {
      setEditingTarget({kind, item});
      const current = (item.access_mappings || []).map(m => ({group: m.group, privilege: m.privilege, mode: m.mode}));
      setEditMappings(current.length ? current : [{group: identityGroups[0] || '', privilege: 15, mode: 'policy'}]);
      setNotice('');
    }

    async function saveMappingEdit(e) {
      e.preventDefault();
      if (!editingTarget) return;
      setBusy(true);
      setNotice('');
      try {
        const cleaned = editMappings
          .filter(m => m.group && m.group.trim())
          .map(m => ({group: m.group.trim(), privilege: Number(m.privilege), mode: m.mode}));
        if (editingTarget.kind === 'group') {
          const g = editingTarget.item;
          await apiPost('/api/device-access-groups', {
            operation: 'save',
            id: g.id,
            name: g.name,
            description: g.description || '',
            secret: '',
            access_mappings: cleaned,
          });
        } else {
          const d = editingTarget.item;
          const first = cleaned[0];
          await apiPost('/api/devices', {
            operation: 'edit',
            address: d.address,
            name: d.name,
            enabled: Boolean(d.enabled),
            secret: '',
            shell_group: first ? first.group : '',
            privilege: first ? first.privilege : 0,
            description: d.description || '',
            location_id: d.location_id || null,
            device_type_id: d.device_type_id || null,
            access_mappings: cleaned,
          });
        }
        await load();
        setEditingTarget(null);
        setEditMappings([]);
        setNotice(t('Access mappings saved.', 'Đã lưu ánh xạ quyền.'));
      } catch {
        setNotice(t('Unable to save mappings. Check duplicate identity groups and permissions.', 'Không lưu được ánh xạ. Kiểm tra nhóm định danh không trùng và quyền thao tác.'));
      } finally {
        setBusy(false);
      }
    }

    const q = mapFilter.trim().toLowerCase();
    const filteredGroups = groups.filter(g => !q || (g.name || '').toLowerCase().includes(q));
    const filteredDevices = allDevices.filter(d => !q || (d.name || '').toLowerCase().includes(q) || (d.address || '').toLowerCase().includes(q));

    return jsxs('section', {className: 'card', children: [
      jsxs('h2', {
        style: {display: 'inline-flex', alignItems: 'center', gap: '8px'},
        children: [
          t('Device Permissions', 'Quyền thiết bị'),
          globalThis.TnacInfoTip && jsx(globalThis.TnacInfoTip, {
            hooks, jsx, jsxs,
            text: t(
              'Maps user groups to EXEC privilege levels (1 = view, 15 = full config). Per-device overrides take priority over group rules.',
              'Ánh xạ nhóm user sang mức quyền EXEC (1 = xem, 15 = toàn quyền). Ghi đè theo thiết bị luôn ưu tiên cao hơn nhóm.'
            ),
          }),
        ],
      }),
      jsx('p', {className: 'hint', children: t(
        'Configure EXEC privilege mappings by Device Group, or set per-device overrides when needed.',
        'Cấu hình ánh xạ quyền EXEC theo từng Nhóm thiết bị, hoặc ghi đè riêng cho từng thiết bị khi cần.'
      )}),
      notice && jsx('p', {className: 'tnac-toast', role: 'status', onClick: () => setNotice(''), children: notice}),
      jsxs('div', {style: {display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center'}, children: [
        jsx('button', {
          type: 'button',
          className: tab === 'groups' ? '' : 'secondary',
          onClick: () => { setTab('groups'); setEditingTarget(null); },
          children: `${t('Group Access Mappings', 'Ánh xạ theo Nhóm thiết bị')} (${groups.length})`,
        }),
        jsx('button', {
          type: 'button',
          className: tab === 'devices' ? '' : 'secondary',
          onClick: () => { setTab('devices'); setEditingTarget(null); },
          children: `${t('Device Overrides', 'Ghi đè theo từng thiết bị')} (${allDevices.length})`,
        }),
        jsx('input', {
          type: 'search',
          value: mapFilter,
          onChange: e => setMapFilter(e.target.value),
          placeholder: tab === 'groups' ? t('Filter device groups...', 'Lọc nhóm thiết bị...') : t('Filter devices by name or IP...', 'Lọc thiết bị theo tên hoặc IP...'),
          style: {marginLeft: 'auto', minWidth: '220px', marginBottom: 0},
        }),
      ]}),
      editingTarget && jsxs('form', {
        onSubmit: saveMappingEdit,
        style: {border: '1px solid var(--border, #d0d7de)', borderRadius: '8px', padding: '14px', marginBottom: '16px'},
        children: [
          jsx('h3', {style: {marginTop: 0}, children: editingTarget.kind === 'group'
            ? `${t('Edit group mappings', 'Sửa ánh xạ cho nhóm')}: ${editingTarget.item.name}`
            : `${t('Edit device override', 'Sửa ghi đè cho thiết bị')}: ${editingTarget.item.name} (${editingTarget.item.address})`}),
          editMappings.map((row, idx) => jsxs('div', {style: {display: 'flex', gap: '8px', marginBottom: '8px', alignItems: 'center'}, children: [
            identityGroups.length > 0
              ? jsxs('select', {
                  value: row.group, required: true, style: {flex: 1, margin: 0},
                  onChange: e => setEditMappings(editMappings.map((m, i) => i === idx ? {...m, group: e.target.value} : m)),
                  children: [
                    jsx('option', {value: '', children: t('Select identity group', 'Chọn nhóm định danh')}),
                    identityGroups.map(g => jsx('option', {value: g, children: g}, g)),
                  ],
                })
              : jsx('input', {
                  value: row.group, required: true, style: {flex: 1, margin: 0},
                  placeholder: t('Identity group', 'Nhóm định danh'),
                  onChange: e => setEditMappings(editMappings.map((m, i) => i === idx ? {...m, group: e.target.value} : m)),
                }),
            jsxs('select', {
              value: row.mode === 'read_only' ? 'ro' : String(row.privilege),
              style: {flex: 1, margin: 0},
              onChange: e => {
                const v = e.target.value;
                setEditMappings(editMappings.map((m, i) => i === idx
                  ? (v === 'ro' ? {...m, privilege: 1, mode: 'read_only'} : {...m, privilege: Number(v), mode: 'policy'})
                  : m));
              },
              children: [
                jsx('option', {value: '15', children: privLabel(15, 'policy')}),
                jsx('option', {value: 'ro', children: privLabel(1, 'read_only')}),
                jsx('option', {value: '1', children: privLabel(1, 'policy')}),
                ...[14,13,12,11,10,9,8,7,6,5,4,3,2].map(n => jsx('option', {value: String(n), children: String(n)}, String(n))),
              ],
            }),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setEditMappings(editMappings.filter((_, i) => i !== idx)), children: t('Remove', 'Xóa')}),
          ]}, String(idx))),
          jsxs('div', {style: {display: 'flex', gap: '8px', marginTop: '10px'}, children: [
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setEditMappings([...editMappings, {group: '', privilege: 15, mode: 'policy'}]), children: t('+ Add group mapping', '+ Thêm ánh xạ nhóm')}),
            jsx('button', {type: 'submit', disabled: busy, children: t('Save Changes', 'Lưu thay đổi')}),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => { setEditingTarget(null); setEditMappings([]); }, children: t('Cancel', 'Hủy')}),
          ]}),
        ],
      }),
      tab === 'groups'
        ? jsxs('table', {children: [
            jsx('thead', {children: jsx('tr', {children: [
              t('Device Group', 'Nhóm thiết bị'),
              t('Devices', 'Số thiết bị'),
              t('Access Mappings', 'Ánh xạ quyền EXEC'),
              !readOnly && t('Actions', 'Thao tác'),
            ].filter(Boolean).map(h => jsx('th', {scope: 'col', children: h}, h))})}),
            jsx('tbody', {children: filteredGroups.length === 0
              ? jsx('tr', {children: jsx('td', {colSpan: readOnly ? 3 : 4, children: t('No device groups yet. Create one under Network Devices → Device Groups.', 'Chưa có nhóm thiết bị. Tạo nhóm tại Thiết bị mạng → Nhóm thiết bị.')})})
              : filteredGroups.map(g => jsxs('tr', {children: [
                  jsx('td', {children: jsx('strong', {children: g.name})}),
                  jsx('td', {children: String((g.devices || []).length)}),
                  jsx('td', {children: (g.access_mappings || []).length
                    ? g.access_mappings.map(m => `${m.group}: ${privLabel(m.privilege, m.mode)}`).join(', ')
                    : t('No mappings', 'Chưa cấu hình')}),
                  !readOnly && jsx('td', {children: jsx('button', {type: 'button', disabled: busy, onClick: () => openMappingEditor('group', g), children: t('Edit mappings', 'Sửa ánh xạ')})}),
                ]}, g.id))}),
          ]})
        : jsxs('table', {children: [
            jsx('thead', {children: jsx('tr', {children: [
              t('Device', 'Thiết bị'),
              t('Address', 'IPv4'),
              t('Device Group', 'Nhóm thiết bị'),
              t('Device Override Mappings', 'Ánh xạ ghi đè riêng'),
              t('Actions', 'Thao tác'),
            ].map(h => jsx('th', {scope: 'col', children: h}, h))})}),
            jsx('tbody', {children: filteredDevices.length === 0
              ? jsx('tr', {children: jsx('td', {colSpan: 5, children: t('No matching devices.', 'Không có thiết bị phù hợp.')})})
              : filteredDevices.map(d => jsxs('tr', {children: [
                  jsx('td', {children: jsx('strong', {children: d.name})}),
                  jsx('td', {children: d.address}),
                  jsx('td', {children: d.access_group_id ? (groupById[d.access_group_id] || '—') : '—'}),
                  jsx('td', {children: (d.access_mappings || []).length
                    ? d.access_mappings.map(m => `${m.group}: ${privLabel(m.privilege, m.mode)}`).join(', ')
                    : (d.access_group_id ? t('Inherits from group', 'Thừa hưởng từ nhóm') : t('No mappings', 'Chưa cấu hình'))}),
                  jsx('td', {children: jsx('button', {type: 'button', disabled: busy, onClick: () => openMappingEditor('device', d), children: t('Edit mappings', 'Sửa ánh xạ')})}),
                ]}, d.address))}),
          ]}),
    ]});
  }

  // ===================== MODE 1: NETWORK RESOURCES -> DEVICE GROUPS =====================
  function openNewGroup() {
    setEditingId(null);
    setName('');
    setDesc('');
    setSecret('');
    setShowKey(false);
    setPreservedMappings([]);
    setSelectedDevices([]);
    setNotice('');
    setView('form');
  }

  function openEditGroup(g) {
    setEditingId(g.id);
    setName(g.name);
    setDesc(g.description || '');
    setSecret('');
    setShowKey(false);
    setPreservedMappings(g.access_mappings || []);
    setSelectedDevices((g.devices || []).map(d => ({...d})));
    setNotice('');
    setView('form');
  }

  async function performSaveGroup() {
    setBusy(true);
    setNotice('');
    try {
      await apiPost('/api/device-access-groups', {
        operation: 'save',
        id: editingId,
        name: name.trim(),
        description: desc,
        secret: secret.trim(),
        access_mappings: preservedMappings,
        device_addresses: selectedDevices.map(d => d.address),
      });
      await load();
      setView('list');
      setNotice(t('Device group saved.', 'Đã lưu nhóm thiết bị.'));
    } catch {
      setNotice(t('Unable to save group. Check unique name and TACACS+ key (14-128 ASCII).', 'Không lưu được nhóm. Kiểm tra tên không trùng và khóa TACACS+ (14-128 ký tự ASCII).'));
    } finally {
      setBusy(false);
    }
  }

  function saveGroup(e) {
    e.preventDefault();
    if (editingId && secret.trim()) {
      setConfirmModal({
        title: t('Update group TACACS+ key?', 'Đổi khóa TACACS+ của nhóm?'),
        target: name.trim(),
        message: t(
          'The new key takes effect immediately for all devices inheriting this group key.',
          'Khóa mới sẽ có hiệu lực ngay với mọi thiết bị đang dùng khóa chung của nhóm.'
        ),
        danger: false,
        onConfirm: () => { setConfirmModal(null); performSaveGroup(); },
      });
      return;
    }
    performSaveGroup();
  }

  function deleteGroup(g) {
    if ((g.devices || []).length > 0) {
      setNotice(t('Remove all devices from this group before deleting it.', 'Gỡ toàn bộ thiết bị khỏi nhóm trước khi xóa.'));
      return;
    }
    setConfirmModal({
      title: t('Delete device group?', 'Xóa nhóm thiết bị?'),
      target: g.name,
      message: t('This removes the group and its stored shared key permanently.', 'Thao tác này sẽ xóa vĩnh viễn nhóm và khóa chia sẻ đã lưu.'),
      danger: true,
      onConfirm: async () => {
        setConfirmModal(null);
        setBusy(true);
        try {
          await apiPost('/api/device-access-groups', {operation: 'delete', id: g.id});
          await load();
          setNotice(t('Group deleted.', 'Đã xóa nhóm.'));
        } catch {
          setNotice(t('Unable to delete group.', 'Không xóa được nhóm.'));
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function openRevealModal(g) {
    setRevealModal({group: g, password: '', secret: '', error: ''});
  }

  async function submitReveal(e) {
    e.preventDefault();
    if (!revealModal || !revealModal.password) return;
    setBusy(true);
    try {
      const res = await apiPost('/api/device-access-groups', {
        operation: 'reveal', id: revealModal.group.id, password: revealModal.password,
      });
      const gid = revealModal.group.id;
      setRevealModal({group: revealModal.group, password: '', secret: res.secret, error: ''});
      setTimeout(() => setRevealModal(cur => cur && cur.group.id === gid && cur.secret ? null : cur), 30000);
    } catch {
      setRevealModal({...revealModal, password: '', error: t('Password verification failed or permission denied.', 'Mật khẩu không đúng hoặc không có quyền xem khóa.')});
    } finally {
      setBusy(false);
    }
  }

  function addExistingDeviceToDraft(d) {
    const apply = () => {
      if (!selectedDevices.some(x => x.address === d.address)) {
        setSelectedDevices([...selectedDevices, {
          address: d.address, name: d.name, enabled: d.enabled, has_own_secret: d.has_own_secret,
        }]);
      }
    };
    if (d.access_group_id && d.access_group_id !== editingId) {
      const otherName = groupById[d.access_group_id] || d.access_group_id;
      setConfirmModal({
        title: t('Move device to this group?', 'Chuyển thiết bị sang nhóm này?'),
        target: `${d.name} · ${d.address}`,
        message: t(`Currently assigned to ${otherName}. Moving will switch its inherited key and mappings.`, `Đang thuộc nhóm ${otherName}. Chuyển nhóm sẽ đổi khóa và quyền thừa hưởng của thiết bị.`),
        danger: false,
        onConfirm: () => { setConfirmModal(null); apply(); },
      });
      return;
    }
    apply();
  }

  function removeDeviceFromDraft(d) {
    if (!d.has_own_secret) {
      setConfirmModal({
        title: t('Remove device without own key?', 'Gỡ thiết bị chưa có khóa riêng?'),
        target: `${d.name} · ${d.address}`,
        message: t(
          'This device has no per-device TACACS+ key and will stop authenticating until assigned to another group or given its own key.',
          'Thiết bị này chưa có khóa riêng và sẽ không xác thực được cho tới khi gán nhóm khác hoặc nhập khóa riêng.'
        ),
        danger: true,
        onConfirm: () => {
          setConfirmModal(null);
          setSelectedDevices(selectedDevices.filter(x => x.address !== d.address));
        },
      });
      return;
    }
    setSelectedDevices(selectedDevices.filter(x => x.address !== d.address));
  }

  async function createNewDevice(e) {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      await apiPost('/api/devices', {
        operation: 'create',
        name: newDev.name.trim(),
        address: newDev.address.trim(),
        description: newDev.description,
        location_id: newDev.location_id || null,
        device_type_id: newDev.device_type_id || null,
        enabled: Boolean(newDev.enabled),
        secret: newDev.secret.trim(),
        shell_group: '',
        privilege: 0,
        access_mappings: [],
        ...(editingId ? {access_group_id: editingId} : {}),
      });
      const created = {
        address: newDev.address.trim(),
        name: newDev.name.trim(),
        enabled: Boolean(newDev.enabled),
        has_own_secret: Boolean(newDev.secret.trim()),
      };
      await load();
      if (!selectedDevices.some(x => x.address === created.address)) {
        setSelectedDevices([...selectedDevices, created]);
      }
      setNewDev({name: '', address: '', description: '', location_id: '', device_type_id: '', enabled: true, secret: ''});
      setShowNewDevKey(false);
      setModal(null);
      setNotice(t('Device created and added to group.', 'Đã tạo thiết bị và thêm vào nhóm.'));
    } catch {
      setNotice(t('Unable to create device. Check unique IPv4, name and key.', 'Không tạo được thiết bị. Kiểm tra IPv4 chưa trùng, tên và khóa.'));
    } finally {
      setBusy(false);
    }
  }

  function renderAddDevicesModal() {
    if (modal !== 'add-devices') return null;
    const selectedSet = new Set(selectedDevices.map(d => d.address));
    const q = deviceSearch.trim().toLowerCase();
    const candidates = allDevices.filter(d =>
      !selectedSet.has(d.address) &&
      (!q || (d.name || '').toLowerCase().includes(q) || (d.address || '').toLowerCase().includes(q))
    );
    return jsx('div', {
      style: overlayStyle,
      onClick: e => { if (e.target === e.currentTarget) setModal(null); },
      children: jsxs('div', {
        style: {...modalBoxStyle, maxWidth: '580px'},
        children: [
          jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid var(--border, #e5e7eb)'}, children: [
            jsx('h3', {style: {margin: 0}, children: t('Add Devices', 'Thêm thiết bị')}),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setModal(null), style: {border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer'}, children: '×'}),
          ]}),
          jsxs('div', {style: {display: 'flex', gap: '8px', marginTop: '14px'}, children: [
            jsx('input', {
              type: 'search',
              value: deviceSearch,
              onChange: e => setDeviceSearch(e.target.value),
              placeholder: t('Search devices...', 'Tìm thiết bị...'),
              style: {flex: 1, margin: 0},
            }),
            jsx('button', {
              type: 'button',
              style: mintBtnStyle,
              onClick: () => { setModal('create-device'); setNotice(''); },
              children: t('+ New', '+ Tạo mới'),
            }),
          ]}),
          jsx('div', {
            style: {marginTop: '14px', maxHeight: '340px', overflowY: 'auto'},
            children: candidates.length === 0
              ? jsx('p', {className: 'hint', style: {textAlign: 'center', padding: '24px 0'}, children: t('No devices found. Click + New to create one.', 'Không có thiết bị phù hợp. Bấm + Tạo mới để thêm thiết bị.')})
              : jsxs('table', {children: [
                  jsx('tbody', {children: candidates.map(d => jsxs('tr', {children: [
                    jsxs('td', {children: [
                      jsx('strong', {children: d.name}),
                      jsx('div', {className: 'hint', style: {fontSize: '12px'}, children: d.address}),
                    ]}),
                    jsx('td', {children: d.access_group_id && d.access_group_id !== editingId
                      ? jsx('span', {className: 'badge', children: `${t('In:', 'Thuộc:')} ${groupById[d.access_group_id] || ''}`})
                      : null}),
                    jsx('td', {style: {textAlign: 'right'}, children: jsx('button', {
                      type: 'button', style: mintBtnStyle,
                      onClick: () => addExistingDeviceToDraft(d),
                      children: t('+ Add', '+ Thêm'),
                    })}),
                  ]}, d.address))}),
                ]}),
          }),
        ],
      }),
    });
  }

  function renderCreateDeviceModal() {
    if (modal !== 'create-device') return null;
    return jsx('div', {
      style: overlayStyle,
      onClick: e => { if (e.target === e.currentTarget) setModal('add-devices'); },
      children: jsxs('form', {
        style: modalBoxStyle,
        onSubmit: createNewDevice,
        children: [
          jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid var(--border, #e5e7eb)'}, children: [
            jsx('h3', {style: {margin: 0}, children: t('Create Device', 'Tạo thiết bị mới')}),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setModal('add-devices'), style: {border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer'}, children: '×'}),
          ]}),
          jsxs('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', marginTop: '16px'}, children: [
            jsxs('div', {style: {display: 'flex', flexDirection: 'column', gap: '12px'}, children: [
              jsxs('label', {children: [
                t('Name *', 'Tên thiết bị *'),
                jsx('input', {value: newDev.name, required: true, maxLength: 64, placeholder: 'e.g. core-sw-01', onChange: e => setNewDev({...newDev, name: e.target.value})}),
              ]}),
              jsxs('label', {children: [
                t('Source IPv4 *', 'Địa chỉ IPv4 *'),
                jsx('input', {value: newDev.address, required: true, placeholder: 'e.g. 192.0.2.10', onChange: e => setNewDev({...newDev, address: e.target.value})}),
              ]}),
              jsxs('label', {children: [
                t('Description', 'Mô tả'),
                jsx('textarea', {rows: 3, value: newDev.description, maxLength: 256, placeholder: t('Optional description', 'Mô tả (tùy chọn)'), onChange: e => setNewDev({...newDev, description: e.target.value})}),
              ]}),
              jsxs('label', {children: [
                t('Location', 'Vị trí'),
                jsxs('select', {value: newDev.location_id, onChange: e => setNewDev({...newDev, location_id: e.target.value}), children: [
                  jsx('option', {value: '', children: t('Unassigned', 'Chưa gán')}),
                  locations.map(l => jsx('option', {value: l.id, children: l.name}, l.id)),
                ]}),
              ]}),
              jsxs('label', {children: [
                t('Device Type', 'Loại thiết bị'),
                jsxs('select', {value: newDev.device_type_id, onChange: e => setNewDev({...newDev, device_type_id: e.target.value}), children: [
                  jsx('option', {value: '', children: t('Unassigned', 'Chưa gán')}),
                  deviceTypes.map(dt => jsx('option', {value: dt.id, children: dt.name}, dt.id)),
                ]}),
              ]}),
            ]}),
            jsxs('div', {style: {display: 'flex', flexDirection: 'column', gap: '14px'}, children: [
              jsxs('div', {children: [
                jsx('strong', {style: {display: 'block', marginBottom: '8px'}, children: t('Protocol Support', 'Giao thức hỗ trợ')}),
                jsxs('label', {style: {display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer'}, children: [
                  jsx('input', {type: 'checkbox', checked: newDev.enabled, onChange: e => setNewDev({...newDev, enabled: e.target.checked})}),
                  jsx('span', {children: 'TACACS+'}),
                ]}),
                jsx('small', {className: 'hint', children: t('When disabled, device is excluded from TACACS+ AAA processing.', 'Khi tắt, thiết bị sẽ bị chặn khỏi mọi yêu cầu TACACS+.')}),
              ]}),
              jsxs('div', {children: [
                jsxs('strong', {
                  style: {display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '6px'},
                  children: [
                    t('TACACS+ Key', 'Khóa TACACS+'),
                    globalThis.TnacInfoTip && jsx(globalThis.TnacInfoTip, {
                      hooks, jsx, jsxs,
                      text: t('Shared AES-256-GCM encrypted secret inherited by every switch in this group unless overridden.', 'Khóa chia sẻ mã hóa AES-256-GCM dùng chung cho mọi switch trong nhóm (trừ khi có khóa riêng).'),
                    }),
                  ],
                }),
                keyInputRow({
                  value: newDev.secret,
                  onChange: e => setNewDev({...newDev, secret: e.target.value}),
                  shown: showNewDevKey,
                  onToggleShow: () => setShowNewDevKey(!showNewDevKey),
                  placeholder: t('Shared secret (optional)', 'Khóa chia sẻ (tùy chọn)'),
                  required: false,
                }),
                jsx('small', {className: 'hint', children: t('Optional — inherits from group key', 'Tùy chọn — để trống để dùng khóa chung của nhóm')}),
              ]}),
            ]}),
          ]}),
          jsxs('div', {style: {display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px', paddingTop: '12px', borderTop: '1px solid var(--border, #e5e7eb)'}, children: [
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setModal('add-devices'), children: t('Cancel', 'Hủy')}),
            jsx('button', {type: 'submit', disabled: busy, children: t('Create Device', 'Tạo thiết bị')}),
          ]}),
        ],
      }),
    });
  }

  function renderRevealModal() {
    if (!revealModal) return null;
    return jsx('div', {
      className: 'tnac-confirm-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      onClick: e => { if (e.target === e.currentTarget && !busy) setRevealModal(null); },
      children: jsxs('div', {
        className: 'tnac-confirm-modal',
        children: [
          jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}, children: [
            jsx('h3', {style: {margin: 0}, children: t('Reveal group TACACS+ key', 'Xem khóa TACACS+ của nhóm')}),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setRevealModal(null), style: {border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer'}, children: '×'}),
          ]}),
          jsx('p', {className: 'hint', style: {marginTop: 0, marginBottom: '12px'}, children: `${t('Group', 'Nhóm')}: ${revealModal.group.name}`}),
          revealModal.secret
            ? jsxs('div', {children: [
                jsxs('div', {
                  style: {display: 'flex', gap: '8px', alignItems: 'center', padding: '10px 12px', borderRadius: '8px', background: 'rgba(16,185,129,.08)', border: '1px solid rgba(16,185,129,.3)', marginBottom: '10px'},
                  children: [
                    jsx('code', {style: {flex: 1, wordBreak: 'break-all', fontSize: '14px'}, children: revealModal.secret}),
                    jsx('button', {type: 'button', style: mintBtnStyle, onClick: () => copyText(revealModal.secret), children: t('Copy', 'Sao chép')}),
                  ],
                }),
                jsx('small', {className: 'hint', children: t('Hidden automatically after 30 seconds. This disclosure was recorded in Activity Log.', 'Tự động ẩn sau 30 giây. Thao tác xem đã được ghi vào Nhật ký hoạt động.')}),
                jsx('div', {className: 'tnac-confirm-actions', style: {marginTop: '16px'}, children: jsx('button', {type: 'button', onClick: () => setRevealModal(null), children: t('Done', 'Đóng')})}),
              ]})
            : jsxs('form', {
                onSubmit: submitReveal,
                children: [
                  jsxs('label', {children: [
                    t('Current Web password', 'Mật khẩu Web hiện tại'),
                    jsx('input', {
                      type: 'password',
                      value: revealModal.password,
                      required: true,
                      autoFocus: true,
                      autoComplete: 'current-password',
                      placeholder: t('Enter your current password', 'Nhập mật khẩu hiện tại'),
                      onChange: e => setRevealModal({...revealModal, password: e.target.value, error: ''}),
                    }),
                  ]}),
                  revealModal.error && jsx('p', {style: {color: 'var(--neu-danger)', fontSize: '13px', margin: '6px 0 0'}, children: revealModal.error}),
                  jsx('small', {className: 'hint', style: {display: 'block', marginTop: '8px'}, children: t('Disclosure is recorded in Activity Log.', 'Thao tác xem khóa được ghi nhận trong Nhật ký hoạt động.')}),
                  jsxs('div', {className: 'tnac-confirm-actions', style: {marginTop: '16px'}, children: [
                    jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setRevealModal(null), children: t('Cancel', 'Hủy')}),
                    jsx('button', {type: 'submit', disabled: busy, children: t('Verify & Reveal', 'Xác minh & Hiện khóa')}),
                  ]}),
                ],
              }),
        ],
      }),
    });
  }

  function renderConfirmModal() {
    if (!confirmModal) return null;
    return jsx('div', {
      className: 'tnac-confirm-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      onClick: e => { if (e.target === e.currentTarget && !busy) setConfirmModal(null); },
      children: jsxs('div', {
        className: 'tnac-confirm-modal',
        children: [
          jsx('h3', {children: confirmModal.title}),
          confirmModal.target && jsx('p', {className: 'tnac-confirm-target', children: confirmModal.target}),
          confirmModal.message && jsx('p', {className: 'hint', style: {margin: '0 0 18px'}, children: confirmModal.message}),
          jsxs('div', {className: 'tnac-confirm-actions', children: [
            jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setConfirmModal(null), children: t('Cancel', 'Hủy')}),
            jsx('button', {type: 'button', className: confirmModal.danger ? 'tnac-btn-danger' : '', disabled: busy, onClick: confirmModal.onConfirm, children: t('Confirm', 'Xác nhận')}),
          ]}),
        ],
      }),
    });
  }

  if (view === 'form') {
    return jsxs('div', {children: [
      jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}, children: [
        jsx('h2', {style: {margin: 0}, children: editingId ? t('Edit Device Group', 'Sửa nhóm thiết bị') : t('New Device Group', 'Tạo nhóm thiết bị mới')}),
        jsx('button', {type: 'button', className: 'secondary', onClick: () => { setView('list'); setModal(null); }, children: t('← Back to Device Groups', '← Quay lại danh sách nhóm')}),
      ]}),
      notice && jsx('p', {className: 'tnac-toast', role: 'status', onClick: () => setNotice(''), children: notice}),
      jsxs('form', {
        className: 'card',
        onSubmit: saveGroup,
        children: [
          jsxs('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '28px'}, children: [
            jsxs('div', {style: {display: 'flex', flexDirection: 'column', gap: '14px'}, children: [
              jsxs('label', {children: [
                t('Name *', 'Tên nhóm *'),
                jsx('input', {value: name, required: true, maxLength: 64, placeholder: 'e.g. DC-Core-Switches', onChange: e => setName(e.target.value)}),
              ]}),
              jsxs('label', {children: [
                t('Description', 'Mô tả'),
                jsx('textarea', {rows: 3, value: desc, maxLength: 256, placeholder: t('Group description (optional)', 'Mô tả nhóm (tùy chọn)'), onChange: e => setDesc(e.target.value)}),
              ]}),
              jsxs('div', {children: [
                jsxs('strong', {
                  style: {display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '6px'},
                  children: [
                    t('TACACS+ Key', 'Khóa TACACS+'),
                    globalThis.TnacInfoTip && jsx(globalThis.TnacInfoTip, {
                      hooks, jsx, jsxs,
                      text: t('Shared AES-256-GCM encrypted secret inherited by every switch in this group unless overridden.', 'Khóa chia sẻ mã hóa AES-256-GCM dùng chung cho mọi switch trong nhóm (trừ khi có khóa riêng).'),
                    }),
                  ],
                }),
                keyInputRow({
                  value: secret,
                  onChange: e => setSecret(e.target.value),
                  shown: showKey,
                  onToggleShow: () => setShowKey(!showKey),
                  placeholder: editingId ? t('Leave blank to keep current key', 'Để trống để giữ khóa hiện tại') : t('Shared secret (14-128 ASCII)', 'Khóa chia sẻ (14-128 ký tự ASCII)'),
                  required: !editingId,
                }),
                jsx('small', {className: 'hint', children: t('Devices in this group inherit this key unless they have their own.', 'Thiết bị trong nhóm tự thừa hưởng khóa này trừ khi có khóa riêng.')}),
              ]}),
            ]}),
            jsxs('div', {style: {display: 'flex', flexDirection: 'column', gap: '10px'}, children: [
              jsx('strong', {children: `${t('Devices', 'Thiết bị')} (${selectedDevices.length})`}),
              selectedDevices.length === 0
                ? jsx('p', {className: 'hint', style: {margin: '4px 0'}, children: t('No devices in this group', 'Chưa có thiết bị nào trong nhóm này')})
                : jsx('div', {style: {display: 'flex', flexDirection: 'column', gap: '6px'}, children: selectedDevices.map(d => jsxs('div', {
                    style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--border, #e5e7eb)', borderRadius: '6px'},
                    children: [
                      jsxs('div', {children: [
                        jsx('strong', {children: d.name}),
                        ' ',
                        jsx('span', {className: 'hint', children: `(${d.address})`}),
                        jsx('div', {className: 'hint', style: {fontSize: '12px'}, children: d.has_own_secret ? t('Own key override', 'Khóa riêng') : t('Inherits group key', 'Dùng khóa nhóm')}),
                      ]}),
                      jsx('button', {type: 'button', className: 'secondary', onClick: () => removeDeviceFromDraft(d), children: '×'}),
                    ],
                  }, d.address))}),
              jsx('button', {
                type: 'button',
                style: {...mintBtnStyle, width: '100%', textAlign: 'center'},
                onClick: () => { setDeviceSearch(''); setModal('add-devices'); },
                children: t('+ Add Devices', '+ Thêm thiết bị'),
              }),
            ]}),
          ]}),
          jsxs('div', {style: {display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--border, #e5e7eb)'}, children: [
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setView('list'), children: t('Cancel', 'Hủy')}),
            jsx('button', {type: 'submit', disabled: busy, children: editingId ? t('Save Changes', 'Lưu thay đổi') : t('Create Device Group', 'Tạo nhóm thiết bị')}),
          ]}),
        ],
      }),
      renderAddDevicesModal(),
      renderCreateDeviceModal(),
      renderConfirmModal(),
    ]});
  }

  return jsxs('section', {className: 'card', children: [
    jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap'}, children: [
      jsxs('h2', {
        style: {display: 'inline-flex', alignItems: 'center', gap: '8px'},
        children: [
          t('Device Groups', 'Nhóm thiết bị'),
          globalThis.TnacInfoTip && jsx(globalThis.TnacInfoTip, {
            hooks, jsx, jsxs,
            text: t('Share one encrypted TACACS+ key and EXEC privilege rules across multiple switches.', 'Dùng chung 1 khóa TACACS+ mã hóa và quy tắc quyền EXEC cho nhiều switch.'),
          }),
        ],
      }),
      !readOnly && jsx('button', {type: 'button', onClick: openNewGroup, children: t('+ New Device Group', '+ Tạo nhóm thiết bị')}),
    ]}),
    jsx('p', {className: 'hint', children: t(
      'Group network devices with a shared encrypted TACACS+ key. Configure EXEC privileges separately under Identity & Access → Device Permissions.',
      'Gom thiết bị mạng theo nhóm với khóa TACACS+ dùng chung (mã hóa). Cấu hình quyền EXEC riêng tại Danh tính & Truy cập → Quyền thiết bị.'
    )}),
    notice && jsx('p', {className: 'tnac-toast', role: 'status', onClick: () => setNotice(''), children: notice}),
    jsxs('table', {children: [
      jsx('thead', {children: jsx('tr', {children: [
        t('Name', 'Tên nhóm'),
        t('Description', 'Mô tả'),
        t('TACACS+ Key', 'Khóa TACACS+'),
        t('Devices', 'Thiết bị'),
        !readOnly && t('Actions', 'Thao tác'),
      ].filter(Boolean).map(label => jsx('th', {scope: 'col', children: label}, label))})}),
      jsx('tbody', {children: groups.length === 0
        ? jsx('tr', {children: jsx('td', {colSpan: readOnly ? 4 : 5, children: t('No device groups yet.', 'Chưa có nhóm thiết bị nào.')})})
        : groups.map(g => jsxs('tr', {children: [
            jsx('td', {children: jsx('strong', {children: g.name})}),
            jsx('td', {children: g.description || '—'}),
            jsxs('td', {children: [
              '••••••••',
              !readOnly && ' ',
              !readOnly && jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => openRevealModal(g), children: t('Reveal', 'Hiện')}),
            ]}),
            jsx('td', {children: String((g.devices || []).length)}),
            !readOnly && jsxs('td', {children: [
              jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => openEditGroup(g), children: t('Edit', 'Sửa')}),
              ' ',
              jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => deleteGroup(g), children: t('Delete', 'Xóa')}),
            ]}),
          ]}, g.id))}),
    ]}),
    renderRevealModal(),
    renderConfirmModal(),
  ]});
};
