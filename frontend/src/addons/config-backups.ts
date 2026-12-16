import type {
  ConfigBackupsProps,
  ConfigBackupSettings,
  DeviceBackupRow,
  SnapshotRow,
  DiffResponse,
} from "./types";
export type { ConfigBackupsProps };

interface BackupDraft extends ConfigBackupSettings {
  ssh_password: string;
  enable_password: string;
}

let cbToastTimer: number | undefined;

window.TnacConfigBackupsPanel = function TnacConfigBackupsPanel({
  hooks,
  jsx,
  jsxs,
  Fragment,
  t,
  formatTime,
  canManage,
  canManageSettings,
}) {
  const allowSettings = canManageSettings !== undefined ? canManageSettings : canManage;
  const {useState, useEffect} = hooks;
  const useCallback = hooks.useCallback!;

  const [devices, setDevices] = useState<DeviceBackupRow[]>([]);
  const [settings, setSettings] = useState<ConfigBackupSettings | null>(null);
  const [busy, setBusy] = useState(true);
  const [runningIp, setRunningIp] = useState('');
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<BackupDraft | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Version history & Diff modal/panel
  const [activeDev, setActiveDev] = useState<DeviceBackupRow | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotRow[]>([]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [diffData, setDiffData] = useState<DiffResponse | null>(null);
  const [diffBusy, setDiffBusy] = useState(false);
  const [viewMode, setViewMode] = useState('diff'); // 'diff' | 'full'

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(cbToastTimer);
    cbToastTimer = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const apiCall = useCallback(async (path: string, payload?: unknown): Promise<any> => {
    const opts: RequestInit = {credentials: 'same-origin', cache: 'no-store'};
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
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Unable to load configuration backups.');
    } finally {
      setBusy(false);
    }
  }, [apiCall]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadDiff = useCallback(async (ip: string, fId?: string, tId?: string) => {
    setDiffBusy(true);
    try {
      const qs = new URLSearchParams({device: ip});
      if (fId) qs.set('from', fId);
      if (tId) qs.set('to', tId);
      const data = await apiCall(`/api/config-backups/diff?${qs.toString()}`);
      setDiffData(data);
    } catch (e: unknown) {
      setDiffData(null);
      showToast(e instanceof Error ? e.message : 'No snapshot available yet');
    } finally {
      setDiffBusy(false);
    }
  }, [apiCall, showToast]);

  const openHistory = async (dev: DeviceBackupRow) => {
    setActiveDev(dev);
    setDiffData(null);
    setSnapshots([]);
    setViewMode('diff');
    try {
      const res = await apiCall(`/api/config-backups/snapshots?device=${encodeURIComponent(dev.address)}&limit=50`);
      const list: SnapshotRow[] = res.snapshots || [];
      setSnapshots(list);
      const okSnaps = list.filter((s: SnapshotRow) => s.status === 'ok');
      const latest = okSnaps[0]?.id || '';
      const prev = okSnaps[1]?.id || '';
      setToId(latest);
      setFromId(prev);
      if (latest) await loadDiff(dev.address, prev, latest);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Failed to load snapshots');
    }
  };

  const runBackup = async (ip: string) => {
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
      } else if (res.queued) {
        showToast(t('Backup All started in background — refresh in a few seconds'));
        setTimeout(() => void loadAll(), 4000);
      } else if (res.status === 'already_running') {
        showToast(t('Backup All is already running in background'));
      } else {
        const okCnt = (res.results || []).filter((r: {status?: string}) => r.status !== 'error').length;
        showToast(`Backup completed: ${okCnt}/${res.count} devices`);
      }
      await loadAll();
      if (activeDev && (!ip || activeDev.address === ip)) {
        await openHistory(activeDev);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Backup failed');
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

  const resetHostKey = async (address: string) => {
    setErr('');
    try {
      await apiCall('/api/config-backups/hostkey', {device: address, action: 'reset'});
      showToast(t('SSH host key reset — next backup will pin the new key'));
      await loadAll();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : t('Unable to reset SSH host key'));
    }
  };

  const saveSettings = async (e: {preventDefault: () => void}) => {
    e.preventDefault();
    setSavingSettings(true);
    setErr('');
    try {
      const saved = await apiCall('/api/config-backups/settings', draft);
      setSettings(saved);
      setSettingsOpen(false);
      showToast(t('Backup settings saved'));
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : t('Unable to save settings'));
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
    navigator.clipboard?.writeText(diffData.config_text).then(() => showToast(t('Config copied'))).catch(() => {});
  };

  const triggerLabel = (src: string) => (
    src === 'accounting_change' ? t('Auto (write mem)') : src === 'scheduled' ? t('Scheduled') : src === 'manual' ? t('Manual') : '—'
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
                  jsx(globalThis.TnacInfoTip, {
                    hooks, jsx, jsxs,
                    text: t('Pulls switch running-config over SSH, pins host keys (TOFU), redacts secrets, and tracks line-by-line diffs.'),
                  }),
                  settings && jsx('span', {
                    className: `tnac-cb-pill ${settings.enabled ? 'is-on' : 'is-off'}`,
                    children: settings.enabled
                      ? (settings.auto_on_change ? t('Auto + On Change') : `${t('Scheduled')} (${settings.schedule_cron})`)
                      : t('Auto-backup Off'),
                  }),
                ],
              }),
              jsxs('div', {
                className: 'actions',
                children: [
                  allowSettings && jsx('button', {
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
                  ['all', t('Total'), devices.length, 'muted'],
                  ['ok', t('Backed up'), cBacked, 'good'],
                  ['never', t('Pending'), cNever, 'warn'],
                  ...(cErr > 0 ? [['error', t('Errors'), cErr, 'bad']] : []),
                ].map(([k, lbl, cnt, dot]) => jsxs('button', {
                  type: 'button',
                  className: `secondary tnac-kpi-chip${filter === k ? ' is-active' : ''}`,
                  'aria-pressed': filter === k ? 'true' : 'false',
                  onClick: () => setFilter(String(k)),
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
                  onChange: (e: {target: {value: string}}) => setSearch(e.target.value),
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
                            ? t('Backed up')
                            : d.last_status === 'unchanged'
                              ? t('Unchanged')
                              : d.last_status === 'error'
                                ? t('Error')
                                : t('Never');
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
                            onChange: (e: {target: {value: string}}) => { setFromId(e.target.value); loadDiff(activeDev.address, e.target.value, toId); },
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
                            onChange: (e: {target: {value: string}}) => { setToId(e.target.value); loadDiff(activeDev.address, fromId, e.target.value); },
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
        onClick: (e: {target: unknown; currentTarget: unknown}) => { if (e.target === e.currentTarget && !savingSettings) setSettingsOpen(false); },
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
                    jsx('input', {type: 'checkbox', checked: draft.enabled, onChange: (e: {target: {checked: boolean}}) => setDraft({...draft, enabled: e.target.checked})}),
                    jsx('span', {children: t('Enable automated switch config backups')}),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: draft.auto_on_change, onChange: (e: {target: {checked: boolean}}) => setDraft({...draft, auto_on_change: e.target.checked})}),
                    jsx('span', {children: t('Auto-backup when TACACS+ Accounting detects write memory / configure terminal')}),
                    jsx(globalThis.TnacInfoTip, {
                      hooks, jsx, jsxs,
                      text: t('Triggers a snapshot automatically after a switch records a config-change command.'),
                    }),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: draft.redact_secrets, onChange: (e: {target: {checked: boolean}}) => setDraft({...draft, redact_secrets: e.target.checked})}),
                    jsx('span', {children: t('Redact passwords, TACACS keys & SNMP communities before saving')}),
                    jsx(globalThis.TnacInfoTip, {
                      hooks, jsx, jsxs,
                      text: t('Replaces secret lines with <REDACTED> before storing snapshots in PostgreSQL.'),
                    }),
                  ],
                }),
                jsxs('label', {
                  className: 'tnac-cb-check',
                  children: [
                    jsx('input', {type: 'checkbox', checked: Boolean(draft.allow_legacy_ssh), onChange: (e: {target: {checked: boolean}}) => setDraft({...draft, allow_legacy_ssh: e.target.checked})}),
                    jsx('span', {children: t('Allow legacy SSH algorithms (DH group1 / AES-CBC, older switches only)')}),
                    jsx(globalThis.TnacInfoTip, {
                      hooks, jsx, jsxs,
                      text: t('Leave off unless older switches fail SSH handshake with modern ciphers.'),
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'tnac-cb-two',
                  children: [
                    jsxs('label', {
                      children: [
                        t('SSH Backup Username'),
                        jsx('input', {type: 'text', value: draft.ssh_username, placeholder: 'tnac-backup', onChange: (e: {target: {value: string}}) => setDraft({...draft, ssh_username: e.target.value})}),
                      ],
                    }),
                    jsxs('label', {
                      children: [
                        t('SSH Port'),
                        jsx('input', {type: 'number', min: 1, max: 65535, value: draft.ssh_port, onChange: (e: {target: {value: string}}) => setDraft({...draft, ssh_port: Number(e.target.value)})}),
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
                        jsx('input', {type: 'password', value: draft.ssh_password, placeholder: '••••••••', onChange: (e: {target: {value: string}}) => setDraft({...draft, ssh_password: e.target.value})}),
                      ],
                    }),
                    jsxs('label', {
                      children: [
                        t('Enable Password (optional)'),
                        jsx('input', {type: 'password', value: draft.enable_password, placeholder: '••••••••', onChange: (e: {target: {value: string}}) => setDraft({...draft, enable_password: e.target.value})}),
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
                          onChange: (e: {target: {value: string}}) => setDraft({...draft, vendor_profile: e.target.value}),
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
                        jsxs('span', {
                          style: {display: 'inline-flex', alignItems: 'center', gap: '4px'},
                          children: [
                            t('Daily Schedule (Cron, UTC+07:00)'),
                            jsx(globalThis.TnacInfoTip, {
                              hooks, jsx, jsxs,
                              text: t('5-field cron in UTC+07:00, e.g. 0 2 * * * runs daily at 02:00.'),
                            }),
                          ],
                        }),
                        jsx('input', {type: 'text', value: draft.schedule_cron, placeholder: '0 2 * * *', onChange: (e: {target: {value: string}}) => setDraft({...draft, schedule_cron: e.target.value})}),
                      ],
                    }),
                  ],
                }),
                jsxs('label', {
                  children: [
                    jsxs('span', {
                      style: {display: 'inline-flex', alignItems: 'center', gap: '4px'},
                      children: [
                        t('Max Retained Versions per Switch (1–365)'),
                        jsx(globalThis.TnacInfoTip, {
                          hooks, jsx, jsxs,
                          text: t('Oldest snapshots beyond this limit are pruned automatically per switch.'),
                        }),
                      ],
                    }),
                    jsx('input', {type: 'number', min: 1, max: 365, value: draft.retention_count, onChange: (e: {target: {value: string}}) => setDraft({...draft, retention_count: Number(e.target.value)})}),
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

// ============================================================================
// Integrations -> Documentation (Operator Guide & Live Switch CLI Generator)
// Uses RFC 5737 example IPv4 (192.0.2.10) by default — zero hardcoded private IPs.
// ============================================================================
