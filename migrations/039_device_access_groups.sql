BEGIN;
CREATE TABLE device_access_groups (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 64),
    description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 256),
    secret_cipher BYTEA NOT NULL,
    secret_fingerprint BYTEA NOT NULL,
    access_mappings JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(access_mappings)='array' AND jsonb_array_length(access_mappings)<=64),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, name)
);
ALTER TABLE network_devices
    ALTER COLUMN secret_cipher DROP NOT NULL,
    ALTER COLUMN secret_fingerprint DROP NOT NULL,
    ADD COLUMN access_group_id UUID,
    ADD CONSTRAINT network_devices_access_group_fk
        FOREIGN KEY (tenant_id, access_group_id)
        REFERENCES device_access_groups(tenant_id, id) ON DELETE RESTRICT;
CREATE INDEX network_devices_access_group_idx
    ON network_devices (tenant_id, access_group_id)
    WHERE NOT deleted AND access_group_id IS NOT NULL;
COMMIT;
