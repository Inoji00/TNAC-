import type * as React from "react";

export type JsxFn = (
  type: unknown,
  props: Record<string, unknown> | null,
  key?: React.Key,
) => unknown;

export interface AddonHooks {
  useState: typeof React.useState;
  useEffect: typeof React.useEffect;
  useRef: typeof React.useRef;
  useMemo?: typeof React.useMemo;
  useCallback?: typeof React.useCallback;
  useId?: typeof React.useId;
}

export interface AddonBaseProps {
  hooks: AddonHooks;
  jsx: JsxFn;
  jsxs: JsxFn;
  Fragment?: unknown;
}

export interface InfoTipProps extends AddonBaseProps {
  text: string;
  label?: string;
}

export interface DocumentationProps extends AddonBaseProps {
  vietnamese?: boolean;
}

export interface ConfigBackupSettings {
  enabled: boolean;
  ssh_username: string;
  has_ssh_password?: boolean;
  has_enable_password?: boolean;
  ssh_port: number;
  vendor_profile: "cisco_ios" | "fortigate" | "aruba_oscx" | "generic" | string;
  schedule_cron: string;
  auto_on_change: boolean;
  retention_count: number;
  redact_secrets: boolean;
  allow_legacy_ssh?: boolean;
  updated_at?: string | null;
}

export interface DeviceBackupRow {
  address: string;
  name: string;
  enabled: boolean;
  version_count: number;
  last_captured_at: string | null;
  last_status: "ok" | "unchanged" | "error" | "never" | string;
  last_trigger: string;
  last_changed_by: string;
  lines_added: number;
  lines_removed: number;
  error_summary: string;
}

export interface SnapshotRow {
  id: string;
  device_name: string;
  captured_at: string;
  trigger_source: string;
  triggered_by: string;
  status: string;
  error_summary: string;
  config_sha256: string;
  line_count: number;
  lines_added: number;
  lines_removed: number;
}

export interface DiffRow {
  type: "hunk" | "add" | "del" | "ctx" | string;
  old_line?: number | null;
  new_line?: number | null;
  text: string;
}

export interface DiffResponse {
  device: string;
  device_name: string;
  from: {
    id: string;
    captured_at: string;
    triggered_by: string;
    trigger_source: string;
    config_sha256: string;
  } | null;
  to: {
    id: string;
    captured_at: string;
    triggered_by: string;
    trigger_source: string;
    config_sha256: string;
  };
  config_text: string;
  diff: {
    lines_added: number;
    lines_removed: number;
    rows: DiffRow[];
    truncated: boolean;
    unified: string;
  };
}

export interface ConfigBackupsProps extends AddonBaseProps {
  t: (key: string) => string;
  formatTime?: (iso: string) => string;
  canManage?: boolean;
  canManageSettings?: boolean;
}

export interface WebAccessProfile {
  role_preset?: string;
  features?: string[];
  scope_mode?: string;
  device_group_ids?: string[];
  device_addresses?: string[];
}

export interface AlertsPanelProps extends AddonBaseProps {
  t: (key: string) => string;
}

export interface OverviewDashboardProps extends AddonBaseProps {
  data: Record<string, any> | null;
  deployment?: Record<string, any> | null;
  error?: boolean;
  busy?: boolean;
  language?: string;
  t: (key: string) => string;
  formatTime?: (iso: string) => string;
  navigate: (target: string) => void;
}

export interface WebAdminsProps extends AddonBaseProps {
  vietnamese?: boolean;
}

export interface UserWebAccessProps extends AddonBaseProps {
  user: Record<string, any>;
  self?: boolean;
  vietnamese?: boolean;
  onSaved?: () => void;
}

declare global {
  var TnacInfoTip: unknown;
  var TnacDocumentationPanel: unknown;
  var TnacComplianceReportPanel: unknown;
  var TnacConfigBackupsPanel: ((props: ConfigBackupsProps) => unknown) | undefined;
  var TnacAlertsPanel: ((props: AlertsPanelProps) => unknown) | undefined;
  var TnacOverviewDashboard: ((props: OverviewDashboardProps) => unknown) | undefined;
  var TnacWebAdmins: ((props: WebAdminsProps) => unknown) | undefined;
  var TnacUserWebAccessCell: ((props: UserWebAccessProps) => unknown) | undefined;
  var __tnacWebAccess: { features?: string[]; scope_mode?: string } | null | undefined;
  interface Window {
    TnacInfoTip?: unknown;
    TnacDocumentationPanel?: unknown;
    TnacComplianceReportPanel?: unknown;
    TnacConfigBackupsPanel?: (props: ConfigBackupsProps) => unknown;
    TnacAlertsPanel?: (props: AlertsPanelProps) => unknown;
    TnacOverviewDashboard?: (props: OverviewDashboardProps) => unknown;
    TnacWebAdmins?: (props: WebAdminsProps) => unknown;
    TnacUserWebAccessCell?: (props: UserWebAccessProps) => unknown;
    __tnacWebAccess?: { features?: string[]; scope_mode?: string } | null;
  }
}
