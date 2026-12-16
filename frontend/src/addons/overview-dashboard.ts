import type { OverviewDashboardProps } from "./types";
export type { OverviewDashboardProps };

type DashboardWindow = "24h" | "7d" | "30d";

interface DashboardActivityRow {
  hour: string;
  action?: string;
  result?: string;
  count: number;
}

interface DashboardDailyAuthRow {
  day: string;
  passed?: number;
  failed?: number;
}

interface DashboardFailRow {
  username?: string;
  device?: string;
  count: number;
}

interface DashboardRecentRow {
  action: string;
  source?: string;
  actor?: string;
  target?: string;
  target_name?: string;
  source_ip?: string;
  result?: string;
  timestamp: string;
}

interface DashboardPayload {
  observed_at?: string;
  version?: string;
  activity?: DashboardActivityRow[];
  daily_auth?: DashboardDailyAuthRow[];
  failure_summary?: {
    total?: number;
    users?: number;
    source_ips?: number;
  };
  failures?: DashboardFailRow[];
  inventory?: {
    devices?: number;
    enabled_devices?: number;
    users?: number;
    groups?: number;
    locked_users?: number;
  };
  recent?: DashboardRecentRow[];
}

interface DeploymentSystemInfo {
  uptime_seconds?: number | null;
  cpu_percent?: number | null;
  memory_percent?: number | null;
  disk_percent?: number | null;
}

interface DeploymentPayload {
  state?: string;
  observed_at?: string;
  system?: DeploymentSystemInfo | null;
  live_resources?: {
    observed_at?: string;
    system?: DeploymentSystemInfo | null;
  } | null;
  services?: Record<string, string>;
  probe_latency_ms?: Record<string, number>;
  service_started_at?: Record<string, string>;
}

interface ChartBarBucket {
  key: string;
  label: string;
  fullLabel: string;
  pass: number;
  fail: number;
  isCurrent: boolean;
}

type IconName = "checkShield" | "alertShield" | "server" | "switch" | "activity" | "cpu" | "layers" | "clock";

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
  formatTime,
}: OverviewDashboardProps) {
  const data = rawData as DashboardPayload | null | undefined;
  const deployment = rawDeployment as DeploymentPayload | null | undefined;
  const {useState, useEffect} = hooks;
  const useMemo = hooks.useMemo ?? (<T,>(factory: () => T, _deps?: readonly unknown[]): T => factory());
  const [win, setWin] = useState<DashboardWindow>('24h'); // '24h' | '7d' | '30d'
  const [winCache, setWinCache] = useState<Partial<Record<DashboardWindow, DashboardPayload>>>({});
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const countProg = 1;

  // Fetch matching window data (7d / 30d) so Top Failed Auth & 30d chart stay 100% in sync
  useEffect(() => {
    if (win === '24h') return;
    let alive = true;
    fetch(`/api/dashboard?window=${encodeURIComponent(win)}`, {credentials: 'same-origin', cache: 'no-store'})
      .then(r => (r.ok ? (r.json() as Promise<DashboardPayload>) : null))
      .then(json => {
        if (alive && json) setWinCache(prev => ({...prev, [win]: json}));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [win, data?.observed_at]);

  const activeData: DashboardPayload | null | undefined = win === '24h' ? data : (winCache[win] || data);

  const numFmt = useMemo(() => new Intl.NumberFormat(language || 'en-US'), [language]);

  // Build consistent time-series buckets for 24h / 7d / 30d
  const series = useMemo<Record<DashboardWindow, ChartBarBucket[]>>(() => {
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
    const b24: ChartBarBucket[] = Array.from({length: 12}, (_, i) => {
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
    const makeDays = (count: number): ChartBarBucket[] => Array.from({length: count}, (_, idx) => {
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
    const d30: ChartBarBucket[] = Array.from({length: 10}, (_, g) => {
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
  const highestKey = useMemo<string | null>(() => {
    let best: string | null = null;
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
  const deltaPct = (cur: number, prev: number) => {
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
  const svcKeys: [string, string][] = [
    ['app', 'TACACS+'],
    ['admin', 'Web Admin'],
    ['proxy', 'HTTPS Proxy'],
    ['postgres', 'PostgreSQL'],
  ];
  const services = svcKeys.map(([key, label]) => {
    const statusStr = isSnap ? deployment?.services?.[key] ?? null : null;
    const online = statusStr != null && ['healthy', 'unhealthy', 'starting', 'running'].includes(statusStr);
    const offline = statusStr != null && ['exited', 'created', 'paused', 'restarting', 'dead', 'removing', 'missing'].includes(statusStr);
    const ok = statusStr ? online : Boolean(data);
    const latencyVal = deployment?.probe_latency_ms?.[key];
    const latency = online && typeof latencyVal === 'number'
      ? latencyVal.toFixed(1)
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

  const iconSvg = (name: IconName, size = 18) => {
    const paths: Record<IconName, string> = {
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
  const miniSpark = (vals: number[], tone: string) => {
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

  const resColor = (v: number | null) => (v == null ? 'good' : v > 85 ? 'bad' : v >= 70 ? 'warn' : 'good');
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
                        children: (['24h', '7d', '30d'] as DashboardWindow[]).map(w => jsx('button', {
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
                      jsx(globalThis.TnacInfoTip, {
                        hooks, jsx, jsxs,
                        text: t('Live CPU, RAM, and Docker disk usage of the TNAC+ host, refreshed every 5s.'),
                      }),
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
                children: ([
                  ['CPU', sysInfo?.cpu_percent],
                  ['Memory', sysInfo?.memory_percent],
                  ['Docker storage', sysInfo?.disk_percent],
                ] as [string, number | null | undefined][]).map(([lbl, val]) => {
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
                children: ([
                  ['Devices', inv.devices, () => navigate('network'), false],
                  ['Active devices', inv.enabled_devices, () => { window.location.hash = '/devices?status=enabled'; }, false],
                  ['Users', inv.users, () => navigate('identity'), false],
                  ['User groups', inv.groups, () => navigate('groups'), false],
                  ['Locked accounts', inv.locked_users, () => navigate('identity'), true],
                ] as [string, number | undefined, () => void, boolean][]).map(([lbl, val, fn, fullWidth]) => jsxs('button', {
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
                          jsx(globalThis.TnacInfoTip, {
                            hooks, jsx, jsxs,
                            text: t('Latest Web Console configuration changes and operator actions.'),
                          }),
                          jsx('span', {className: 'tnac-win-tag', children: `${data?.recent?.length ?? 0} ${t('latest')}`}),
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
          (data?.recent?.length ?? 0) > 0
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
                  ...(data?.recent ?? []).slice(0, 6).map((r, i) => {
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
                      onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('audit'); } },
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
