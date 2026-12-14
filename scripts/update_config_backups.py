"""Upgrade a v1.5.x or v1.6.0 VM to Switch Config Auto-Backup & SSH Host Keys (migrations 041-042)."""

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
            dir=directory, prefix="compose.before-config-backups.", delete=False
        ) as backup:
            backup.write(config.read_bytes())
        print("Previous configuration:", backup.name, flush=True)
        upgrade = """
import hashlib
from pathlib import Path
import psycopg
from tacacs_appliance.runtime import read_secret
from tacacs_appliance.schema_manifest import EXPECTED_MIGRATIONS, validate_schema
from tacacs_appliance.provision_role import provision_aaa_role, provision_admin_role
targets = ("041_config_backups.sql", "042_config_backup_hostkeys.sql")
payloads = {}
for name in targets:
    text = (Path("/app/migrations") / name).read_text()
    if hashlib.sha256(text.encode()).hexdigest() != EXPECTED_MIGRATIONS[name]:
        raise ValueError(f"migration checksum mismatch: {name}")
    payloads[name] = text
with psycopg.connect(read_secret(Path("/run/provision/owner_dsn")).decode().strip()) as db:
    db.execute("SELECT pg_advisory_xact_lock(8907004)")
    current = dict(db.execute("SELECT name,checksum FROM schema_migrations").fetchall())
    if current != EXPECTED_MIGRATIONS:
        allowed_missing = set(targets)
        extra = set(current) - set(EXPECTED_MIGRATIONS)
        missing = set(EXPECTED_MIGRATIONS) - set(current)
        if extra or not missing.issubset(allowed_missing):
            raise ValueError("unsupported source schema")
        for name in targets:
            if name not in current:
                db.execute(payloads[name])
                db.execute(
                    "INSERT INTO schema_migrations(name,checksum) VALUES (%s,%s)",
                    (name, EXPECTED_MIGRATIONS[name]),
                )
    validate_schema(db)
    provision_admin_role(db, "tacacs_admin", "public")
    for role in ("tacacs_runtime", "tacacs_app"):
        if db.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone():
            provision_aaa_role(db, role, "public")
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
