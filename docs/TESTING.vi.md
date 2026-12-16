# Tái lập Kiểm thử tự động & Quét bảo mật

[English](TESTING.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

Workflow [Tests and image security](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) chạy tự động trên mỗi lần push vào `main`, pull request, tag phát hành và khi kích hoạt thủ công. Luôn đối chiếu đúng mã commit hoặc tag phiên bản bạn dự định triển khai.

## 1. Kiểm thử Python, Frontend & phân tích tĩnh

Yêu cầu: Linux (`amd64`), Python 3.12+, Docker Engine kèm Compose v2 và Node.js 22+. Nên chạy kiểm thử tích hợp trên máy hoặc VM thử nghiệm riêng.

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-verify
cd tnac-verify
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[test]'

# Kiểm tra quyền riêng tư, bộ unit test Python & hồi quy bảo mật
python scripts/check_release_privacy.py
python scripts/run_tests.py --report artifacts/python.json

# Kiểm tra TypeScript strict, khớp bundle & UI tests
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run check
npm --prefix frontend test
npm --prefix tests/ui ci --ignore-scripts
npm --prefix tests/ui test
```

Các bài test cần PostgreSQL thật sẽ tự động đánh dấu `skipped` nếu chạy không kèm container DB tạm và luôn được thống kê tách biệt.

## 2. Kiểm thử tích hợp PostgreSQL thật & Docker Compose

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

Bộ kiểm thử tự sinh thông tin đăng nhập tạm thời và container/volume/network tách biệt, áp dụng toàn bộ migration, kiểm chứng phân quyền DB, TLS 1.3, TACACS+ `TCP/49` và Device Syslog `UDP/514` rồi tự dọn sạch.

## 3. Quét lỗ hổng Container Image (Cổng kiểm duyệt Trivy)

CI quét cả 2 image đã build bằng **Trivy** (`--scanners vuln`) và áp dụng cổng chặn **`0 Critical / 0 High`** qua `scripts/check_trivy.py`:

```bash
trivy image --scanners vuln --timeout 10m --format json --output artifacts/trivy-tnac.json tnac:ci
trivy image --scanners vuln --timeout 10m --format json --output artifacts/trivy-postgres.json tnac-postgres:ci
python scripts/check_trivy.py artifacts/trivy-tnac.json artifacts/trivy-postgres.json
```

Ngoài ra CI còn chạy tự động **Gitleaks**, **Semgrep** (OWASP Top 10 cho Python & TypeScript), **Ruff** (`lint` + `format`) và **pip-audit**. Bạn có thể tải toàn bộ báo cáo JSON tại mục **GitHub Actions → Artifacts** của từng lần chạy (lưu giữ 30 ngày).

> [!NOTE]
> Kiểm thử tự động và quét lỗ hổng giúp đảm bảo chất lượng mã nguồn và thư viện; luôn nghiệm thu thực tế chính sách AAA, cơ chế fallback local và độ tương thích trên thiết bị mạng của bạn trước khi đưa vào vận hành chính thức.
