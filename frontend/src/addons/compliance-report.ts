import type { AddonBaseProps } from "./types";

export interface ComplianceReportProps extends AddonBaseProps {
  t: (key: string) => string;
  formatTime?: (iso: string) => string;
  canSend?: boolean;
}

type ComplianceWindow = "7d" | "30d";

interface ComplianceSummary {
  auth_total: number;
  auth_passed: number;
  auth_failed: number;
  auth_success_rate: number;
  failed_users: number;
  failed_devices: number;
  config_change_commands: number;
  config_backups_ok: number;
  config_backups_error: number;
  total_users: number;
  locked_accounts: number;
  disabled_accounts: number;
  admin_audit_events: number;
}

interface ComplianceFailureRow {
  username?: string;
  device?: string;
  count: number;
  last_at: string;
}

interface ComplianceCommandRow {
  timestamp: string;
  username: string;
  device: string;
  command: string;
}

interface ComplianceAccountRow {
  username: string;
  locked: boolean;
  enabled: boolean;
  status: string;
}

interface ComplianceReportData {
  window: ComplianceWindow;
  window_days: number;
  generated_at: string;
  scoped: boolean;
  summary: ComplianceSummary;
  top_failures: ComplianceFailureRow[];
  config_changes: ComplianceCommandRow[];
  restricted_accounts: ComplianceAccountRow[];
}

