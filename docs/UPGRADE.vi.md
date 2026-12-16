# Hướng dẫn nâng cấp lên `v1.6.5`

[English](UPGRADE.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

Phiên bản `v1.6.5` sử dụng tổng cộng **42 migration cơ sở dữ liệu** (`001` đến `042_config_backup_hostkeys.sql`). Nâng cấp từ `v1.6.1`, `v1.6.2`, `v1.6.3` hoặc `v1.6.4` **không thêm migration mới**.

## 1. Chuẩn bị bắt buộc trước khi nâng cấp

1. Sao lưu đầy đủ PostgreSQL (và kiểm chứng phục hồi thử), thư mục triển khai hiện tại và volume cấu hình cảnh báo.
2. Ghi lại Image ID đang chạy để sẵn sàng hoàn tác khi cần.
3. Thực hiện trong khung bảo trì ngắn và giữ sẵn đường truy cập cứu hộ console/OOB trên switch.

## 2. Build image `v1.6.5` sạch từ tag phát hành

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-v165
cd tnac-v165
sudo docker build --pull -t tnac:v1.6.5 .
```

## 3. Chạy lệnh nâng cấp tương ứng phiên bản đang dùng

Thay `"$HOME/TNAC+"` bằng thư mục cài đặt thực tế của bạn nếu khác:

| Phiên bản đang chạy | Lệnh nâng cấp (chạy từ thư mục `tnac-v165`) |
| --- | --- |
| **`v1.6.1` – `v1.6.4`** *(đã đủ 42 migration)* | `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.5.x` – `v1.6.0`** *(bổ sung migration `041`–`042` Config Backup & SSH TOFU)* | `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.4.3` – `v1.4.x`** *(bổ sung `040` RBAC trước, sau đó `041`–`042`)* | Chạy `sudo python3 scripts/update_web_admin_rbac.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` rồi chạy tiếp `sudo python3 scripts/update_config_backups.py --deploy-dir "$HOME/TNAC+" --image tnac:v1.6.5` |
| **`v1.4.2` trở về trước** | Chạy lần lượt: `update_web_admins.py` (`038`) → `update_device_groups.py` (`039`) → `update_web_admin_rbac.py` (`040`) → `update_config_backups.py` (`041`–`042`), hoặc cài mới sạch `v1.6.5`. |

## 4. Cập nhật dịch vụ giám sát & cảnh báo trên host

Sau khi cập nhật container ứng dụng, làm mới dịch vụ giám sát/cảnh báo trên host để Báo cáo tuân thủ định kỳ và Webhook dùng đúng mã nguồn `v1.6.5`:

```bash
cd "$HOME/TNAC+"
sudo bash tnac enable-monitoring
sudo bash tnac status
sudo systemctl is-active tnac-alerts.service
```

*(Nếu build từ thư mục checkout riêng `tnac-v165`, nhớ đồng bộ mã `scripts/` và `src/` mới sang thư mục triển khai trước khi chạy `enable-monitoring`.)*

## 5. Kiểm tra nghiệm thu sau nâng cấp

- Kiểm tra tất cả container báo `healthy` qua `sudo bash tnac status`.
- Đăng nhập Web Console (`https://<ip-quan-tri>:8443/`), xác nhận trang **Tổng quan** hiển thị **`v1.6.5`** và kiểm tra thẻ **Báo cáo tuân thủ (Compliance Report)** tại **Nhật ký & Giám sát → Báo cáo**.
- Thử đăng nhập TACACS+ vào switch, kiểm tra quyền EXEC, lưu lệnh, Config Backup và gửi thử Webhook.
- Nếu nâng cấp từ bản cũ chưa bật Device Syslog, xem thêm [Hướng dẫn Device Syslog](DEVICE-SYSLOG.vi.md).
