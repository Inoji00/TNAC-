# Cài đặt TNAC+ trên Ubuntu

[English](INSTALL.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

Trình cài đặt yêu cầu máy ảo Linux `amd64` (khuyến nghị `Ubuntu 24.04 LTS`) đã cài Python 3.12+ kèm `venv`, Docker Engine, Buildx, Compose v2, `git`, `unzip` và `iproute2`. Gán sẵn một địa chỉ IPv4 trong mạng quản trị cho VM và cho phép ra Internet trong lúc build để tải base image và thư viện Python. (Dải `192.0.2.0/24` trong tài liệu này chỉ là dải ví dụ theo chuẩn RFC 5737.)

## 1. Kiểm tra điều kiện tiên quyết

```bash
dpkg --print-architecture
python3 --version
docker --version
docker buildx version
docker compose version
ip -br -4 addr
```

Nếu thiếu Docker Engine hoặc plugin, cài theo [hướng dẫn Docker Engine cho Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Cài bổ sung `python3-venv`, `git`, `unzip`, `iproute2` qua `apt` nếu cần.

Bản cài mới sẽ tự động bật **Device Syslog** trên cổng `UDP/514` gắn vào IPv4 quản trị đã chọn. Đảm bảo các cổng `TCP/49`, `UDP/514`, `HTTPS/8443` đang trống trên VM và chỉ cho phép truy cập từ các mạng quản trị tin cậy qua tường lửa.

## 2. Tải mã nguồn và cài đặt (`v1.6.5`)

**Cách A — Clone trực tiếp tag phát hành:**

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git TNAC
cd TNAC
sudo bash install.sh
```

**Cách B — Cài từ gói Release ZIP đã xác minh SHA-256:**

```bash
sha256sum -c TNAC-v1.6.5.zip.sha256 && unzip TNAC-v1.6.5.zip
cd 'TNAC+'
sudo bash install.sh
```

*(Bạn có thể truyền thẳng subnet quản trị làm tham số, ví dụ `sudo bash install.sh 192.0.2.0/24`. Nếu VM có nhiều IP thuộc cùng subnet, hãy truyền đúng IP với hậu tố `/32`.)*

Trình cài đặt sẽ tự kiểm tra điều kiện môi trường, gắn TACACS+ (`TCP/49`), Device Syslog (`UDP/514`) và Web Admin (`HTTPS/8443`) vào IPv4 quản trị, giữ cơ sở dữ liệu hoàn toàn nội bộ, build image cục bộ, khởi tạo toàn bộ lược đồ cơ sở dữ liệu và bật dịch vụ giám sát nền.

## 3. Lấy tài khoản ban đầu và đăng nhập

```bash
sudo bash tnac status
sudo bash tnac credentials
```

1. Chạy `credentials` trong terminal riêng tư và không chia sẻ đầu ra.
2. Mở địa chỉ `https://<ip-quan-tri>:8443/` trên trình duyệt.
3. Đổi ngay mật khẩu quản trị ban đầu (mật khẩu mạnh gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt).
4. Đăng ký thiết bị mạng tại **Thiết bị mạng → Thiết bị (Devices)** với IPv4 nguồn của thiết bị và khóa TACACS+ riêng biệt.
5. Cấu hình switch đầu tiên theo **Tích hợp → Tài liệu (Documentation)** ngay trên Web hoặc [Hướng dẫn Cisco IOS AAA](CISCO-AAA.vi.md).

## Bước tiếp theo

- [Cấu hình Cisco IOS AAA](CISCO-AAA.vi.md)
- [Cấu hình Device Syslog](DEVICE-SYSLOG.vi.md)
- [Vận hành hằng ngày, Chứng chỉ TLS tin cậy & Cảnh báo Webhook](OPERATIONS.vi.md)
- [Hướng dẫn nâng cấp phiên bản](UPGRADE.vi.md)
