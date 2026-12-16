import * as React from 'react';
import {jsx, jsxs} from 'react/jsx-runtime';
import {useI18n} from './i18n';

export type SlackAlertsSettings = {
  enabled: boolean;
  name: string;
  events: string[];
  cpu_percent: number;
  memory_percent: number;
  disk_percent: number;
  resource_seconds: number;
  failure_threshold: number;
  repeat_seconds: number;
  webhook_configured: boolean;
  pending: number;
  last_checked?: string | null;
  last_activity_check?: string | null;
  last_success?: string | null;
  last_error?: string | null;
  facts_available?: boolean;
  activity_available?: boolean;
  activity_backlog?: boolean;
};

type AlertsAddonProps = {
  hooks: typeof React;
  jsx: typeof jsx;
  jsxs: typeof jsxs;
  t: (message: string) => string;
};

export function SlackAlertsPanel({
  hooks: injectedHooks,
  t: injectedT,
}: {
  hooks?: typeof React;
  t?: (message: string) => string;
} = {}) {
  const i18n = useI18n();
  const t = injectedT ?? i18n.t;
  const hooks = injectedHooks ?? React;
  const addon = (globalThis as {TnacAlertsPanel?: React.ComponentType<AlertsAddonProps>}).TnacAlertsPanel;
  if (addon) {
    return jsx(addon, {hooks, jsx, jsxs, t});
  }
  const {useEffect, useState} = hooks;
  const [settings, setSettings] = useState<SlackAlertsSettings | null>(null);
  const [webhook, setWebhook] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function request<T>(path: string, payload?: unknown): Promise<T> {
    const options: RequestInit = {credentials: 'same-origin', cache: 'no-store'};
    if (payload !== undefined) {
      const session = await fetch('/api/session', options);
      if (!session.ok) throw new Error();
      const identity = (await session.json()) as {csrf_token: string};
      options.method = 'POST';
      options.headers = {
        'Content-Type': 'application/json',
        'X-CSRF-Token': identity.csrf_token,
      };
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(path, options);
    if (!response.ok) throw new Error(response.status === 403 ? 'forbidden' : 'request failed');
    return response.json() as Promise<T>;
  }

  async function load() {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      setSettings(await request<SlackAlertsSettings>('/api/alerts'));
    } catch (error) {
      setFailed(true);
      setMessage(
        error instanceof Error && error.message === 'forbidden'
          ? 'Alert configuration requires administrator access.'
          : 'Unable to load alert settings.',
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    const payload: Record<string, unknown> = {
      enabled: settings.enabled,
      name: settings.name,
      events: settings.events,
      cpu_percent: settings.cpu_percent,
      memory_percent: settings.memory_percent,
      disk_percent: settings.disk_percent,
      resource_seconds: settings.resource_seconds,
      failure_threshold: settings.failure_threshold,
      repeat_seconds: settings.repeat_seconds,
      webhook_url: webhook.trim(),
    };
    try {
      setSettings(await request<SlackAlertsSettings>('/api/alerts', payload));
      setWebhook('');
      setMessage('Alert settings saved. Monitoring applies changes on its next cycle.');
    } catch {
      setFailed(true);
      setMessage('Unable to save alerts. Check the webhook and thresholds.');
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      await request('/api/alerts/test', {});
      setMessage('Test queued. Delivery is normally within a few seconds; refresh delivery status.');
    } catch {
      setFailed(true);
      setMessage('Unable to queue the test. Save a webhook first and wait 60 seconds between tests.');
    } finally {
      setBusy(false);
    }
  }

  const update = <K extends keyof SlackAlertsSettings>(key: K, value: SlackAlertsSettings[K]) =>
    setSettings((previous) => (previous ? {...previous, [key]: value} : previous));

  const stamp = (value?: string | null) =>
    value ? new Date(value).toLocaleString('en-GB', {timeZone: 'Asia/Ho_Chi_Minh'}) : '—';

  const numbers: [
    'cpu_percent' | 'memory_percent' | 'disk_percent' | 'resource_seconds' | 'failure_threshold' | 'repeat_seconds',
    string,
    number,
    number,
  ][] = [
    ['cpu_percent', 'CPU threshold (%)', 1, 100],
    ['memory_percent', 'Memory threshold (%)', 1, 100],
    ['disk_percent', 'Docker storage threshold (%)', 1, 100],
    ['resource_seconds', 'Resource duration (seconds)', 60, 3600],
    ['failure_threshold', 'Failed authentications in 5 minutes', 1, 1000],
    ['repeat_seconds', 'Reminder interval (seconds)', 300, 86400],
  ];

  const events: [string, string][] = [
    ['services', 'Service and endpoint failures'],
    ['resources', 'Resource thresholds'],
    ['locked_accounts', 'Account lock and unlock'],
    ['authentication_failures', 'Authentication failure bursts'],
    ['successful_logins', 'Successful device authentication'],
    ['command_accounting', 'Recorded device commands'],
    ['aaa_activity', 'Other recorded AAA activity'],
    ['web_activity', 'Audited Web actions'],
  ];

  return (
    <section className="card slack-alerts-panel">
      <div className="section-heading">
        <h2>{t('Webhook alerts')}</h2>
        <button type="button" className="secondary" disabled={busy} onClick={() => void load()}>
          {t('Refresh')}
        </button>
      </div>
      {message && (
        <p className={failed ? 'error' : 'notice'} role={failed ? 'alert' : 'status'}>
          {t(message)}
        </p>
      )}
      {!settings && !message && <p role="status">{t('Loading…')}</p>}
      {settings && (
        <form onSubmit={save}>
          <label className="slack-toggle">
            <input
              type="checkbox"
              checked={settings.enabled}
              disabled={busy}
              onChange={(event) => update('enabled', event.target.checked)}
            />
            {t('Enable webhook alerts')}
          </label>
          <div className="slack-alert-fields">
            <label>
              {t('Installation name')}
              <input
                value={settings.name}
                required
                maxLength={64}
                disabled={busy}
                onChange={(event) => update('name', event.target.value)}
              />
            </label>
            <label>
              {t('Slack or Mattermost webhook')}
              <input
                type="password"
                autoComplete="new-password"
                value={webhook}
                maxLength={512}
                disabled={busy}
                placeholder={
                  settings.webhook_configured
                    ? t('Saved — leave blank to keep')
                    : t('Paste your Slack or Mattermost incoming webhook')
                }
                onChange={(event) => setWebhook(event.target.value)}
              />
              <span className="hint">{t('The saved webhook is hidden. It is stored in a protected volume.')}</span>
            </label>
          </div>
          <fieldset>
            <legend>{t('Events')}</legend>
            <div className="slack-alert-events">
              {events.map(([key, label]) => (
                <label className="slack-toggle" key={key}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={settings.events.includes(key)}
                    onChange={(event) =>
                      update(
                        'events',
                        event.target.checked
                          ? [...settings.events, key]
                          : settings.events.filter((value) => value !== key),
                      )
                    }
                  />
                  {t(label)}
                </label>
              ))}
            </div>
            <p className="hint">
              {t('Account alerts include usernames. Authentication bursts count stored TACACS+ failures across this installation.')}
            </p>
            <p className="hint">
              {t('Activity notifications include usernames, device addresses and redacted recorded commands. Command accounting must be sent by the device. Activity is batched; busy systems may have a delivery backlog.')}
            </p>
          </fieldset>
          <div className="slack-alert-fields">
            {numbers.map(([key, label, min, max]) => (
              <label key={key}>
                {t(label)}
                <input
                  type="number"
                  required
                  min={min}
                  max={max}
                  step={1}
                  value={settings[key]}
                  disabled={busy}
                  onChange={(event) => update(key, Number(event.target.value))}
                />
              </label>
            ))}
          </div>
          <p className="hint">
            {t('Service failures require two consecutive checks. Recovery messages are sent automatically. Saving settings resets the monitoring baseline and pending alerts.')}
          </p>
          <div className="actions">
            <button disabled={busy}>{t('Save settings')}</button>
            <button
              type="button"
              className="secondary"
              disabled={busy || !settings.webhook_configured}
              onClick={() => void test()}
            >
              {t('Send test alert')}
            </button>
          </div>
        </form>
      )}
      {settings && (
        <dl className="settings-list slack-alert-delivery">
          <dt>{t('Last monitor check')}</dt>
          <dd>{stamp(settings.last_checked)}</dd>
          <dt>{t('Last activity check')}</dt>
          <dd>{stamp(settings.last_activity_check)}</dd>
          <dt>{t('Last delivery')}</dt>
          <dd>{stamp(settings.last_success)}</dd>
          <dt>{t('Queued alerts')}</dt>
          <dd>{settings.pending}</dd>
          <dt>{t('Delivery error')}</dt>
          <dd>{t(settings.last_error ?? 'None')}</dd>
        </dl>
      )}
      {settings &&
        settings.webhook_configured &&
        (!settings.last_checked || Date.now() - Date.parse(settings.last_checked) > 180000) && (
          <p className="notice" role="status">
            {t('No recent monitor check. Verify tnac-snapshot.timer on the VM.')}
          </p>
        )}
      {settings && settings.facts_available === false && (
        <p className="notice" role="status">
          {t('Account alert data is unavailable. Check Web Admin and PostgreSQL.')}
        </p>
      )}
      {settings &&
        settings.enabled &&
        settings.activity_available === false &&
        settings.events.some((event) =>
          ['successful_logins', 'command_accounting', 'web_activity', 'aaa_activity'].includes(event),
        ) && (
          <p className="notice" role="status">
            {t('Activity data is unavailable. Check Web Admin and PostgreSQL.')}
          </p>
        )}
      {settings && settings.activity_backlog && (
        <p className="notice" role="status">
          {t('Activity backlog is waiting. Monitoring will continue from its saved event cursor.')}
        </p>
      )}
      <p className="hint">{t('A powered-off VM or loss of its network requires an external monitor.')}</p>
    </section>
  );
}
