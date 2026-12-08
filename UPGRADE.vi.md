# Nâng cấp lên v1.4.1

[English](UPGRADE.md) · **Tiếng Việt**

Bản này bổ sung migration `038_web_administrators.sql` (tổng cộng 38 migration). Sao lưu PostgreSQL, thử restore vào container riêng và lưu cấu hình Compose cùng đúng image ID đang chạy để rollback. Nếu thiếu image cũ, cần bản sao toàn VM có thể khôi phục.

Build và quét hai image từ checkout riêng theo [hướng dẫn kiểm thử](TESTING.vi.md). Với VM chế độ chỉ mật khẩu đang ở 37 migration, áp dụng đồng thời migration `038`, phân quyền role và image mới trong cửa sổ bảo trì:

```bash
sudo python3 scripts/update_web_admins.py --deploy-dir "$HOME/TNAC+" --image tnac:ci
```

Nếu cần nâng luôn image PostgreSQL, cập nhật thêm tham chiếu image `postgres` trong Compose project hiện hữu và tạo lại cả bốn service (`postgres`, `app`, `admin`, `proxy`) vì Web Admin và proxy phụ thuộc namespace của PostgreSQL. Giữ các volume hiện có. Kiểm tra trạng thái service, đăng nhập HTTPS và xác thực, cấp quyền, accounting trên thiết bị.

- [Triển khai và rollback Device Syslog](DEVICE-SYSLOG.md)

Nếu đã bật giám sát Slack, hãy cập nhật tiến trình trên host sau khi nâng image Web Admin. Chạy từ thư mục source v1.4.1 đã xác minh.

```bash
monitor=/usr/local/lib/tnac-monitoring
sudo test -f "$monitor/slack_monitor.py"
sudo cp -p "$monitor/slack_monitor.py" "$monitor/slack_monitor.py.v1.4.1-backup"
sudo install -m 0644 scripts/slack_monitor.py "$monitor/slack_monitor.py.new"
sudo cp -p "$monitor/alert_storage.py" "$monitor/alert_storage.py.v1.4.1-backup"
sudo install -m 0644 src/tacacs_appliance/alert_storage.py "$monitor/alert_storage.py.new"
sudo mv "$monitor/slack_monitor.py.new" "$monitor/slack_monitor.py"
sudo mv "$monitor/alert_storage.py.new" "$monitor/alert_storage.py"
sudo systemctl restart tnac-alerts.service
sudo systemctl is-active tnac-alerts.service
```
