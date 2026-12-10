# TNAC+ v1.5.0

[English](README.md) · **Tiếng Việt**

[Giấy phép MIT](LICENSE) · [Sử dụng có trách nhiệm và miễn trừ trách nhiệm](DISCLAIMER.vi.md)

TNAC+ giúp kỹ sư mạng quản lý quyền truy cập thiết bị, theo dõi phiên quản trị và tìm sự kiện Syslog từ một Web console. Người vận hành có thể gửi cảnh báo đến Slack hoặc Mattermost.

**[Báo cáo Pentest Artex & Bảo mật](ARTEX-PENTEST.vi.md)** · **[Kiểm chứng bảo mật](SECURITY-VALIDATION.vi.md)** · [Kết quả CI theo commit](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml) · [Chạy lại kiểm thử và quét image](TESTING.vi.md)

> [!TIP]
> **Đã kiểm chứng bảo mật & Pentest [ARTEX](https://github.com/BaaRai/ARTEX) (`v1.5.0`):** Đánh giá bằng **[ARTEX (`BaaRai/ARTEX`)](https://github.com/BaaRai/ARTEX)** (hệ thống AI autonomous penetration testing self-hosted chạy Gitleaks, Semgrep, Trivy) và kiểm thử PostgreSQL thật — **0 lỗ hổng khai thác**, **0 bí mật bị lộ**, **0 Critical / 0 High CVE** (`tnac-postgres`: 0 CVE ở mọi mức độ). Xem báo cáo chi tiết và lộ trình bảo mật tại **[ARTEX-PENTEST.vi.md](ARTEX-PENTEST.vi.md)**.

### Điểm mới trên v1.5.0
- **Phân quyền Web Console chi tiết & Phạm vi thiết bị (`040_web_admin_rbac.sql`):** Mô hình 1 tài khoản dùng chung cho cả SSH vào switch và tùy chọn đăng nhập Web Console (`Admin`, `Read-Only`, `Custom`), phân quyền từng tính năng và giới hạn tầm nhìn theo Nhóm thiết bị / IP thiết bị trên toàn bộ Devices, Device Groups, AAA Logs, Accounting và Device Syslog.
- **Giao diện Neumorphism Soft UI hoàn chỉnh (Light & Dark Mode):** Overview Dashboard không đường kẻ với `AAA activity` & `Top failed auth` đồng bộ theo mốc `24h / 7d / 30d`, sidebar liền mạch đóng/mở mượt, chuẩn hóa toàn bộ trang danh sách (Compact mặc định, chip KPI lọc nhanh tương phản cao), trang Alerts gọn 1 màn hình, màn hình Login nơ-ron động và hộp thoại Connection guide 1 dòng liền mạch.
- **Tối ưu hiệu năng & Bảo mật:** Loại bỏ toàn bộ `innerHTML` động và mã thừa, tách canvas nền Login ra ngoài React `#root` & debounce `MutationObserver` giúp chuyển trang sau đăng nhập mượt tức thì, và khóa allowlist chặt cho `/api/dashboard?window=24h|7d|30d`.

> [!IMPORTANT]
> **Đã kiểm chứng trên switch Cisco.** TNAC+ đã được thử trên Cisco Catalyst trong lab với đăng nhập TACACS+, cấp quyền EXEC, ghi log phiên và lệnh, và thu Syslog vận hành. Khả năng tương thích phụ thuộc model, hệ điều hành, firmware và cấu hình switch.
>
> **Cần hỗ trợ tích hợp hãng khác?** Nếu chưa kết nối được, gửi email đến **[lehoangtuansang@gmail.com](mailto:lehoangtuansang@gmail.com)**. Ghi rõ hãng, model, OS/firmware, tính năng cần dùng và lỗi hoặc log mẫu đã che thông tin nhạy cảm. Phản hồi của bạn giúp xử lý vướng mắc, mở rộng phạm vi kiểm thử và cải thiện TNAC+ cho cộng đồng.

> [!WARNING]
> **Khuyến nghị bảo mật khi triển khai TACACS+ TCP/49:** TACACS+ truyền thống (TCP/49, [RFC 8907 §10](https://www.rfc-editor.org/rfc/rfc8907.html#section-10)) chỉ dùng làm rối MD5/XOR thay vì TLS. Luôn triển khai TCP/49 trong **Management VLAN / mạng OOB cô lập** (hoặc bọc **IPsec / WireGuard** qua WAN), khóa tường lửa cho TCP/49 & HTTPS/8443, và dùng **khóa ngẫu nhiên ≥ 16–24 ký tự** tách theo từng vùng bảo mật. Xem chi tiết tại [SECURITY.vi.md](SECURITY.vi.md).

## Cài mới trên Ubuntu

Clone nhánh mặc định bên dưới để lấy bộ cài hiện tại.

Cần Ubuntu amd64 (khuyến nghị **Ubuntu 24.04 LTS** vì đã tích hợp sẵn Python 3.12), Python 3.12 trở lên có `venv`, Docker Engine, Buildx, Compose v2 và IPv4 quản trị. VM cần Internet để tải image nền và dependency.

<details>
<summary><strong>Máy chưa cài sẵn Python 3.12+ / Docker?</strong> Bấm để xem lệnh cài đặt đầy đủ môi trường trên Ubuntu</summary>

```bash
# 1. Cài các gói nền (Python 3.12+, venv, git, unzip, iproute2, curl)
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git unzip iproute2 python3 python3-venv python3-pip

# 2. Thêm kho APT chính thức của Docker và cài Docker Engine + Buildx + Compose v2
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

# 3. Kiểm tra lại toàn bộ điều kiện (Python phải >= 3.12)
python3 --version
docker --version
docker buildx version
docker compose version
```

> Nếu máy đang dùng Ubuntu 22.04 LTS (mặc định là Python 3.10), hãy nâng cấp lên **Ubuntu 24.04 LTS** hoặc cài thêm Python 3.12 (`python3.12` + `python3.12-venv`) trước khi chạy `install.sh`.

</details>

```bash
git clone https://github.com/Inoji00/TNAC-.git 'TNAC+'
cd 'TNAC+'
sudo bash install.sh
sudo bash tnac status
```

Khi được hỏi subnet, nhập CIDR chứa IPv4 của VM. Mở URL HTTPS trình cài hiển thị. Chạy `sudo bash tnac credentials` trong terminal riêng để lấy tài khoản khởi tạo và đổi mật khẩu sau khi đăng nhập.

## Kiến trúc triển khai

Ba điểm vào trên IP quản trị phục vụ ba nhu cầu riêng. Web Admin đọc Syslog qua volume gắn ở chế độ chỉ đọc.

```mermaid
flowchart LR
    Browser -->|HTTPS 8443| Proxy -->|Unix socket| Admin["Web Admin"]
    Device -->|TACACS+ TCP 49| AAA
    Device -->|Syslog UDP 514| Collector
    AAA --> PG[(PostgreSQL)]
    Admin --> PG
    Collector --> Logs[(Syslog volume)]
    Admin -->|read only| Logs
```

## Xác minh sau khi cài

Kiểm tra sức khỏe container bằng `sudo bash tnac status`, sau đó đăng nhập Web Admin. Dùng tài khoản thử để mở một phiên SSH mới tới thiết bị đã đăng ký. Đối chiếu kết quả trong AAA logs. Muốn thấy từng lệnh, bật command accounting trên thiết bị. Với Syslog, gửi một sự kiện rồi tìm theo IP nguồn trong **Device Syslog**.

```mermaid
flowchart TD
    S["Device AAA requests"] --> A["Authentication: check credentials"]
    S --> E["EXEC authorization: resolve group mapping"]
    S --> C["Command authorization: evaluate active policy"]
    S --> R["Accounting: record session or command"]
```

Thiết bị quyết định gửi loại yêu cầu nào. Cấp quyền EXEC qua ánh xạ nhóm có thể hoạt động độc lập với command authorization.

## Hướng dẫn

- [Cài đặt và xác minh HTTPS](INSTALL.vi.md)
- [CLI vận hành và xử lý sự cố](OPERATIONS.vi.md)
- [Kiểm soát bảo mật, bản vá CVE và phạm vi kiểm thử](SECURITY.vi.md)
- [Nâng cấp appliance v1.0 đang sử dụng](UPGRADE.vi.md)
- [Lịch sử phát hành](CHANGELOG.vi.md)
- [Kết nối switch Cisco với TNAC+ (Anh–Việt)](CISCO-AAA.md)
- [Triển khai và rollback Device Syslog](DEVICE-SYSLOG.md)
