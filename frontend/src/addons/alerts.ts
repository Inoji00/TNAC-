import type { AlertsPanelProps } from "./types";
export type { AlertsPanelProps };

interface AlertSettings {
  enabled: boolean;
  name: string;
  events: string[];
  cpu_percent: number;
  memory_percent: number;
  disk_percent: number;
  resource_seconds: number;
  failure_threshold: number;
  repeat_seconds: number;
  webhook_configured?: boolean;
  last_checked?: string | null;
  last_activity_check?: string | null;
  last_success?: string | null;
  last_error?: string | null;
  pending?: number;
  compliance_schedule?: string;
  last_compliance_sent?: string | null;
}

interface AlertDraft {
  enabled: boolean;
  name: string;
  events: string[];
  cpu_percent: number | string;
  memory_percent: number | string;
  disk_percent: number | string;
  resource_seconds: number | string;
  failure_threshold: number | string;
  repeat_minutes: number | string;
  compliance_schedule?: string;
  [key: string]: unknown;
}

globalThis.TnacAlertsPanel = function TnacAlertsPanel({hooks, jsx, jsxs, t}) {
  const {useEffect, useState} = hooks;
  const [saved, setSaved] = useState<AlertSettings | null>(null);
  const [draft, setDraft] = useState<AlertDraft | null>(null);
  const [webhook, setWebhook] = useState('');
  const [replaceHook, setReplaceHook] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toast, setToast] = useState<{text: string; error: boolean} | null>(null);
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

  function relTime(iso: string | null | undefined): string {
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
        repeat_minutes: Math.max(5, Math.round((d.repeat_seconds ?? 1800) / 60)),
        compliance_schedule: d.compliance_schedule || 'off',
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
      Math.max(5, Math.round((saved.repeat_seconds ?? 1800) / 60)) !== Number(draft.repeat_minutes) ||
      (saved.compliance_schedule || 'off') !== (draft.compliance_schedule || 'off')
    );
  }

  function validateErrors(): Record<string, string> {
    if (!draft) return {};
    const errs: Record<string, string> = {};
    for (const [k, label] of [['cpu_percent', 'CPU'], ['memory_percent', 'Memory'], ['disk_percent', 'Docker storage']] as const) {
      const v = Number(draft[k]);
      if (!Number.isInteger(v) || v < 1 || v > 100) errs[k] = `${label}: 1–100%`;
    }
    const resSec = Number(draft.resource_seconds);
    const failTh = Number(draft.failure_threshold);
    const repMin = Number(draft.repeat_minutes);
    if (!Number.isInteger(resSec) || resSec < 60 || resSec > 3600) errs.resource_seconds = '60–3600s';
    if (!Number.isInteger(failTh) || failTh < 1 || failTh > 1000) errs.failure_threshold = '1–1000';
    if (!Number.isInteger(repMin) || repMin < 5 || repMin > 1440) errs.repeat_minutes = '5–1440 min';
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
    if (!draft) return;
    setBusy(true);
    try {
      const token = await csrf();
      const body: Record<string, unknown> = {
        enabled: !!draft.enabled,
        name: draft.name.trim() || 'TNAC+',
        events: draft.events,
        cpu_percent: Number(draft.cpu_percent),
        memory_percent: Number(draft.memory_percent),
        disk_percent: Number(draft.disk_percent),
        resource_seconds: Number(draft.resource_seconds),
        failure_threshold: Number(draft.failure_threshold),
        repeat_seconds: Number(draft.repeat_minutes) * 60,
        compliance_schedule: draft.compliance_schedule || 'off',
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
      repeat_minutes: Math.max(5, Math.round((saved.repeat_seconds ?? 1800) / 60)),
      compliance_schedule: saved.compliance_schedule || 'off',
    });
    setWebhook('');
    setReplaceHook(!saved.webhook_configured);
  }

  function renderSwitch(checked: boolean, onToggle: () => void, label: string, disabled?: boolean) {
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
                  jsxs('div', {
                    className: 'tnac-alerts-card-head',
                    children: [
                      jsxs('h3', {
                        style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                        children: [
                          t('Destination'),
                          jsx(globalThis.TnacInfoTip, {
                            hooks, jsx, jsxs,
                            text: t('Incoming webhook URL from Slack or Mattermost. Stored encrypted and never shown again.'),
                          }),
                        ],
                      }),
                    ],
                  }),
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
                            onChange: (e: {target: {value: string}}) => setDraft({...draft, name: e.target.value}),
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
                                  jsx('div', {className: 'tnac-webhook-saved', children: `🔒 ${t('Saved')} · ••••••••••••••••`}),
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
                                    onChange: (e: {target: {value: string}}) => setWebhook(e.target.value),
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
                      jsxs('h3', {
                        style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                        children: [
                          t('Events to notify'),
                          jsx(globalThis.TnacInfoTip, {
                            hooks, jsx, jsxs,
                            text: t('Toggle which infrastructure, security, and AAA activity events trigger webhook alerts.'),
                          }),
                        ],
                      }),
                      jsx('span', {
                        style: {fontSize: '12px', fontWeight: 600, color: 'var(--neu-accent)'},
                        children: `${enabledCount}/${ALL_EVENT_IDS.length} ${t('enabled')}`,
                      }),
                    ],
                  }),
                  ...EVENT_GROUPS.map(group => {
                    const ids = group.items.map(i => i.id);
                    const allOn = ids.every(id => draft.events.includes(id));
                    function toggleGroup() {
                      if (!draft) return;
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
                  jsxs('div', {
                    className: 'tnac-alerts-card-head',
                    children: [
                      jsxs('h3', {
                        style: {display: 'inline-flex', alignItems: 'center', gap: '6px'},
                        children: [
                          t('Thresholds'),
                          jsx(globalThis.TnacInfoTip, {
                            hooks, jsx, jsxs,
                            text: t('Limits and intervals before firing or repeating host and login-failure alerts.'),
                          }),
                        ],
                      }),
                    ],
                  }),
                  jsxs('div', {
                    className: 'tnac-thresh-grid',
                    children: [
                      ...([
                        ['cpu_percent', t('CPU limit'), '%', 1, 100, t('Alert when CPU stays above this.')],
                        ['memory_percent', t('Memory limit'), '%', 1, 100, t('Alert when RAM stays above this.')],
                        ['disk_percent', t('Docker storage'), '%', 1, 100, t('Alert when disk usage exceeds this.')],
                        ['resource_seconds', t('Duration'), 's', 60, 3600, t('Sustained seconds before alerting.')],
                        ['failure_threshold', t('Failed auths (5m)'), 'cnt', 1, 1000, t('Failures in 5 minutes to trigger burst.')],
                        ['repeat_minutes', t('Reminder interval'), t('min'), 5, 1440, `${Number(draft.repeat_minutes || 30) * 60}s ${t('between repeats.')}`],
                      ] as [string, string, string, number, number, string][]).map(([key, label, unit, min, max, helper]) => jsxs('div', {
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
                                onChange: (e: {target: {value: string}}) => setDraft({...draft, [key]: e.target.value === '' ? '' : Number(e.target.value)}),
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
                  jsxs('div', {
                    className: 'tnac-alerts-field',
                    style: {marginTop: '12px'},
                    children: [
                      jsx('label', {htmlFor: 'tnac-compliance-schedule', children: t('Scheduled compliance digest')}),
                      jsx('select', {
                        id: 'tnac-compliance-schedule',
                        value: draft.compliance_schedule || 'off',
                        onChange: (e: {target: {value: string}}) => setDraft({...draft, compliance_schedule: e.target.value}),
                        children: [
                          jsx('option', {value: 'off', children: t('Off (manual export / send only)')}, 'off'),
                          jsx('option', {value: 'weekly', children: t('Weekly (Mondays 08:00 UTC+7)')}, 'weekly'),
                          jsx('option', {value: 'monthly', children: t('Monthly (1st of month 08:00 UTC+7)')}, 'monthly'),
                        ],
                      }),
                      jsx('p', {
                        className: 'tnac-alerts-helper',
                        children: t('Automatically send a weekly or monthly compliance summary to this webhook.'),
                      }),
                    ],
                  }),
                ],
              }),

              // Amber baseline reset callout (only when dirty)
              dirty && jsx('div', {
                className: 'tnac-reset-callout',
                children: `⚠ ${t('Saving alert settings resets the active monitoring baseline.')}`,
              }),

              // Card D: Good to know (collapsed by default)
              jsx('section', {
                className: 'tnac-alerts-card',
                children: jsxs('details', {
                  className: 'tnac-info-details',
                  children: [
                    jsxs('summary', {children: [jsx('span', {children: `ℹ ${t('Good to know')}`}), jsx('span', {style: {fontSize: '12px', color: 'var(--neu-muted)'}, children: '▾'})]}),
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
          jsx('span', {children: t('You have unsaved changes')}),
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