export function TnacComplianceReportPanel({
  hooks,
  jsx,
  jsxs,
  t,
  formatTime,
  canSend = false,
}: ComplianceReportProps) {
  const { useState, useEffect } = hooks;
  const [win, setWin] = useState<ComplianceWindow>("7d");
  const [report, setReport] = useState<ComplianceReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [exporting, setExporting] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    fetch(
      `/api/compliance-report?window=${encodeURIComponent(win)}&format=json`,
      { credentials: "same-origin", cache: "no-store" },
    )
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json() as Promise<ComplianceReportData>;
      })
      .then((json) => {
        if (alive) setReport(json);
      })
      .catch(() => {
        if (alive) setError(t("Unable to load compliance report."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [win]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function sendToWebhook(): Promise<void> {
    setSending(true);
    try {
      const sess = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
      if (!sess.ok) throw Error();
      const { csrf_token } = (await sess.json()) as { csrf_token: string };
      const res = await fetch("/api/compliance-report/send", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrf_token,
        },
        body: JSON.stringify({ window: win }),
      });
      if (!res.ok) throw Error();
      setToast({ text: t("Compliance report queued for webhook delivery."), error: false });
    } catch {
      setToast({
        text: t("Unable to queue compliance report. Check webhook settings or cooldown."),
        error: true,
      });
    } finally {
      setSending(false);
    }
  }

  async function downloadExport(fmt: "csv" | "html"): Promise<void> {
    setExporting(fmt);
    try {
      const res = await fetch(
        `/api/compliance-report?window=${encodeURIComponent(win)}&format=${fmt}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      if (!res.ok) throw Error();
      const text = await res.text();
      const mime = fmt === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8";
      const payload = fmt === "csv" ? `\uFEFF${text}` : text;
      const url = URL.createObjectURL(new Blob([payload], { type: mime }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `tnac-compliance-${win}.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setToast({ text: t("Unable to load compliance report."), error: true });
    } finally {
      setExporting("");
    }
  }

  const fmtTime = (iso: string): string => (formatTime ? formatTime(iso) : iso);
  const summary = report?.summary;

  return jsxs("section", {
    className: "card",
    style: { marginBottom: "18px" },
    children: [
      jsxs("div", {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "12px",
        },
        children: [
          jsxs("div", {
            style: { display: "inline-flex", alignItems: "center", gap: "8px" },
            children: [
              jsx("h2", { style: { margin: 0 }, children: t("Compliance Report") }),
              jsx(globalThis.TnacInfoTip, {
                hooks,
                jsx,
                jsxs,
                text: t(
                  "Summarizes failed logins, switch configuration changes, and locked accounts for weekly or monthly audits. Export CSV/HTML or send via Webhook.",
                ),
              }),
            ],
          }),
          jsxs("div", {
            style: { display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" },
            children: [
              jsxs("div", {
                className: "tnac-win-seg",
                role: "group",
                "aria-label": t("Compliance period"),
                children: [
                  jsx("button", {
                    type: "button",
                    className: `tnac-win-btn${win === "7d" ? " is-active" : ""}`,
                    "aria-pressed": win === "7d" ? "true" : "false",
                    onClick: () => setWin("7d"),
                    children: t("Weekly (7d)"),
                  }),
                  jsx("button", {
                    type: "button",
                    className: `tnac-win-btn${win === "30d" ? " is-active" : ""}`,
                    "aria-pressed": win === "30d" ? "true" : "false",
                    onClick: () => setWin("30d"),
                    children: t("Monthly (30d)"),
                  }),
                ],
              }),
              jsx("button", {
                type: "button",
                className: "secondary",
                disabled: loading || exporting !== "",
                onClick: () => downloadExport("csv"),
                children: exporting === "csv" ? t("Loading…") : t("Export CSV"),
              }),
              jsx("button", {
                type: "button",
                className: "secondary",
                disabled: loading || exporting !== "",
                onClick: () => downloadExport("html"),
                children: exporting === "html" ? t("Loading…") : t("Export HTML"),
              }),
              canSend &&
                jsx("button", {
                  type: "button",
                  disabled: sending || loading,
                  onClick: sendToWebhook,
                  children: sending ? t("Sending…") : t("Send to Webhook"),
                }),
            ],
          }),
        ],
      }),
      toast &&
        jsx("p", {
          className: toast.error ? "tnac-toast error" : "tnac-toast",
          role: "status",
          onClick: () => setToast(null),
          children: toast.text,
        }),
      error &&
        jsx("p", {
          className: "error",
          role: "alert",
          children: error,
        }),
      loading && !report && jsx("p", { className: "hint", children: t("Loading…") }),
      report &&
        summary &&
        jsxs("div", {
          style: { display: "grid", gap: "16px" },
          children: [
            // KPI Grid
            jsxs("div", {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: "12px",
              },
              children: [
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)",
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Auth success rate"),
                    }),
                    jsx("strong", {
                      style: { fontSize: "22px", color: "var(--neu-ink)" },
                      children: `${summary.auth_success_rate}%`,
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.auth_passed} ${t("Passed")} / ${summary.auth_total} ${t("Total")}`,
                    }),
                  ],
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)",
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Failed logins"),
                    }),
                    jsx("strong", {
                      style: {
                        fontSize: "22px",
                        color: summary.auth_failed > 0 ? "var(--neu-danger)" : "var(--neu-success)",
                      },
                      children: String(summary.auth_failed),
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.failed_users} ${t("Users")} · ${summary.failed_devices} ${t("Devices")}`,
                    }),
                  ],
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)",
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Config changes"),
                    }),
                    jsx("strong", {
                      style: { fontSize: "22px", color: "var(--neu-ink)" },
                      children: String(summary.config_change_commands),
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${t("Backups")}: ${summary.config_backups_ok} OK / ${summary.config_backups_error} Err`,
                    }),
                  ],
                }),
                jsxs("div", {
                  style: {
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--neu-surface-alt)",
                    border: "1px solid var(--neu-line)",
                  },
                  children: [
                    jsx("span", {
                      style: { display: "block", fontSize: "12px", color: "var(--neu-muted)" },
                      children: t("Locked accounts"),
                    }),
                    jsx("strong", {
                      style: {
                        fontSize: "22px",
                        color: summary.locked_accounts > 0 ? "var(--neu-danger)" : "var(--neu-ink)",
                      },
                      children: String(summary.locked_accounts),
                    }),
                    jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--neu-muted)" },
                      children: `${summary.disabled_accounts} ${t("Disabled")} / ${summary.total_users} ${t("Users")}`,
                    }),
                  ],
                }),
              ],
            }),

            // Tables Grid: Top Failed Logins + Locked/Disabled Accounts
            jsxs("div", {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                gap: "14px",
              },
              children: [
                jsxs("div", {
                  children: [
                    jsx("h3", {
                      style: { margin: "0 0 8px", fontSize: "14px" },
                      children: t("Top failed logins"),
                    }),
                    jsx("div", {
                      className: "table-scroll",
                      children: jsxs("table", {
                        children: [
                          jsx("thead", {
                            children: jsxs("tr", {
                              children: [
                                jsx("th", { children: t("Username") }),
                                jsx("th", { children: t("Device") }),
                                jsx("th", { children: t("Failures") }),
                              ],
                            }),
                          }),
                          jsx("tbody", {
                            children: report.top_failures.length
                              ? report.top_failures.map((row, idx) =>
                                  jsxs(
                                    "tr",
                                    {
                                      children: [
                                        jsx("td", { children: row.username || t("Unknown") }),
                                        jsx("td", {
                                          children: jsx("code", { children: row.device || "—" }),
                                        }),
                                        jsx("td", { children: String(row.count) }),
                                      ],
                                    },
                                    `${row.username ?? ""}-${row.device ?? ""}-${idx}`,
                                  ),
                                )
                              : jsx("tr", {
                                  children: jsx("td", {
                                    colSpan: 3,
                                    className: "hint",
                                    children: t("No failed authentications recorded."),
                                  }),
                                }),
                          }),
                        ],
                      }),
                    }),
                  ],
                }),

                jsxs("div", {
                  children: [
                    jsx("h3", {
                      style: { margin: "0 0 8px", fontSize: "14px" },
                      children: t("Locked & disabled accounts"),
                    }),
                    jsx("div", {
                      className: "table-scroll",
                      children: jsxs("table", {
                        children: [
                          jsx("thead", {
                            children: jsxs("tr", {
                              children: [
                                jsx("th", { children: t("Username") }),
                                jsx("th", { children: t("Status") }),
                              ],
                            }),
                          }),
                          jsx("tbody", {
                            children: report.restricted_accounts.length
                              ? report.restricted_accounts.slice(0, 10).map((acc) =>
                                  jsxs(
                                    "tr",
                                    {
                                      children: [
                                        jsx("td", { children: acc.username }),
                                        jsx("td", {
                                          children: jsx("span", {
                                            className: `tnac-status-pill ${acc.locked ? "pill-bad" : "pill-warn"}`,
                                            children: acc.locked ? t("Locked") : t("Disabled"),
                                          }),
                                        }),
                                      ],
                                    },
                                    acc.username,
                                  ),
                                )
                              : jsx("tr", {
                                  children: jsx("td", {
                                    colSpan: 2,
                                    className: "hint",
                                    children: t("No locked or disabled accounts."),
                                  }),
                                }),
                          }),
                        ],
                      }),
                    }),
                  ],
                }),
              ],
            }),

            // Recent Configuration-Change Commands
            jsxs("div", {
              children: [
                jsx("h3", {
                  style: { margin: "0 0 8px", fontSize: "14px" },
                  children: t("Recent configuration-change commands"),
                }),
                jsx("div", {
                  className: "table-scroll",
                  children: jsxs("table", {
                    children: [
                      jsx("thead", {
                        children: jsxs("tr", {
                          children: [
                            jsx("th", { children: t("Time") }),
                            jsx("th", { children: t("Username") }),
                            jsx("th", { children: t("Device") }),
                            jsx("th", { children: t("Command") }),
                          ],
                        }),
                      }),
                      jsx("tbody", {
                        children: report.config_changes.length
                          ? report.config_changes.slice(0, 15).map((cmd, idx) =>
                              jsxs(
                                "tr",
                                {
                                  children: [
                                    jsx("td", { children: fmtTime(cmd.timestamp) }),
                                    jsx("td", { children: cmd.username }),
                                    jsx("td", { children: jsx("code", { children: cmd.device }) }),
                                    jsx("td", { children: jsx("code", { children: cmd.command }) }),
                                  ],
                                },
                                `${cmd.timestamp}-${idx}`,
                              ),
                            )
                          : jsx("tr", {
                              children: jsx("td", {
                                colSpan: 4,
                                className: "hint",
                                children: t("No configuration-change commands recorded."),
                              }),
                            }),
                      }),
                    ],
                  }),
                }),
              ],
            }),
          ],
        }),
    ],
  });
}
