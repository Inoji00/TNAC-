# Hướng dẫn kết nối Switch Cisco IOS với TNAC+

[English](CISCO-AAA.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

Tài liệu này áp dụng cho switch Cisco IOS / IOS-XE. Luôn đối chiếu cú pháp theo đúng model/firmware thực tế, kiểm thử trên switch lab hoặc trong khung giờ bảo trì và giữ sẵn tài khoản cứu hộ local qua cổng console/OOB.

> [!TIP]
> TNAC+ tích hợp sẵn **Bộ sinh lệnh CLI động** cho **Cisco IOS / IOS-XE**, **Aruba OS-CX** và **FortiGate** ngay trên giao diện Web tại **Tích hợp → Tài liệu (Documentation)**.

## 1. Cấu hình trên Web Console TNAC+

1. **Danh tính & Truy cập → Người dùng → Tạo tài khoản thiết bị:** Tạo user (vd `netops-lab`) và gán vào một nhóm danh tính (vd `lab-operators`).
2. **Thiết bị mạng → Thiết bị:** Thêm và bật switch (vd `SW-EXAMPLE-01`), nhập đúng IPv4 nguồn mà TNAC+ nhìn thấy (vd `198.51.100.10`) cùng khóa TACACS+ mạnh (hoặc gán vào **Nhóm thiết bị** đã có khóa dùng chung).
3. **Danh tính & Truy cập → Quyền thiết bị:** Ánh xạ nhóm `lab-operators` với mức EXEC Privilege `1` (Chỉ xem) hoặc `15` (Toàn quyền) cho thiết bị hoặc nhóm thiết bị đó.

## 2. Chuẩn bị & kiểm tra an toàn trên Switch

- Thay toàn bộ địa chỉ mẫu RFC 5737: `192.0.2.20` = máy chủ TNAC+, `198.51.100.10` = IP quản trị switch, `<SHARED_KEY>` = khóa TACACS+ khớp với TNAC+.
- Mở luồng `TCP/49` từ IP quản trị switch tới TNAC+ trên firewall/ACL.
- Sao lưu cấu hình hiện tại và giữ nguyên phiên SSH/console đang mở cho tới khi kiểm thử đăng nhập mới thành công.

| Lệnh kiểm tra chỉ đọc | Mục đích |
| --- | --- |
| `show version` | Xác định model thiết bị và phiên bản IOS. |
| `show running-config \| include ^aaa` | Rà soát danh sách AAA hiện có trước khi sửa. |
| `show running-config \| section ^line con` | Kiểm tra cơ chế đăng nhập cứu hộ cổng console. |
| `show running-config \| section ^line vty` | Kiểm tra cấu hình SSH, ACL và AAA trên line VTY. |

## 3. Cấu hình TACACS+ trên Cisco IOS

### Cú pháp chuẩn mới khuyến nghị (IOS 15.x / IOS-XE)

```ios
configure terminal
aaa new-model

tacacs server TNAC-PRIMARY
 address ipv4 192.0.2.20
 key <SHARED_KEY>
 timeout 5
exit

aaa group server tacacs+ TNAC-GROUP
 server name TNAC-PRIMARY
 ! Tuy chon tren switch L3 co nhieu VLAN/SVI:
 ! ip tacacs source-interface Vlan10
exit

aaa authentication login default group TNAC-GROUP local
aaa authorization exec default group TNAC-GROUP local
aaa accounting exec default start-stop group TNAC-GROUP
aaa accounting commands 1 default start-stop group TNAC-GROUP
aaa accounting commands 15 default start-stop group TNAC-GROUP
aaa accounting system default start-stop group TNAC-GROUP
aaa session-id common
end
```

*(Lưu ý: Bật accounting lệnh ở mức `1` và `15` giúp TNAC+ ghi nhận thao tác cấu hình và tự động kích hoạt **Sao lưu cấu hình Switch (Config Auto-Backup)** khi người dùng chạy `write memory` hoặc `copy running-config startup-config`. Với switch IOS đời cũ chưa hỗ trợ cú pháp `tacacs server` theo tên, dùng `tacacs-server host 192.0.2.20 key <SHARED_KEY>` và `server 192.0.2.20` bên trong nhóm.)*

## 4. Nghiệm thu và lưu cấu hình

Mở **cửa sổ SSH thứ 2** (giữ nguyên cửa sổ cũ để dự phòng):

```bash
ssh netops-lab@198.51.100.10
```

Trên switch:
1. Chạy `show privilege` → đối chiếu khớp mức quyền đã cấp trong **Quyền thiết bị**.
2. Chạy `show clock` → kiểm tra bản ghi lệnh xuất hiện trong **Nhật ký & Giám sát → Lịch sử lệnh (Command History)** và **AAA Logs**.
3. Chạy `exit` → xác nhận có bản ghi kết thúc phiên (`exec / stop`).
4. Sau khi kiểm thử thành công cả TACACS+ lẫn fallback local, lưu bằng `copy running-config startup-config`.

## Xử lý lỗi nhanh

| Triệu chứng | Hướng kiểm tra |
| --- | --- |
| Không thấy log AAA trên TNAC+ | Kiểm tra kết nối `TCP/49`, binding trên VTY và kiểm tra IP nguồn switch gửi tới có khớp **Source IPv4** đã khai báo không (nên cố định `ip tacacs source-interface` trên switch L3). |
| Có log đến nhưng xác thực lỗi | Kiểm tra lại khóa dùng chung giữa 2 bên, tên đăng nhập/mật khẩu và trạng thái hoạt động/khóa của tài khoản. |
| Đăng nhập thành công nhưng bị từ chối EXEC | Xác nhận thiết bị đang bật và nhóm danh tính của user đã được ánh xạ mức quyền EXEC. |
| Thiếu log câu lệnh | Kiểm tra đã khai báo `aaa accounting commands` cho đúng mức privilege đang chạy (`1`, `15`...) chưa. |

Tài liệu tham khảo: [Cisco IOS AAA Command Reference](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/security/a1/sec-a1-cr-book/sec-cr-a1.html)
