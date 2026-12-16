# Sử dụng có trách nhiệm và Miễn trừ trách nhiệm

[English](DISCLAIMER.md) · **Tiếng Việt** · [Về trang chủ](../README.vi.md)

TNAC+ được phát triển cho mục đích quản trị mạng hợp pháp, xác thực/phân quyền AAA, sao lưu cấu hình thiết bị và thu thập nhật ký. Chỉ sử dụng trên các thiết bị, hệ thống và mạng mà bạn sở hữu hoặc được ủy quyền quản trị rõ ràng. Người vận hành tự chịu trách nhiệm về việc xin cấp phép và mọi hoạt động triển khai, cấu hình, chỉnh sửa hoặc phân phối lại.

## Trách nhiệm của người vận hành

- Tuân thủ pháp luật hiện hành, quy định bảo mật nội bộ và điều khoản của dịch vụ bên thứ ba trước khi thu thập hoạt động người dùng hoặc gửi thông báo ra ngoài.
- Bảo vệ thông tin đăng nhập, nhật ký kiểm toán, bản sao lưu cấu hình switch và Device Syslog bằng phân quyền chặt chẽ, thời hạn lưu giữ phù hợp và bản sao lưu mã hóa.
- Luôn kiểm thử bản cập nhật và chính sách AAA trên thiết bị/firmware thực tế của bạn, duy trì tài khoản cứu hộ local/console độc lập và thử nghiệm khôi phục trước khi triển khai chính thức.

## Bảo hành và giới hạn trách nhiệm

TNAC+ được cung cấp theo hiện trạng ("as is") dưới [Giấy phép MIT](../LICENSE), bao gồm điều khoản miễn trừ bảo hành và giới hạn trách nhiệm áp dụng. Tác giả, chủ sở hữu bản quyền và người đóng góp không chịu trách nhiệm đối với việc sử dụng sai mục đích, hành vi trái phép, lựa chọn triển khai, gián đoạn dịch vụ, mất dữ liệu hoặc lộ lọt thông tin phát sinh trong quá trình sử dụng.

Phần cứng, firmware và nền tảng bên thứ ba tuân theo điều khoản và giấy phép riêng. Việc nhắc tới tên hãng thiết bị không hàm ý tài trợ hay liên kết chính thức.

Xem [Chính sách Bảo mật](../SECURITY.vi.md) để nắm các yêu cầu cứng hóa và cách báo cáo lỗ hổng riêng tư. Luôn che mật khẩu, khóa dùng chung, token, chứng chỉ và địa chỉ mạng nội bộ trước khi đăng báo lỗi hoặc chia sẻ log.
