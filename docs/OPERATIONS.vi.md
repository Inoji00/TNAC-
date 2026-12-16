# Vận hành TNAC+ hằng ngày

[English](OPERATIONS.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

Chạy các lệnh CLI bên dưới từ thư mục cài đặt TNAC+ trên máy chủ Ubuntu.

## 1. Bảng lệnh CLI quản trị

| Lệnh | Mục đích |
| --- | --- |
| `sudo bash tnac status` | Xem trạng thái các dịch vụ, sức khỏe hệ thống và cổng kết nối. |
| `sudo bash tnac start` | Khởi động hệ thống đã cài đặt. |
| `sudo bash tnac stop` | Dừng hệ thống (giữ nguyên volume dữ liệu PostgreSQL và log). |
| `sudo bash tnac snapshot` | Làm mới tức thì ảnh trạng thái dịch vụ và tài nguyên host. |
| `sudo bash tnac enable-monitoring` | Cài đặt hoặc cập nhật dịch vụ giám sát nền và gửi cảnh báo nhanh. |
| `sudo bash tnac credentials` | Xem thông tin tài khoản khởi tạo ban đầu (chỉ chạy trong terminal riêng tư). |
| `sudo bash tnac reset-admin` | Đặt lại mật khẩu quản trị viên khởi tạo và ngắt toàn bộ phiên Web cũ. |
| `sudo bash tnac enable-admin` | Bật lại hoặc mở khóa quản trị viên khởi tạo từ terminal root. |
| `sudo bash tnac rebind` | Đổi IP quản trị, tên miền DNS hoặc nạp chứng chỉ TLS tin cậy. |

## 2. Kiểm tra sự cố dịch vụ

```bash
sudo bash tnac status
sudo docker ps -a --filter name=tnac- --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
sudo docker logs --tail 50 tnac-admin
sudo docker logs --tail 50 tnac-proxy
sudo docker logs --tail 50 tnac-app
sudo docker logs --tail 50 tnac-syslog
```

Luôn che tên máy chủ, IP nội bộ và thông tin nhạy cảm trước khi chia sẻ log ra ngoài. Khi kiểm tra lỗi TACACS+, xác nhận cổng `TCP/49` thông suốt và IP nguồn switch khớp với mục đã đăng ký trong **Thiết bị mạng → Thiết bị**.

## 3. Nạp chứng chỉ TLS do CA nội bộ cấp cho Web Admin

Trỏ DNS nội bộ về IPv4 quản trị của VM. Chuẩn bị file chuỗi chứng chỉ PEM (`fullchain.pem`), khóa bí mật (`privkey.pem`, quyền `0600`) và CA bundle (`ca-bundle.pem`), sau đó chạy trong khung bảo trì ngắn:

```bash
sudo bash tnac rebind --admin-domain tnac.example.net \
  --cert-file /path/to/fullchain.pem \
  --key-file /path/to/privkey.pem \
  --ca-file /path/to/ca-bundle.pem
sudo bash tnac status
```

Khi dịch vụ báo healthy, truy cập `https://tnac.example.net:8443/`.

## 4. Phân quyền Web Console (RBAC) & Phạm vi thiết bị

Từ bản `v1.5.0`, phân quyền Web Console được quản lý trực tiếp chung bảng với tài khoản TACACS+ tại **Danh tính & Truy cập → Người dùng** (cột **Web Console → Cấp quyền / Sửa**):

- **Mẫu vai trò:** Chọn **Admin** (toàn quyền), **Read-Only** (chỉ xem, không sửa/xóa hay lộ Shared Key) hoặc **Tùy chỉnh (Custom)** để chọn chi tiết quyền *Xem / Quản lý* từng nhóm chức năng.
- **Phạm vi thiết bị (Device Scope):** Chọn **Tất cả thiết bị** hoặc **Giới hạn thiết bị** theo **Nhóm thiết bị** và/hoặc từng **Thiết bị** cụ thể. Tài khoản bị giới hạn chỉ thấy dữ liệu của đúng switch được giao trên Tổng quan, Thiết bị, Config Backups, AAA Logs, Lịch sử lệnh, Device Syslog và Báo cáo tuân thủ.
- Thay đổi phân quyền có hiệu lực ngay lập tức.

## 5. Sao lưu cấu hình Switch tự động & SSH TOFU

Cấu hình thông tin SSH backup và lịch chạy tại **Tích hợp → Sao lưu cấu hình → Backup Settings**:

- Chọn đúng profile hãng (`Cisco IOS / IOS-XE`, `Aruba OS-CX`, `FortiGate` hoặc `Generic`), lịch cron hằng ngày và số phiên bản lưu giữ.
- Giữ bật tùy chọn **Che mật khẩu, khóa TACACS & SNMP community** để tự động ẩn bí mật thành `<REDACTED>` trước khi lưu.
- **Ghim khóa SSH TOFU:** Ở lần sao lưu thành công đầu tiên, TNAC+ tự ghim vân tay SSH host key của từng switch. Nếu khóa SSH của switch thay đổi về sau (thay phần cứng hoặc tạo lại khóa), TNAC+ sẽ tự chặn kết nối cho đến khi quản trị viên đối chiếu trực tiếp trên console switch và bấm **Tin cậy khóa mới (Trust new key)**.
- Giữ tắt tùy chọn **Cho phép thuật toán SSH cũ** trừ khi bắt buộc kết nối switch đời quá cũ.

## 6. Báo cáo tuân thủ định kỳ (Tuần / Tháng)

Mở **Nhật ký & Giám sát → Báo cáo (Reports)** để xem thẻ **Báo cáo tuân thủ (Compliance Report)** theo mốc **Tuần (`7d`)** hoặc **Tháng (`30d`)**:

- Tổng hợp tỷ lệ xác thực thành công/thất bại, top đăng nhập sai, lệnh thay đổi cấu hình đã che bí mật, tình trạng sao lưu cấu hình và tài khoản bị khóa/tắt (lọc chặt theo RBAC & Phạm vi thiết bị của tài khoản đang xem).
- Bấm **Xuất CSV** hoặc **Xuất HTML** để tải báo cáo phục vụ kiểm toán.
- Quản trị viên toàn quyền có thể bấm **Gửi qua Webhook** để gửi ngay, hoặc bật gửi tự động **Hàng tuần / Hàng tháng** tại **Tích hợp → Cảnh báo & Webhook → Lịch gửi báo cáo tuân thủ định kỳ**.

## 7. Cảnh báo Slack & Mattermost

Mở **Tích hợp → Cảnh báo & Webhook** bằng tài khoản quản trị toàn quyền:

1. Tạo một Incoming Webhook trên Slack hoặc Mattermost.
2. *(Riêng Mattermost tự triển khai)* Khai báo biến `TNAC_MATTERMOST_HOST=<ten-mien-mattermost>` trong cấu hình systemd drop-in cho dịch vụ giám sát/cảnh báo rồi nạp lại systemd để chỉ cho phép gửi tới đúng host tin cậy.
3. Dán Webhook URL HTTPS vào TNAC+, bật các nhóm sự kiện cần theo dõi (hạ tầng, khóa tài khoản/đăng nhập sai, hoặc hoạt động người dùng gần thời gian thực), chọn thêm lịch báo cáo tuân thủ nếu muốn, bấm **Lưu thay đổi** và thử bằng **Gửi cảnh báo thử**.

Webhook URL được lưu trữ riêng ngoài cơ sở dữ liệu và không bao giờ trả ngược về API đọc. Máy chủ Ubuntu chỉ cần kết nối HTTPS ra ngoài tới đích Webhook, không cần mở thêm cổng vào nào.

Kiểm tra nhanh dịch vụ giám sát/cảnh báo khi cần:

```bash
sudo bash tnac enable-monitoring
sudo systemctl status tnac-alerts.service --no-pager -n 10
sudo systemctl list-timers --all tnac-snapshot.timer
```

*(Tham khảo: [Tài liệu Slack Incoming Webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/))*

## 8. Khóa tài khoản & khôi phục quản trị viên

- Nhập sai mật khẩu liên tiếp nhiều lần sẽ tự động khóa tài khoản trên cả TACACS+ lẫn đăng nhập Web. Quản trị viên có quyền mở khóa tại **Danh tính & Truy cập → Người dùng → Mở khóa (Unlock)**.
- Khi cần đặt lại mật khẩu quản trị viên khởi tạo từ terminal root riêng tư trên máy chủ Ubuntu:

```bash
cd "$HOME/TNAC+"
sudo bash tnac reset-admin
```

Gõ `RESET` để xác nhận và nhập mật khẩu mạnh mới hai lần. Nếu tài khoản khởi tạo bị vô hiệu hóa, chạy `sudo bash tnac enable-admin` và gõ `ENABLE` để kích hoạt lại mà vẫn giữ nguyên cấu hình cũ.

## Tài liệu liên quan

- [Cài đặt trên Ubuntu](INSTALL.vi.md)
- [Hướng dẫn Device Syslog](DEVICE-SYSLOG.vi.md)
- [Hướng dẫn nâng cấp (`v1.6.5`)](UPGRADE.vi.md)
- [Chính sách & Bảo mật](../SECURITY.vi.md)
