globalThis.TnacWebAdmins = function WebAdmins({hooks, jsx, jsxs, vietnamese}) {
  const t = (en, vi) => vietnamese ? vi : en;
  const [data, setData] = hooks.useState(null);
  const [busy, setBusy] = hooks.useState(false);
  const [notice, setNotice] = hooks.useState('');
  const endpoint = '/api/web-admins';
  async function load() {
    const response = await fetch(endpoint, {cache: 'no-store'});
    if (!response.ok) throw Error();
    setData(await response.json());
  }
  hooks.useEffect(() => {
    load().catch(() => setNotice(t('Web administrator access requires password-only mode and administrative permission.', 'Cần chế độ đăng nhập bằng mật khẩu và quyền quản trị Web.')));
  }, []);

  async function save(fields, form) {
    setBusy(true);
    try {
      const session = await fetch('/api/session', {cache: 'no-store'});
      if (!session.ok) throw Error();
      const {csrf_token} = await session.json();
      const response = await fetch(endpoint, {
        method: 'POST', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf_token},
        body: JSON.stringify(fields)
      });
      if (!response.ok) throw Error();
      form?.reset();
      await load();
      setNotice(t('Saved.', 'Đã lưu.'));
    } catch {
      setNotice(t('Unable to save. Check permissions, username and password requirements.', 'Không lưu được. Kiểm tra quyền, tên tài khoản và quy tắc mật khẩu.'));
    } finally { setBusy(false); }
  }
  function button(member, operation, label) {
    return jsx('button', {type:'button', disabled:busy || member.id === data.actor,
      onClick: () => {
        if (confirm(label + ' ' + member.username + '?')) save({subject:member.id, operation});
      }, children:label}, operation);
  }
  return jsxs('section', {className:'card', children:[
    jsx('h2',{children:t('Administrators', 'Quản trị viên')}),
    jsx('p',{children:t('Full Web access. Device sign-in requires a separate device identity.', 'Toàn quyền Web. Đăng nhập thiết bị cần tài khoản thiết bị riêng.')}),
    jsx('p',{role:'status',children:notice}),
    data && jsxs('form',{onSubmit:e=>{
      e.preventDefault();
      const form=e.currentTarget;
      save(Object.fromEntries(new FormData(form)),form);
    },children:[
      jsxs('label',{children:[t('Username','Tên đăng nhập'),jsx('input',{name:'username',required:true,maxLength:64,autoComplete:'off'})]}),
      jsxs('label',{children:[t('Password','Mật khẩu'),jsx('input',{name:'password',type:'password',required:true,minLength:12,maxLength:1024,autoComplete:'new-password'})]}),
      jsx('small',{children:t('12+ characters with uppercase, lowercase, a digit and an ASCII symbol.', 'Từ 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký hiệu ASCII.')}),
      jsx('button',{type:'submit',disabled:busy,children:t('Add administrator','Thêm quản trị viên')})
    ]}),
    data && jsxs('table',{children:[
      jsx('thead',{children:jsx('tr',{children:[t('Username','Tên đăng nhập'),t('Status','Trạng thái'),t('Action','Thao tác')].map(label=>jsx('th',{scope:'col',children:label},label))})}),
      jsx('tbody',{children:data.items.map(m=>jsxs('tr',{children:[
        jsx('td',{children:m.username+(m.installation?t(' (recovery)',' (khôi phục)'):'')}),
        jsx('td',{children:!m.enabled?t('Disabled','Đã tắt'):m.locked?t('Locked','Đã khóa'):t('Enabled','Đang hoạt động')}),
        jsxs('td',{children:[
          m.enabled ? button(m,'disable',t('Disable','Tắt')) : !m.installation && button(m,'enable',t('Enable','Bật')),
          m.enabled && m.locked && !m.installation && button(m,'unlock',t('Unlock','Mở khóa'))
        ]})
      ]},m.id))})
    ]})
  ]});
};
