export const aaaLogPages = [
  ['aaa-logs', 'AAA Events'],
  ['accounting', 'Command History'],
] as const;

export const monitorLogPages = [
  ['aaa-logs', 'AAA Events'],
  ['accounting', 'Command History'],
  ['log-issues', 'Auth Failures'],
  ['audit', 'Audit Trail'],
  ['reports', 'Reports'],
] as const;

export const sections = [
  {id: 'overview', label: 'Overview', pages: [['overview', 'Overview']]},
  {
    id: 'network',
    label: 'Network Devices',
    pages: [
      ['devices', 'Devices'],
      ['device-access-groups', 'Device Groups'],
      ['locations', 'Locations'],
      ['device-types', 'Device Types'],
    ],
  },
  {
    id: 'identity',
    label: 'Identity & Access',
    pages: [
      ['users', 'Users'],
      ['groups', 'User Groups'],
      ['device-access-mappings', 'Device Permissions'],
      ['web-admins', 'Console Roles'],
    ],
  },
  {
    id: 'policy',
    label: 'Command Policies',
    pages: [
      ['policies', 'Policy Versions'],
      ['policy-editor', 'Rule Editor'],
      ['policy-workflow', 'Approval Workflow'],
      ['policy-simulation', 'Policy Simulator'],
      ['policy-evidence', 'Simulation History'],
    ],
  },
  {id: 'monitor', label: 'Logs & Monitoring', pages: monitorLogPages},
  {id: 'syslog', label: 'Device Syslog', pages: [['device-syslog', 'Device Syslog']]},
  {
    id: 'system',
    label: 'System Settings',
    pages: [
      ['security', 'Account Security'],
      ['password', 'Change Password'],
    ],
  },
  {
    id: 'integrations',
    label: 'Integrations',
    pages: [
      ['config-backups', 'Config Backups'],
      ['alerts', 'Alerts & Webhooks'],
      ['documentation', 'Documentation'],
    ],
  },
] as const;

export type Area = (typeof sections)[number]['id'];
export type Page = (typeof sections)[number]['pages'][number][0] | 'user-create' | 'diagnostics';

const menuPages = sections.flatMap((section) =>
  section.pages.map(([id, label]) => ({id, label, area: section.id, parent: section.label})),
);

export const pages = [
  ...menuPages,
  {id: 'user-create' as const, label: 'Create device user', area: 'identity' as const, parent: 'Identity & Access'},
  {id: 'diagnostics' as const, label: 'System Health', area: 'system' as const, parent: 'System Settings'},
];

export function resolvePage(hash: string): Page {
  const clean = (hash || '').split('?')[0];
  if (clean === '#/authentication-log' || clean === '#/authorization-log') return 'aaa-logs';
  return pages.find((page) => '#/' + page.id === clean)?.id ?? 'overview';
}

export function defaultPage(area: Area): Page {
  return sections.find((section) => section.id === area)!.pages[0][0];
}
