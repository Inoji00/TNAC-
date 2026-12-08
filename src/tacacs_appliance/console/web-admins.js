globalThis.TnacWebAdmins = function WebAdmins({hooks, jsx, jsxs, vietnamese}) {
  const t = (en, vi) => vietnamese ? vi : en;
  const [data, setData] = hooks.useState(null);
  const [busy, setBusy] = hooks.useState(false);
  const [toast, setToast] = hooks.useState(null); // {text, error}
  const [showAdd, setShowAdd] = hooks.useState(false);
  const [username, setUsername] = hooks.useState('');
  const [password, setPassword] = hooks.useState('');
  const [showPass, setShowPass] = hooks.useState(false);
  const [confirmAction, setConfirmAction] = hooks.useState(null); // {member, operation, label, danger}
  const endpoint = '/api/web-admins';

  async function load() {
    const response = await fetch(endpoint, {cache: 'no-store'});
    if (!response.ok) throw Error();
    setData(await response.json());
  }

  hooks.useEffect(() => {
    load().catch(() => setToast({
      text: t('Web administrator access requires password-only mode and administrative permission.', 'Cần chế độ đăng nhập bằng mật khẩu và quyền quản trị Web.'),
      error: true,
    }));
  }, []);

  hooks.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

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
        text: t('Unable to save. Check permissions, username and password requirements.', 'Không lưu được. Kiểm tra quyền, tên tài khoản và quy tắc mật khẩu.'),
        error: true,
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    const ok = await save(
      {username: username.trim(), password},
      t('Administrator added.', 'Đã thêm quản trị viên.')
    );
    if (ok) {
      setShowAdd(false);
      setUsername('');
      setPassword('');
      setShowPass(false);
    }
  }

  function statusBadge(m) {
    if (!m.enabled) {
      return jsx('span', {
        style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1'},
        children: t('Disabled', 'Đã tắt'),
      });
    }
    if (m.locked) {
      return jsx('span', {
        style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca'},
        children: t('Locked', 'Đã khóa'),
      });
    }
    return jsx('span', {
      style: {display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0'},
      children: t('Enabled', 'Đang hoạt động'),
    });
  }

  function actionBtn(member, operation, label, danger) {
    return jsx('button', {
      type: 'button',
      className: danger ? 'secondary' : 'secondary',
      style: danger ? {color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2'} : {},
      disabled: busy || member.id === data.actor,
      onClick: () => setConfirmAction({member, operation, label, danger}),
      children: label,
    }, operation);
  }

  return jsxs('section', {className: 'card', children: [
    jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap'}, children: [
      jsx('h2', {style: {margin: 0}, children: t('Administrators', 'Quản trị viên')}),
      data && jsx('button', {
        type: 'button',
        disabled: busy,
        onClick: () => { setUsername(''); setPassword(''); setShowPass(false); setShowAdd(true); },
        children: t('+ Add administrator', '+ Thêm quản trị viên'),
      }),
    ]}),
    jsx('p', {className: 'hint', style: {marginTop: '8px'}, children: t(
      'Full Web administration accounts (independent from TACACS+ device identities). Each administrator is audited individually.',
      'Tài khoản toàn quyền quản trị Web (tách biệt khỏi tài khoản đăng nhập thiết bị TACACS+). Mỗi quản trị viên được ghi audit riêng.'
    )}),
    toast && jsx('p', {
      className: toast.error ? 'tnac-toast error' : 'tnac-toast',
      role: 'status',
      onClick: () => setToast(null),
      children: toast.text,
    }),

    data && jsxs('table', {children: [
      jsx('thead', {children: jsx('tr', {children: [
        t('Username', 'Tên đăng nhập'),
        t('Status', 'Trạng thái'),
        t('Actions', 'Thao tác'),
      ].map(label => jsx('th', {scope: 'col', children: label}, label))})}),
      jsx('tbody', {children: data.items.map(m => jsxs('tr', {children: [
        jsxs('td', {children: [
          jsx('strong', {children: m.username}),
          m.installation && jsx('span', {
            style: {marginLeft: '8px', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 600, background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe'},
            children: t('Recovery', 'Gốc / Khôi phục'),
          }),
          m.id === data.actor && jsx('span', {
            style: {marginLeft: '6px', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 600, background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0'},
            children: t('You', 'Bạn'),
          }),
        ]}),
        jsx('td', {children: statusBadge(m)}),
        jsxs('td', {style: {display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap'}, children: [
          m.enabled
            ? actionBtn(m, 'disable', t('Disable', 'Tắt'), true)
            : (!m.installation
                ? actionBtn(m, 'enable', t('Enable', 'Bật'), false)
                : jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('Recover via CLI: tnac enable-admin', 'Khôi phục qua CLI: tnac enable-admin')})),
          m.enabled && m.locked && !m.installation && actionBtn(m, 'unlock', t('Unlock', 'Mở khóa'), false),
          m.enabled && m.locked && m.installation && jsx('span', {className: 'hint', style: {fontSize: '12px'}, children: t('Unlock via CLI: tnac enable-admin', 'Mở khóa qua CLI: tnac enable-admin')}),
        ]}),
      ]}, m.id))}),
    ]}),

    // Modal: Add administrator
    showAdd && jsx('div', {
      className: 'tnac-confirm-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      onClick: e => { if (e.target === e.currentTarget && !busy) setShowAdd(false); },
      children: jsxs('form', {
        className: 'tnac-confirm-modal',
        onSubmit: handleCreate,
        children: [
          jsxs('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px'}, children: [
            jsx('h3', {style: {margin: 0}, children: t('Add administrator', 'Thêm quản trị viên')}),
            jsx('button', {type: 'button', className: 'secondary', onClick: () => setShowAdd(false), style: {border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer'}, children: '×'}),
          ]}),
          jsxs('div', {style: {display: 'flex', flexDirection: 'column', gap: '12px'}, children: [
            jsxs('label', {children: [
              t('Username *', 'Tên đăng nhập *'),
              jsx('input', {
                value: username,
                required: true,
                autoFocus: true,
                maxLength: 64,
                autoComplete: 'off',
                placeholder: 'e.g. ops-admin',
                onChange: e => setUsername(e.target.value),
              }),
            ]}),
            jsxs('label', {children: [
              t('Password *', 'Mật khẩu *'),
              jsxs('div', {style: {display: 'flex', gap: '6px'}, children: [
                jsx('input', {
                  type: showPass ? 'text' : 'password',
                  value: password,
                  required: true,
                  minLength: 12,
                  maxLength: 1024,
                  autoComplete: 'new-password',
                  placeholder: t('At least 12 characters', 'Tối thiểu 12 ký tự'),
                  onChange: e => setPassword(e.target.value),
                  style: {flex: 1, margin: 0},
                }),
                jsx('button', {
                  type: 'button',
                  className: 'secondary',
                  onClick: () => setShowPass(!showPass),
                  style: {padding: '0 10px'},
                  children: showPass ? '🙈' : '👁',
                }),
              ]}),
            ]}),
            jsx('small', {className: 'hint', children: t('12+ characters with uppercase, lowercase, a digit and an ASCII symbol.', 'Từ 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký hiệu ASCII.')}),
          ]}),
          jsxs('div', {className: 'tnac-confirm-actions', style: {marginTop: '18px'}, children: [
            jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setShowAdd(false), children: t('Cancel', 'Hủy')}),
            jsx('button', {type: 'submit', disabled: busy, children: t('Add administrator', 'Thêm quản trị viên')}),
          ]}),
        ],
      }),
    }),

    // Modal: Confirm Disable / Enable / Unlock
    confirmAction && jsx('div', {
      className: 'tnac-confirm-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      onClick: e => { if (e.target === e.currentTarget && !busy) setConfirmAction(null); },
      children: jsxs('div', {
        className: 'tnac-confirm-modal',
        children: [
          jsx('h3', {children: `${confirmAction.label} ${t('administrator?', 'quản trị viên?')}`}),
          jsx('p', {className: 'tnac-confirm-target', children: confirmAction.member.username}),
          confirmAction.operation === 'disable' && jsx('p', {className: 'hint', style: {margin: '0 0 18px'}, children: confirmAction.member.installation
            ? t('Active Web sessions will be revoked immediately. The recovery administrator can only be re-enabled from the host CLI (tnac enable-admin).', 'Phiên đăng nhập hiện tại sẽ bị thu hồi ngay. Tài khoản gốc chỉ có thể bật lại từ CLI máy chủ (tnac enable-admin).')
            : t('Active Web sessions for this administrator will be revoked immediately.', 'Phiên đăng nhập hiện tại của quản trị viên này sẽ bị thu hồi ngay.')}),
          jsxs('div', {className: 'tnac-confirm-actions', children: [
            jsx('button', {type: 'button', className: 'secondary', disabled: busy, onClick: () => setConfirmAction(null), children: t('Cancel', 'Hủy')}),
            jsx('button', {
              type: 'button',
              className: confirmAction.danger ? 'tnac-btn-danger' : '',
              disabled: busy,
              onClick: async () => {
                const {member, operation, label} = confirmAction;
                setConfirmAction(null);
                await save({subject: member.id, operation}, `${label}: ${member.username}`);
              },
              children: confirmAction.label,
            }),
          ]}),
        ],
      }),
    }),
  ]});
};
