# Hướng dẫn Device Syslog

[English](DEVICE-SYSLOG.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

TNAC+ thu thập nhật ký Syslog vận hành từ thiết bị mạng qua IPv4 `UDP/514`, bao gồm cả các thiết bị chưa đăng ký TACACS+. Các bản cài đặt mới tự động bật sẵn **Device Syslog** trên địa chỉ IPv4 quản trị của máy chủ.

## 1. Ranh giới mạng

- Chỉ mở cổng `UDP/514` tại tường lửa mạng quản trị cho các dải IP thiết bị tin cậy.
- Syslog qua UDP không mã hóa và không xác thực nguồn; chỉ triển khai trong Management VLAN / mạng OOB được bảo vệ.
- Coi dữ liệu Syslog là thông tin vận hành nhạy cảm khi chia sẻ hoặc sao lưu.

## 2. Bật Device Syslog trên bản cài đặt cũ (tùy chọn)

Nếu bạn đang dùng bản cài cũ chưa có dịch vụ Device Syslog:

```bash
git clone --branch v1.6.5 --depth 1 https://github.com/Inoji00/TNAC-.git tnac-syslog-src
cd tnac-syslog-src
sudo docker build -t tnac:syslog .
read -r -p 'Management IPv4: ' listen_ip
sudo bash scripts/enable_device_syslog.sh "$HOME/TNAC+" "$listen_ip"
```

Lưu lại đường dẫn file sao lưu Compose do script in ra và kiểm tra dịch vụ bằng `sudo bash tnac status`.

## 3. Cấu hình gửi Syslog từ Switch Cisco

Thay `192.0.2.20` bằng địa chỉ IPv4 quản trị của TNAC+:

```ios
configure terminal
logging host 192.0.2.20
end
show logging
```

Tạo một sự kiện thử nghiệm an toàn trên cổng lab, sau đó mở mục **Device Syslog** ngay trên thanh menu trái của TNAC+ để lọc theo IP nguồn, profile, thời gian nhận, mức độ (severity) hoặc từ khóa. Khi đã xác nhận log về đầy đủ, lưu cấu hình trên switch bằng `copy running-config startup-config`.

## 4. Phân loại Profile thiết bị

Vào **Device Syslog → Quản lý profile thiết bị** để gán tên gợi nhớ và loại thiết bị (**Switch**, **Router** hoặc **Firewall**) theo IPv4 nguồn mà bộ thu ghi nhận — kể cả với thiết bị không đăng ký TACACS+.

- Bộ lọc **Profile** áp dụng ngay cho toàn bộ log còn trong hạn lưu giữ.
- Gỡ profile sẽ đưa các bản ghi về nhóm **Chưa phân loại** mà không xóa log đã lưu.
- Nhãn profile và dữ liệu Syslog đều nằm trong Docker volume bền vững — cần đưa cả hai vào kế hoạch sao lưu định kỳ.

## 5. Lưu giữ, lưu trữ theo ngày & kiểm tra nhanh

- **Thời hạn lưu giữ:** Tự động dọn các bản ghi quá **30 ngày** tính theo thời điểm nhận.
- **Lưu trữ theo ngày:** Định kỳ xuất các log còn hạn sang file văn bản theo từng IP nguồn và ngày (`UTC+07:00`).
- **Cách ly phạm vi:** Tài khoản Web bị giới hạn phạm vi thiết bị chỉ thấy Syslog và profile của đúng thiết bị được cấp phép.

### Kiểm tra nhanh trên máy chủ Ubuntu

Kiểm tra trạng thái dịch vụ và bắt gói `UDP/514` đến từ switch (thay `192.0.2.10` bằng IP switch):

```bash
sudo bash tnac status
sudo timeout 60 tcpdump -ni any -nn -c 3 'src host 192.0.2.10 and udp dst port 514'
```

Nếu gói tin đã tới VM nhưng chưa hiện trên Web Console, kiểm tra log của dịch vụ Syslog:

```bash
sudo docker logs --tail 50 tnac-syslog
```

## 6. Hoàn tác

- Nếu chỉ muốn ngừng gửi từ một switch, xóa riêng dòng `no logging host <ip-tnac>` trên switch đó.
- Nếu muốn quay lại bản trước, khôi phục file backup Compose đã lưu khi chạy `enable_device_syslog.sh` và khởi tạo lại dịch vụ Web/Syslog (giữ nguyên volume dữ liệu Syslog).

Tài liệu tham khảo: [Cisco System Message Logging](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst2960x/software/15-2_2_e/consolidated_guide/configuration_guide/b_1522e_consolidated_guide_2960x_cg/m_sm_log_cg.html) · [RFC 5424](https://www.rfc-editor.org/rfc/rfc5424.html)
