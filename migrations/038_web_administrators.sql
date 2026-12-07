-- Web administration is independent of TACACS+ identity groups.
CREATE TABLE web_administrators (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    installation boolean NOT NULL DEFAULT false,
    PRIMARY KEY (tenant_id, user_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id)
);
CREATE UNIQUE INDEX one_installation_administrator ON web_administrators(tenant_id)
    WHERE installation;

-- Identify existing installations by the bootstrap transaction, never by username.
INSERT INTO web_administrators (tenant_id, user_id, installation)
SELECT DISTINCT u.tenant_id, u.id, true
FROM users u JOIN audit_events e ON e.tenant_id=u.tenant_id AND e.target=u.id::text
WHERE e.action='tenant.bootstrap' AND e.actor='operator-bootstrap' AND e.source='local-cli';

CREATE FUNCTION add_web_administrator(tenant uuid, actor uuid, subject uuid, login text, hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    PERFORM id FROM tenants WHERE id=tenant FOR UPDATE;
    IF NOT EXISTS (
        SELECT 1 FROM web_administrators w JOIN users u
        ON (u.tenant_id,u.id)=(w.tenant_id,w.user_id)
        WHERE w.tenant_id=tenant AND w.user_id=actor AND u.enabled AND NOT u.locked AND NOT u.deleted
    ) THEN
        RAISE insufficient_privilege;
    END IF;
    INSERT INTO users(id,tenant_id,username,password_hash) VALUES(subject,tenant,login,hash);
    INSERT INTO web_administrators(tenant_id,user_id) VALUES(tenant,subject);
    INSERT INTO admin_grants(tenant_id,user_id,permission)
        SELECT tenant,subject,p FROM unnest(ARRAY['console.read','users.manage','devices.manage',
            'policy.draft','policy.approve','policy.activate','audit.read','backup.manage']) p;
END;
$$;
DO $$
BEGIN
    EXECUTE format('ALTER FUNCTION %I.add_web_administrator(uuid,uuid,uuid,text,text) SET search_path TO pg_catalog,%I,pg_temp', current_schema(),current_schema());
END;
$$;
REVOKE ALL ON FUNCTION add_web_administrator(uuid,uuid,uuid,text,text) FROM PUBLIC;

-- A disabled password-only session must stay revoked even after CLI recovery.
CREATE FUNCTION rotate_console_generation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path FROM CURRENT AS $$
BEGIN
    IF (OLD.enabled AND NOT NEW.enabled) OR (NOT OLD.locked AND NEW.locked) THEN
        UPDATE admin_grants SET generation=gen_random_uuid()
        WHERE tenant_id=NEW.tenant_id AND user_id=NEW.id AND permission='console.read';
    END IF;
    RETURN NEW;
END;
$$;
DO $$
BEGIN
    EXECUTE format('ALTER FUNCTION %I.rotate_console_generation() SET search_path TO pg_catalog,%I,pg_temp',current_schema(),current_schema());
END;
$$;
REVOKE ALL ON FUNCTION rotate_console_generation() FROM PUBLIC;
CREATE TRIGGER revoke_disabled_console AFTER UPDATE OF enabled,locked ON users
    FOR EACH ROW EXECUTE FUNCTION rotate_console_generation();
