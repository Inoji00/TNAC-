"""Upgrade a password-only VM to Web Administrators (run during maintenance)."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import local_appliance as local


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deploy-dir", required=True, type=Path)
    parser.add_argument("--image", required=True)
    args = parser.parse_args()
    directory = args.deploy_dir.resolve() / "data/vm-appliance"
    state = local.state(directory)
    config = directory / "compose.json"
    command = local.command(directory, state)

    def run(*arguments):
        subprocess.run(arguments, check=True)

    def output(*arguments):
        return subprocess.check_output(arguments, text=True).strip()

    if os.geteuid() != 0 or not state["user"]:
        raise SystemExit("Root and an installation administrator are required.")
    if (
        output(
            "docker",
            "inspect",
            "-f",
            '{{index .Config.Labels "com.docker.compose.project"}}',
            "tnac-admin",
        )
        != state["project"]
    ):
        raise SystemExit("Deployment does not match tnac-admin.")
    run(
        "docker",
        "exec",
        "tnac-admin",
        "python",
        "-c",
        "import tomllib; assert tomllib.load(open('/etc/tacacs/admin.toml','rb')).get('local_password_only') is True",
    )
    run("docker", "image", "inspect", "--format", "{{.Id}}", args.image)
    if (
        input(
            "Confirm a recent restorable VM backup and maintenance window. Type UPDATE: "
        )
        != "UPDATE"
    ):
        raise SystemExit("Cancelled.")

    content = json.loads(config.read_text())
    for service in ("admin", "app", "initialize", "proxy"):
        content["services"][service]["image"] = args.image
    with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False) as staged:
        json.dump(content, staged, indent=2)
    path = Path(staged.name)
    try:
        shutil.copymode(config, path)
        staged_command = command[:-1] + [str(path)]
        run(*staged_command, "config", "-q")
        with tempfile.NamedTemporaryFile(
            dir=directory, prefix="compose.before-admins.", delete=False
        ) as backup:
            backup.write(config.read_bytes())
        print("Previous configuration:", backup.name, flush=True)
        # Apply only the supported transition. Include grants and identity
        # validation in the same transaction so any failure leaves v37 usable.
        upgrade = """
import hashlib, sys
from pathlib import Path
from uuid import UUID
import psycopg
from tacacs_appliance.runtime import read_secret
from tacacs_appliance.schema_manifest import EXPECTED_MIGRATIONS, validate_schema
from tacacs_appliance.provision_role import provision_admin_role
name = "038_web_administrators.sql"
text = (Path("/app/migrations") / name).read_text()
if hashlib.sha256(text.encode()).hexdigest() != EXPECTED_MIGRATIONS[name]:
    raise ValueError("migration checksum mismatch")
with psycopg.connect(read_secret(Path("/run/provision/owner_dsn")).decode().strip()) as db:
    db.execute("SELECT pg_advisory_xact_lock(8907001)")
    current = dict(db.execute("SELECT name,checksum FROM schema_migrations").fetchall())
    if current != EXPECTED_MIGRATIONS:
        if current != {k:v for k,v in EXPECTED_MIGRATIONS.items() if k != name}:
            raise ValueError("unsupported source schema")
        db.execute(text)
        db.execute("INSERT INTO schema_migrations(name,checksum) VALUES (%s,%s)", (name,EXPECTED_MIGRATIONS[name]))
    validate_schema(db)
    if not db.execute("SELECT 1 FROM web_administrators WHERE tenant_id=%s AND user_id=%s AND installation",
                      (UUID(sys.argv[1]),UUID(sys.argv[2]))).fetchone():
        raise ValueError("installation identity mismatch")
    provision_admin_role(db, "tacacs_admin", "public")
"""
        run(
            *staged_command,
            "run",
            "--rm",
            "--no-deps",
            "--pull",
            "never",
            "initialize",
            "python",
            "-c",
            upgrade,
            state["tenant"],
            state["user"],
        )
        os.replace(path, config)
        run(
            *command,
            "up",
            "-d",
            "--no-deps",
            "--no-build",
            "--pull",
            "never",
            "--wait",
            "--wait-timeout",
            "180",
            "app",
            "admin",
            "proxy",
        )
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
