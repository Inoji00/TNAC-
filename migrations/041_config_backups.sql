BEGIN;

CREATE TABLE device_backup_configs (
    tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ssh_username TEXT NOT NULL DEFAULT '',
    ssh_password_nonce BYTEA,
    ssh_password_cipher BYTEA,
    enable_password_nonce BYTEA,
    enable_password_cipher BYTEA,
    ssh_port INTEGER NOT NULL DEFAULT 22 CHECK (ssh_port BETWEEN 1 AND 65535),
    vendor_profile TEXT NOT NULL DEFAULT 'cisco_ios'
        CHECK (vendor_profile IN ('cisco_ios', 'fortigate', 'aruba_oscx', 'generic')),
    schedule_cron TEXT NOT NULL DEFAULT '0 2 * * *',
    auto_on_change BOOLEAN NOT NULL DEFAULT TRUE,
    retention_count INTEGER NOT NULL DEFAULT 30 CHECK (retention_count BETWEEN 1 AND 365),
    redact_secrets BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE device_config_snapshots (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    device_address INET NOT NULL,
    device_name TEXT NOT NULL DEFAULT '',
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    trigger_source TEXT NOT NULL
        CHECK (trigger_source IN ('manual', 'scheduled', 'accounting_change')),
    triggered_by TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL
        CHECK (status IN ('ok', 'unchanged', 'error')),
    error_summary TEXT NOT NULL DEFAULT '',
    config_sha256 TEXT NOT NULL DEFAULT '',
    config_text TEXT NOT NULL DEFAULT '',
    line_count INTEGER NOT NULL DEFAULT 0,
    lines_added INTEGER NOT NULL DEFAULT 0,
    lines_removed INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (tenant_id, device_address)
        REFERENCES network_devices(tenant_id, address) ON DELETE CASCADE
);

CREATE INDEX idx_config_snapshots_device_time
    ON device_config_snapshots (tenant_id, device_address, captured_at DESC);

COMMIT;
