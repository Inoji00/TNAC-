# TNAC+

[English](README.md) · **Tiếng Việt**

[![Release](https://img.shields.io/github/v/release/Inoji00/TNAC-?style=flat-square&color=4f6bed)](https://github.com/Inoji00/TNAC-/releases)
[![CI & Security Gate](https://img.shields.io/github/actions/workflow/status/Inoji00/TNAC-/ci.yml?branch=main&style=flat-square&label=CI%20%26%20Security)](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Ubuntu-24.04%20LTS%20%7C%20Docker%20Compose%20v2-38bdf8?style=flat-square)](#cài-đặt-nhanh-ubuntu-2404-lts)

**TNAC+** là máy chủ tự lưu trữ tích hợp **TACACS+ AAA**, **Sao lưu cấu hình Switch tự động**, **Báo cáo tuân thủ định kỳ** và **Device Syslog** dành cho đội ngũ vận hành mạng. Hệ thống triển khai gọn trên Ubuntu bằng Docker Compose, kèm giao diện quản trị Web HTTPS song ngữ **Tiếng Việt / English**.

> [!IMPORTANT]
> **Phạm vi triển khai & Kiểm chứng:** Chỉ triển khai TNAC+ bên trong **Management VLAN** hoặc mạng quản trị **Out-of-Band (OOB)** được cô lập — không mở trực tiếp cổng TACACS+ (`TCP/49`), Syslog (`UDP/514`) hay Web Admin (`HTTPS/8443`) ra Internet công cộng. Đã kiểm chứng trên thiết bị **Cisco Catalyst 2960X** thực tế; luôn kiểm thử chính sách AAA và giữ sẵn tài khoản cứu hộ local/console trước khi đưa vào vận hành chính thức.

---

## Tính năng cốt lõi (`v1.6.5`)

| Nhóm tính năng | Chi tiết hoạt động |
| --- | --- |
| **TACACS+ AAA & Chính sách lệnh** | Xác thực (AuthN), phân quyền EXEC & câu lệnh (AuthZ) và ghi nhật ký lệnh (Accounting) qua `TCP/49`, kèm quản lý phiên bản chính sách, quy trình phê duyệt, mô phỏng trước khi áp dụng và **Nhóm thiết bị (Device Access Groups)** với khóa dùng chung mã hóa. |
| **Phân quyền Web RBAC & Phạm vi thiết bị** | Mô hình 1 tài khoản thống nhất (`Admin`, `Read-Only`, `Custom`), phân quyền từng màn hình và **cách ly chặt theo Nhóm thiết bị / IP thiết bị** xuyên suốt Dashboard, Thiết bị, Config Backups, AAA Logs, Syslog và Báo cáo tuân thủ. |
| **Sao lưu cấu hình Switch tự động & Diff** | Tự động chụp cấu hình theo lịch hằng ngày và **ngay khi có lệnh thay đổi cấu hình qua TACACS+**, tích hợp **ghim khóa SSH TOFU**, tự động che mật khẩu/khóa (`<REDACTED>`), chống lưu trùng và xem **Diff từng dòng** (`Cisco IOS/IOS-XE`, `Aruba OS-CX`, `FortiGate`, `Generic`). |
| **Báo cáo tuân thủ (CSV / HTML / Webhook)** | Tổng hợp theo **Tuần (`7d`)** và **Tháng (`30d`)** gồm tỷ lệ đăng nhập, top đăng nhập sai, lệnh đổi cấu hình (đã che bí mật), trạng thái backup và tài khoản bị khóa — hỗ trợ xuất **CSV** an toàn, **HTML** độc lập hoặc gửi tự động qua **Slack / Mattermost**. |
| **Device Syslog độc lập** | Thu thập Syslog vận hành qua IPv4 `UDP/514` (kể cả thiết bị chưa đăng ký TACACS+), phân loại profile Switch/Router/Firewall, tìm kiếm trực tiếp trên Web, lưu giữ 30 ngày và xuất file lưu trữ theo ngày. |
| **Cảnh báo Slack & Mattermost** | Gửi thông báo gần thời gian thực cho đăng nhập, câu lệnh đã che bí mật, tài khoản bị khóa, đột biến đăng nhập sai và ngưỡng tài nguyên/dịch vụ qua HTTPS ra ngoài đã xác minh chứng chỉ. |
| **Giao diện hiện đại & Tài liệu tích hợp** | Giao diện Neumorphism **Sáng / Tối**, song ngữ đầy đủ **Tiếng Việt / English**, nút gợi ý `i` tại từng mục cấu hình và trung tâm **Integrations → Documentation** tích hợp bộ sinh lệnh CLI mẫu cho switch. |

---

## Kiến trúc & Ranh giới mạng

```mermaid
flowchart LR
    Admin["Trình duyệt Quản trị viên"] -- "HTTPS :8443" --> Appliance
    Devices["Switch / Router / Firewall"] <-- "TACACS+ TCP :49 (AAA)" --> Appliance
    Devices -- "Syslog UDP :514" --> Appliance
    Appliance -- "SSH TCP :22 (Backup TOFU)" --> Devices
    Appliance -- "HTTPS ra ngoài" --> Webhook["Slack / Mattermost"]

    subgraph Appliance ["Máy chủ TNAC+ (Management VLAN / OOB)"]
        Console["Giao diện Web & Phân quyền RBAC"]
        AAA["Lõi TACACS+ AAA & Chính sách"]
        Backup["Sao lưu cấu hình & So sánh Diff"]
        Syslog["Bộ thu Device Syslog"]
        Store[("Cơ sở dữ liệu mã hóa & Kho lưu trữ Log")]
        Console --- Store
        AAA --- Store
        Backup --- Store
        Syslog --- Store
    end
```

### Luồng vận hành: Thay đổi cấu hình → Sao lưu → Báo cáo tuân thủ

```mermaid
flowchart LR
    Login["Kỹ sư SSH vào Switch"] --> Auth["Xác thực & Phân quyền TACACS+"]
    Auth --> Cmd["Ghi nhận lệnh đổi cấu hình (Accounting)"]
    Cmd --> Snap["Tự động chụp Backup SSH (TOFU + Che mật khẩu + Diff)"]
    Snap --> Audit["Nhật ký & Báo cáo tuân thủ (CSV / HTML)"]
    Audit --> Notify["Cảnh báo tức thì & Báo cáo định kỳ qua Webhook"]
```

---

## Cài đặt nhanh (Ubuntu 24.04 LTS)

**Yêu cầu:** Máy ảo Linux `amd64` (`Ubuntu 24.04 LTS`), `Python 3.12+` kèm `venv`, `Docker Engine` + `Buildx` + `Compose v2`, `git`, `unzip`, `iproute2` và 1 địa chỉ IPv4 trong mạng quản trị.

<details>
<summary>Cài đặt gói tiên quyết trên VM Ubuntu 24.04 LTS mới</summary>

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git unzip iproute2 python3 python3-venv
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

</details>

### 1. Tải mã nguồn và cài đặt

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git TNAC
cd TNAC
sudo bash install.sh
```

*(Bạn có thể truyền thẳng dải mạng quản trị làm tham số, ví dụ `sudo bash install.sh 192.0.2.0/24`, hoặc tải gói cài đặt `TNAC-v1.6.5.zip` kèm checksum tại [GitHub Releases](https://github.com/Inoji00/TNAC-/releases).)*

### 2. Kiểm tra dịch vụ & đăng nhập

```bash
sudo bash tnac status
sudo bash tnac credentials
```

Chạy `credentials` trong terminal riêng tư, mở `https://<ip-quan-tri>:8443/`, đổi mật khẩu ban đầu và kiểm tra các dịch vụ đều xanh trên **Tổng quan (Overview)**.

### 3. Kết nối thiết bị mạng đầu tiên

1. Vào **Thiết bị mạng → Thiết bị (Devices)** để khai báo IPv4 nguồn và khóa TACACS+ dùng chung.
2. Vào **Danh tính & Truy cập → Người dùng (Users)** để tạo tài khoản SSH switch và gán quyền EXEC tại **Quyền thiết bị (Device Permissions)**.
3. Mở **Tích hợp → Tài liệu (Documentation)** ngay trên Web (hoặc xem [Hướng dẫn Cisco IOS AAA](docs/CISCO-AAA.vi.md)) để lấy mẫu lệnh dán vào switch, sau đó kiểm tra log tại **Nhật ký & Giám sát → AAA Logs**.

---

## Bảo mật & Kiểm chứng liên tục

- **Phòng thủ nhiều lớp:** Kiểm tra RBAC & Phạm vi thiết bị ở tầng máy chủ trên mọi API, mã hóa bí mật lưu trữ (`AES-256-GCM`), băm mật khẩu Argon2id, Web Admin TLS 1.3 kèm đầy đủ HTTP security headers & chống CSRF, ghim khóa SSH TOFU cho sao lưu cấu hình, và xuất báo cáo chống XSS / CSV formula injection.
- **Tự động kiểm tra trên mỗi phiên bản (CI):** Chạy toàn bộ kiểm thử Python, PostgreSQL thực, Docker Compose, TypeScript strict, UI kết hợp **Gitleaks**, **Semgrep OWASP SAST**, **Ruff Security (`S`)**, **pip-audit** và **Trivy** (`0 Critical / 0 High`).
- Xem chi tiết nguyên tắc bảo mật & quy trình báo cáo lỗ hổng tại [SECURITY.vi.md](SECURITY.vi.md).

---

## Danh mục tài liệu

| Chủ đề | Tiếng Việt | English |
| --- | --- | --- |
| **Cài đặt** | [Cài đặt trên Ubuntu](docs/INSTALL.vi.md) | [Install on Ubuntu](docs/INSTALL.md) |
| **Cấu hình Switch AAA** | [Hướng dẫn Cisco IOS AAA](docs/CISCO-AAA.vi.md) | [Cisco IOS AAA Guide](docs/CISCO-AAA.md) |
| **Device Syslog** | [Hướng dẫn Device Syslog](docs/DEVICE-SYSLOG.vi.md) | [Device Syslog Guide](docs/DEVICE-SYSLOG.md) |
| **Vận hành hằng ngày** | [Vận hành, Cảnh báo & Khôi phục](docs/OPERATIONS.vi.md) | [Operations, Alerts & Recovery](docs/OPERATIONS.md) |
| **Nâng cấp phiên bản** | [Hướng dẫn nâng cấp (`v1.6.5`)](docs/UPGRADE.vi.md) | [Upgrade Guide (`v1.6.5`)](docs/UPGRADE.md) |
| **Bảo mật** | [Chính sách & Bảo mật](SECURITY.vi.md) | [Security & Hardening](SECURITY.md) |
| **Kiểm thử & CI** | [Tái lập kiểm thử & Quét bảo mật](docs/TESTING.vi.md) | [Reproduce Tests & Scans](docs/TESTING.md) |
| **Phát hành & Pháp lý** | [Lịch sử thay đổi](CHANGELOG.vi.md) · [Miễn trừ trách nhiệm](docs/DISCLAIMER.vi.md) · [Giấy phép MIT](LICENSE) | [Changelog](CHANGELOG.md) · [Disclaimer](docs/DISCLAIMER.md) |

---

## Góp ý & Báo lỗi

- Lỗi vận hành & đề xuất tính năng: mở tại [GitHub Issues](https://github.com/Inoji00/TNAC-/issues) *(luôn che địa chỉ IP nội bộ, khóa dùng chung, mật khẩu và log nhạy cảm trước khi đăng)*.
- Lỗ hổng bảo mật: báo cáo riêng tư qua [GitHub Security Advisories](https://github.com/Inoji00/TNAC-/security/advisories/new) — xem thêm [SECURITY.vi.md](SECURITY.vi.md).
