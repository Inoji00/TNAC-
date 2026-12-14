BEGIN;

ALTER TABLE device_backup_configs
    ADD COLUMN allow_legacy_ssh BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE device_ssh_host_keys (
    tenant_id UUID NOT NULL,
    device_address INET NOT NULL,
    key_type TEXT NOT NULL CHECK (length(key_type) BETWEEN 1 AND 64),
    fingerprint_sha256 TEXT NOT NULL CHECK (fingerprint_sha256 ~ '^SHA256:[A-Za-z0-9+/]{43}$'),
    first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, device_address),
    FOREIGN KEY (tenant_id, device_address)
        REFERENCES network_devices(tenant_id, address) ON DELETE CASCADE
);

COMMIT;
