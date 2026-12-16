# Reproduce Automated Tests & Security Scans

**English** · [Tiếng Việt](TESTING.vi.md) · [Back to README](../README.md)

The [Tests and image security workflow](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) runs automatically on pushes to `main`, pull requests, tagged releases, and manual dispatch. Always inspect the run for the exact commit or tag you plan to deploy.

## 1. Local unit, frontend & static checks

Prerequisites: Linux (`amd64`), Python 3.12+, Docker Engine with Compose v2, and Node.js 22+. Use a disposable machine or VM for integration tests.

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-verify
cd tnac-verify
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[test]'

# Privacy, Python unit & security regression tests
python scripts/check_release_privacy.py
python scripts/run_tests.py --report artifacts/python.json

# Frontend TypeScript strict check, bundle parity & UI tests
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run check
npm --prefix frontend test
npm --prefix tests/ui ci --ignore-scripts
npm --prefix tests/ui test
```

Database-dependent tests skip automatically when run without a disposable PostgreSQL container; skipped counts are reported separately.

## 2. Real PostgreSQL & Docker Compose integration tests

```bash
docker build --pull -t tnac:ci .
docker build --pull -f Dockerfile.postgres -t tnac-postgres:ci .
mkdir -p artifacts/integration
chmod 0777 artifacts/integration

python scripts/test_postgres.py --linux --full --image tnac:ci \
  --postgres-image tnac-postgres:ci --report artifacts/integration/postgres.json
python scripts/test_compose.py --admin --image tnac:ci --postgres-image tnac-postgres:ci
bash scripts/test_device_syslog_image.sh tnac:ci
```

These runners generate ephemeral random credentials and disposable containers/networks/volumes, apply all committed migrations, verify runtime isolation, TLS 1.3, TACACS+ `TCP/49`, and Device Syslog `UDP/514`, then tear down cleanly.

## 3. Container vulnerability scan (Trivy gate)

CI verifies both built images with **Trivy** (`--scanners vuln`) and enforces a strict **`0 Critical / 0 High`** policy via `scripts/check_trivy.py`:

```bash
trivy image --scanners vuln --timeout 10m --format json --output artifacts/trivy-tnac.json tnac:ci
trivy image --scanners vuln --timeout 10m --format json --output artifacts/trivy-postgres.json tnac-postgres:ci
python scripts/check_trivy.py artifacts/trivy-tnac.json artifacts/trivy-postgres.json
```

CI also executes **Gitleaks**, **Semgrep** (OWASP Top 10 for Python & TypeScript), **Ruff** (`lint` + `format`), and **pip-audit**. Download complete scan JSON logs from any workflow run under **GitHub Actions → Artifacts** (retained for 30 days).

> [!NOTE]
> Automated software tests and container scans validate code quality and known dependency vulnerabilities; always test AAA policies, local fallback, and hardware interoperability on your own network devices before production rollout.
