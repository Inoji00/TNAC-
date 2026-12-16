# Chính sách & Kiến trúc Bảo mật

[English](SECURITY.md) · **Tiếng Việt**

## Phiên bản được hỗ trợ

| Phiên bản | Cập nhật bảo mật |
| --- | --- |
| `v1.6.x` (mới nhất: `v1.6.5`) | Đang duy trì tích cực |
| `< v1.6.0` | Vui lòng nâng cấp lên bản `v1.6.x` mới nhất |

---

## Báo cáo lỗ hổng bảo mật

**Không mở GitHub Issue công khai cho các lỗ hổng bảo mật.**

Vui lòng gửi báo cáo riêng tư qua **[GitHub Private Vulnerability Reporting](https://github.com/Inoji00/TNAC-/security/advisories/new)**.

Nội dung báo cáo nên gồm:
- Phiên bản hoặc mã commit bị ảnh hưởng.
- Các bước tái lập và mức độ tác động dự kiến.
- Log/cấu hình mẫu đã che thông tin nhạy cảm (tuyệt đối không gửi kèm mật khẩu thật, khóa TACACS+, Webhook URL, private key hoặc IP nội bộ).

---

## Yêu cầu cứng hóa khi triển khai

TNAC+ được thiết kế cho mạng **Management VLAN / Out-of-Band (OOB)** được cô lập:

1. **Cô lập mạng:** Chỉ cho phép `TCP/49` (TACACS+) và `UDP/514` (Device Syslog) từ dải mạng thiết bị quản trị, và chỉ cho phép `HTTPS/8443` (Web Admin) từ máy trạm quản trị hoặc VPN nội bộ. Tuyệt đối không mở trực tiếp bất kỳ cổng nào của TNAC+ ra Internet công cộng.
2. **Đặc thù giao thức TACACS+ (RFC 8907):** TACACS+ cổ điển dùng cơ chế làm rối gói tin dựa trên MD5 thay vì TLS. Luôn giữ lưu lượng `TCP/49` trong mạng quản trị tin cậy, hầm IPsec hoặc OOB, và đặt khóa dùng chung có độ mạnh cao riêng biệt cho từng thiết bị hoặc nhóm thiết bị.
3. **Chứng chỉ TLS cho Web Admin:** Thay chứng chỉ tự ký mặc định bằng chứng chỉ do CA nội bộ cấp thông qua lệnh `sudo bash tnac rebind` (xem [Vận hành](docs/OPERATIONS.vi.md)).
4. **Tài khoản cứu hộ trên thiết bị mạng:** Luôn giữ sẵn tài khoản cứu hộ local qua cổng console/OOB đã kiểm thử trên mọi switch, router, firewall trước khi áp dụng xác thực/phân quyền TACACS+.
5. **Sao lưu & Bí mật:** Bảo vệ bản sao lưu PostgreSQL và volume cấu hình cảnh báo bằng phân quyền hạn chế và mã hóa lưu trữ.

---

## Tổng quan các lớp kiểm soát bảo mật (`v1.6.5`)

- **Xác thực & Phiên làm việc:** Băm mật khẩu bằng Argon2id, chính sách mật khẩu mạnh, tự động khóa tạm khi đăng nhập sai liên tiếp, kiểm tra token hằng thời gian, cookie phiên `HttpOnly` + `Secure` + `SameSite=Strict`, xác minh same-origin + CSRF token cho mọi yêu cầu thay đổi dữ liệu và giới hạn tốc độ truy cập.
- **Phân quyền & Cách ly phạm vi:** Tài khoản cơ sở dữ liệu phân quyền tối thiểu, kiểm tra RBAC phía máy chủ trên mọi API, **cách ly chặt theo Nhóm thiết bị / IP thiết bị** trên toàn bộ Thiết bị, Config Backups, Tổng quan, AAA Logs, Syslog và Báo cáo tuân thủ, đồng thời không xuất phần tử DOM ẩn của các màn hình không được cấp quyền.
- **Bảo vệ bí mật & Sao lưu cấu hình Switch:** Mã hóa AES-256-GCM cho khóa TACACS+ và thông tin đăng nhập SSH backup, che bí mật khi liệt kê, **ghim khóa SSH theo cơ chế TOFU** chặn thay đổi khóa/MITM, tắt mặc định các thuật toán SSH cũ yếu, giới hạn bộ nhớ luồng đọc cấu hình và tự động ẩn mật khẩu/khóa (`<REDACTED>`) trước khi lưu.
- **Phòng vệ Web & Xuất báo cáo:** Web Admin chạy TLS 1.3, đầy đủ HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), escape chống XSS cho báo cáo HTML và vô hiệu hóa formula injection cho toàn bộ file xuất CSV.
- **An toàn Webhook ra ngoài:** Chỉ chấp nhận URL HTTPS hợp lệ, tắt HTTP redirect, bắt buộc khai báo danh sách host tin cậy đối với Mattermost tự triển khai, ẩn thông tin nhạy cảm trong thông báo lỗi và tách biệt tiến trình gửi cảnh báo.

---

## Kiểm chứng bảo mật tự động (CI)

Mỗi commit và bản phát hành gắn tag đều đi qua workflow [Tests and image security](https://github.com/Inoji00/TNAC-/actions/workflows/ci.yml):

- **Phân tích tĩnh & Quét bí mật:** **Gitleaks**, **Semgrep** OWASP Top 10 SAST (Python & TypeScript) và **Ruff Security (`S`)**.
- **Quét thư viện & Container Image:** **pip-audit** cho gói Python và **Trivy** trên cả hai image ứng dụng & PostgreSQL với cổng kiểm duyệt nghiêm ngặt **`0 Critical / 0 High`**.
- **Kiểm thử chức năng & hồi quy bảo mật:** Bộ test tự động Python, PostgreSQL thực, Docker Compose, TypeScript strict và UI Console.

Xem [Tái lập kiểm thử & Quét bảo mật](docs/TESTING.vi.md) để tự chạy lại toàn bộ quy trình kiểm tra trên bất kỳ commit hoặc bản phát hành nào.
