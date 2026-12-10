BEGIN;

CREATE TABLE web_admin_access (
    tenant_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role_preset TEXT NOT NULL DEFAULT 'super_admin'
        CHECK (role_preset IN ('super_admin', 'site_operator', 'soc_viewer', 'user_helpdesk', 'custom')),
    features TEXT[] NOT NULL DEFAULT ARRAY[
        'overview.view',
        'network.view', 'network.manage',
        'identity.view', 'identity.manage',
        'device_access.view', 'device_access.manage',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view',
        'system.manage'
    ]::TEXT[],
    scope_mode TEXT NOT NULL DEFAULT 'all'
        CHECK (scope_mode IN ('all', 'scoped')),
    device_group_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
    device_addresses TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE,
    CHECK (features <@ ARRAY[
        'overview.view',
        'network.view', 'network.manage',
        'identity.view', 'identity.manage',
        'device_access.view', 'device_access.manage',
        'logs.aaa.view', 'logs.syslog.view', 'logs.audit.view',
        'system.manage'
    ]::TEXT[]),
    CHECK (
        (scope_mode = 'all' AND cardinality(device_group_ids) = 0 AND cardinality(device_addresses) = 0)
        OR scope_mode = 'scoped'
    )
);

CREATE FUNCTION set_user_web_access(tenant uuid, actor uuid, subject uuid, enable_access boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    PERFORM id FROM tenants WHERE id = tenant FOR UPDATE;
    IF NOT EXISTS (
        SELECT 1 FROM web_administrators w JOIN users u
        ON (u.tenant_id, u.id) = (w.tenant_id, w.user_id)
        WHERE w.tenant_id = tenant AND w.user_id = actor
          AND u.enabled AND NOT u.locked AND NOT u.deleted
    ) THEN
        RAISE insufficient_privilege;
    END IF;
    IF actor = subject OR EXISTS (
        SELECT 1 FROM web_administrators w
        WHERE w.tenant_id = tenant AND w.user_id = subject AND w.installation
    ) THEN
        RAISE insufficient_privilege;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM users u
        WHERE u.tenant_id = tenant AND u.id = subject AND NOT u.deleted
    ) THEN
        RAISE EXCEPTION 'unknown user';
    END IF;
    IF enable_access THEN
        INSERT INTO admin_grants(tenant_id, user_id, permission)
            SELECT tenant, subject, p
            FROM unnest(ARRAY['console.read','users.manage','devices.manage','audit.read','backup.manage']) p
        ON CONFLICT DO NOTHING;
        DELETE FROM device_console_scopes
        WHERE tenant_id = tenant AND user_id = subject;
    ELSE
        DELETE FROM web_admin_access
        WHERE tenant_id = tenant AND user_id = subject;
        DELETE FROM admin_grants
        WHERE tenant_id = tenant AND user_id = subject;
        DELETE FROM admin_sessions
        WHERE tenant_id = tenant AND user_id = subject;
    END IF;
END;
$$;

DO $$
BEGIN
    EXECUTE format('ALTER FUNCTION %I.set_user_web_access(uuid,uuid,uuid,boolean) SET search_path TO pg_catalog,%I,pg_temp', current_schema(), current_schema());
END;
$$;
REVOKE ALL ON FUNCTION set_user_web_access(uuid,uuid,uuid,boolean) FROM PUBLIC;

COMMIT;
