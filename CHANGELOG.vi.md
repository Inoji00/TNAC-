# Lịch sử thay đổi

[English](CHANGELOG.md) · **Tiếng Việt**

## v1.6.5 — 16/12/2026

- **Báo cáo tuân thủ định kỳ & theo yêu cầu (Compliance Report — CSV / HTML / Webhook):** Bổ sung `compliance_report.py`, API `GET /api/compliance-report?window=7d|30d&format=json|csv|html` và `POST /api/compliance-report/send` tổng hợp theo tuần/tháng tỷ lệ đăng nhập thành công/thất bại, top đăng nhập sai, lệnh thay đổi cấu hình switch (đã che bí mật), thống kê Config Backup (`ok` + `unchanged`) và tài khoản bị khóa/vô hiệu hóa (cách ly chặt theo Device Scope & RBAC); hỗ trợ xuất CSV chống formula injection, xuất HTML độc lập chống XSS, gửi thủ công và đặt lịch gửi tự động hàng tuần/tháng qua Webhook Slack/Mattermost (chống gửi trùng khi lưu lại cấu hình Alerts).
- **Cứng hóa bảo mật & phạm vi thiết bị (Mức 0):** Chặn gán chéo `access_group_id` ngoài phạm vi trên `POST /api/devices`; lọc riêng `source='tacacs'` cho `kind=issues` trên `/api/logs` & `/api/reports` khi tài khoản không có quyền `logs.audit.view`; lọc `switch_access` theo `allowed_addresses` trên `GET /api/identities/list` (bỏ nhánh fail-open); giới hạn tối đa `4096` thư mục nguồn trong `syslog_archive.py`; đồng bộ validation `repeat_minutes` (`5–1440` phút) khớp backend.
- **Bật TypeScript Strict 100% cho toàn bộ Frontend Addons:** Gỡ sạch `// @ts-nocheck` khỏi 5 file addon (`alerts.ts`, `config-backups.ts`, `overview-dashboard.ts`, `web-admins.ts`, `theme-runtime.ts`), thêm giao diện song ngữ EN/VI `compliance-report.ts` có chống race condition khi chuyển nhanh `7d`/`30d`, đạt `0` lỗi `tsc --noEmit` và giữ chuẩn khớp byte-for-byte của bundle.

## v1.6.4 — 16/12/2026

- **Siết chặt Web RBAC & Device Scope:** Bắt buộc quyền `system.manage` trên toàn bộ API chính sách lệnh/mô phỏng (`_get_policy`, `_handle_simulation_reports`, `_handle_policies`) và `/api/identities/console-access`; chặn scoped operator tự thêm IP switch ngoài phạm vi qua `/api/device-access-groups` hoặc sửa cài đặt backup toàn cục `/api/config-backups/settings`; tách rạch ròi quyền xem log theo tham số `kind` (`logs.aaa.view` ↔ `logs.audit.view`); đẩy bộ lọc `allowed_addresses` thẳng xuống SQL `WHERE` trên `GET /api/devices` và `GET /api/audit`; kiểm soát `/api/inventory`, `POST /api/devices` (`network.manage`) và lọc `/api/device-syslog/profiles` theo scope.
- **Cứng hóa SSH Config Backup, TACACS+ Rate-Limiter & UDP Syslog:** Áp dụng giới hạn `2 MiB` theo luồng trên FortiGate và `64 KiB` khi đọc banner/prompt PTY; chặn ký tự điều khiển (`\r`/`\n`) trong mật khẩu SSH/enable và chỉ gửi `enable_password` khi nhận đúng prompt; mở rộng che bí mật cấu hình switch (FortiGate `set key ENC`, Cisco `key 6`, `pre-shared-key address`, SNMPv3 `auth` + `priv aes`, NTP, OSPF, BGP); thêm khóa theo từng switch, rate-limit và chạy nền `202 Accepted` cho `Backup All`; sửa lỗi short-circuit của rate-limiter TCP/49 trong `server.py`; thêm giới hạn tốc độ nhận gói, trần `500.000` dòng và tự dọn thư mục rỗng cho UDP Syslog; giữ nguyên `access_mappings` khi client gửi `null` lúc sửa thiết bị.
- **Hợp nhất 100% mã nguồn Frontend & sửa lỗi UI:** Hợp nhất `console.js` về `frontend/src/main.tsx` (tách `frontend/src/slack-alerts.tsx`, đồng bộ 212 chuỗi tiếng Việt, khôi phục deep-link `#/devices?status=enabled`, nút `TnacConnectionGuide`, ô lọc `Session ID` ở Command History và bổ sung CSS layout cho trang Profile & Audit Trail), sửa lỗi `loadAll()` ở nút **Trust new key** và ẩn nút Backup Settings với scoped operator, bắt buộc kiểm tra khớp byte-for-byte cả `console.js` lẫn `web-admins.js` trong `frontend/test-addons.mjs`, và mở rộng CI Ruff cho toàn bộ `src`, `scripts` và `tests`.

## v1.6.3 — 15/12/2026

- **Chống tràn bộ nhớ (OOM) khi đọc SSH Config Backup:** Đặt giới hạn cứng `2 MiB` (`MAX_SSH_CONFIG_BYTES`) trong vòng lặp đọc cấu hình SSH ở `config_backup.py` và ánh xạ thông báo lỗi chuẩn hóa không rò rỉ chi tiết nội bộ.
- **Tích hợp tự động Gitleaks & Semgrep OWASP SAST vào GitHub Actions CI:** Chạy **Gitleaks `8.30.1`** (xác minh checksum SHA-256, cấu hình `.gitleaks.toml`) và **Semgrep** (`p/python`, `p/javascript`, `p/typescript`, `p/owasp-top-ten`) trên mỗi commit & release, đồng thời xuất báo cáo JSON công khai trên Actions.
- **Minh bạch hóa phạm vi kiểm chứng bảo mật trong README:** Tách rõ phạm vi báo cáo pentest ARTEX (`v1.4.2`) với chuỗi quét CI tự động mới và nhấn mạnh khuyến nghị triển khai trong Management VLAN / OOB nội bộ.

## v1.6.2 — 14/12/2026

- **Cứng hóa bảo mật chuẩn OWASP & Xóa sạch DOM ẩn:** Bỏ hoàn toàn các khối `<div hidden>` / `<fieldset hidden>` của trang không được chọn hoặc không có quyền khỏi DOM trong `console.js` và `frontend/src/workspace.tsx`; ẩn `ssh_username` tài khoản SSH Privilege 15 khỏi người dùng chỉ xem (`network.view`); chuẩn hóa thông báo lỗi API & SSH chống rò rỉ exception thô (CWE-209); bổ sung đầy đủ `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` và `Permissions-Policy` trên cả `admin_api.py` và `admin_console.py`.
- **Tinh chỉnh bố cục Sidebar & Tách riêng Device Syslog:** Sắp xếp lại điều hướng theo đúng luồng vận hành (`Overview`, `Network Devices`, `Identity & Access`, `Logs & Monitoring`, tách `Device Syslog` đứng riêng cấp 1, `System Settings` và `Integrations`), bỏ mục thừa `System Health`.
- **Bổ sung Integrations → Documentation:** Tài liệu hướng dẫn vận hành song ngữ EN/VI gồm 5 tab (Bắt đầu nhanh 5 bước, bộ sinh lệnh CLI động cho Cisco IOS / Aruba OS-CX / FortiGate dùng IP ví dụ chuẩn RFC 5737, Config Backup & SSH TOFU, Slack/Mattermost & Syslog, Phân quyền & Xử lý lỗi nhanh) kèm tìm kiếm tức thì.
- **Hoàn thiện Song ngữ EN/VI & Chữ `i` hướng dẫn ngắn gọn:** Bổ sung hơn 155 khóa dịch tiếng Việt còn thiếu trên Sidebar, Dashboard, Alerts, Config Backups và gắn nút chữ `i` hướng dẫn 1 câu tại các mục cấu hình trọng yếu.
- **Dọn kiến trúc Frontend sang TypeScript mô-đun:** Tách `web-admins.js` sang `frontend/src/addons/` (`types.ts`, `info-tip.ts`, `documentation.ts`, `sidebar-enhancer.ts`, `config-backups.ts`, `alerts.ts`, `overview-dashboard.ts`, `web-admins.ts`, `theme-runtime.ts`), đóng gói bằng `npm run build:addons` và kiểm thử tự động trong `frontend/test-addons.mjs`.

## v1.6.1 — 14/12/2026

- Tăng cường bảo mật **SSH cho Switch Config Backup** (`042_config_backup_hostkeys.sql`): bật xác minh SSH host key theo cơ chế TOFU (`device_ssh_host_keys`) ngay trong bước key exchange trước khi gửi mật khẩu, chặn kết nối với `HostKeyMismatchError` nếu khóa thay đổi, bổ sung API `/api/config-backups/hostkey` và nút **Trust new key** trên giao diện.
- Tắt mặc định các thuật toán SSH cũ (`diffie-hellman-group1-sha1`, `aes-cbc`), chỉ cho phép bật thủ công qua tùy chọn **Allow legacy SSH algorithms** trong Backup Settings khi cần kết nối switch đời cũ.
- Cập nhật `scripts/update_config_backups.py` hỗ trợ nâng cấp nguyên tử từ cả `v1.5.x` và `v1.6.0` lên `v1.6.1` (gộp migration `041` + `042`).
- Bổ sung integration test PostgreSQL & test RBAC API cho Config Backup, thêm `.gitattributes` chuẩn hóa line ending LF và làm rõ phạm vi pentest ARTEX trong `README*.md`.

## v1.6.0 — 11/12/2026

- Bổ sung **Tự động Sao lưu & So sánh Cấu hình Switch (Config Auto-Backup & Diff)** (`041_config_backups.sql` + `scripts/update_config_backups.py`): tự động SSH kéo `running-config` theo lịch hằng ngày hoặc tự động chụp ngay khi TACACS+ Command Accounting ghi nhận thao tác đổi cấu hình (`configure terminal`, `write memory`, `copy running-config startup-config`, `commit`) kèm tên tài khoản vừa thao tác, mã hóa thông tin đăng nhập SSH bằng AES-256-GCM, tự động ẩn khóa/mật khẩu nhạy cảm (`<REDACTED>`), chống trùng bản lưu bằng SHA-256 và tự động dọn phiên bản cũ theo giới hạn lưu trữ.
- Bổ sung trang **Network Devices → Config Backups** trên Web Console: chip KPI lọc nhanh, nút Backup từng thiết bị / toàn bộ, hộp thoại Backup Settings (`Cisco IOS / IOS-XE`, `Aruba OS-CX`, `FortiGate`, `Generic`) và trình xem **Config History & Diff** hiển thị dòng thêm/xóa (`+`/`-`), xem Full Config, Copy và tải file `.cfg`.
- Tối ưu phiên PTY SSH đơn kênh cho Cisco Catalyst IOS (`terminal length 0` + xử lý `--More--` trực tiếp trên channel 0), đã kiểm chứng kéo trọn vẹn `running-config` trên switch Cisco Catalyst 2960X thực tế.
- Mở rộng **Device Scope RBAC** cho **Overview Dashboard** (`/api/dashboard`): quản trị viên bị giới hạn phạm vi thiết bị chỉ thấy các chỉ số KPI, biểu đồ `AAA Activity (24h / 7d / 30d)`, `Top Failed Auth` và `Inventory` của đúng thiết bị được cấp quyền; đồng thời tự động ẩn bảng `Administrative changes` toàn cục nếu không có quyền `logs.audit.view`.

## v1.5.0 — 10/12/2026

- Bổ sung **Phân quyền Web Console chi tiết & Phạm vi thiết bị** (`040_web_admin_rbac.sql` + `scripts/update_web_admin_rbac.py`): mô hình 1 tài khoản dùng chung cho cả SSH thiết bị (TACACS+) và tùy chọn đăng nhập Web Console (`Admin`, `Read-Only`, `Custom`), phân quyền từng tính năng và giới hạn tầm nhìn theo Nhóm thiết bị / IP thiết bị trên Devices, Device Groups, AAA Logs, Accounting và Device Syslog.
- Thiết kế lại toàn bộ Web console theo ngôn ngữ **Custom Neumorphism Soft UI (Light & Dark Mode)**: Overview Dashboard không đường kẻ gọn trong zoom 100% với `AAA activity` & `Top failed auth` đồng bộ theo mốc `24h / 7d / 30d`, sidebar liền mạch đóng/mở mượt, chuẩn hóa toàn bộ trang danh sách (Compact mặc định, chip KPI lọc nhanh tương phản cao), trang Alerts gọn 1 màn hình, trang Login nơ-ron động và Connection guide hiển thị lệnh 1 dòng liền mạch.
- Mở rộng bảng **Administrative changes** trên Dashboard với dữ liệu thật từ PostgreSQL (`Actor`, `Target`, `Client IP`, `Result`, `Time`) và khóa allowlist chặt cho `/api/dashboard?window=24h|7d|30d`.
- Tăng cường độ ổn định & bảo mật frontend: gỡ bỏ mã thừa và toàn bộ `innerHTML` động, tách `<canvas>` nền Login ra ngoài `#root` của React và debounce `MutationObserver` giúp chuyển trang sau đăng nhập tức thì.

## v1.4.3 — 09/12/2026

- Thêm `scripts/update_device_groups.py` để nâng cấp nguyên tử từ `v1.3.x` lên `v1.4.x` (migration `039` + `provision_admin_role` / `provision_aaa_role` có advisory lock) và đưa vào gói cài đặt ZIP phát hành.
- Gộp cập nhật danh sách thiết bị (`device_addresses`) vào cùng 1 transaction nguyên tử trong `DeviceAccessGroups.save()` (1 request duy nhất từ UI).
- Thêm badge cảnh báo `Chưa có khóa` (`No key`) trên bảng `Thiết bị` cho các thiết bị chưa có khóa riêng và chưa thuộc Device Group nào.
- Bổ sung test tích hợp PostgreSQL thật `test_device_access_groups_inheritance_override_and_integrity` (547/547 test PASS) và khuyến nghị bảo mật triển khai TCP/49 nổi bật trong `README*.md` và `SECURITY*.md`.

## v1.4.2 — 08/12/2026

- Giới hạn `pip-audit` trong `.github/workflows/ci.yml` chỉ quét đúng tập gói runtime của TNAC+ (`argon2-cffi`, `cryptography`, `psycopg` và các thư viện phụ thuộc trực tiếp), tránh báo lỗi giả do gói tooling của runner hoặc của chính `pip-audit`.

## v1.4.1 — 08/12/2026

- Bổ sung cờ `--skip-editable` cho `pip-audit` trong `.github/workflows/ci.yml` để bỏ qua gói local cài ở chế độ editable (`local-tacacs-appliance`) trong khi vẫn kiểm tra nghiêm ngặt mọi thư viện bên thứ ba từ PyPI.

## v1.4.0 — 08/12/2026

- Bổ sung **Device Access Groups** (`039_device_access_groups.sql`) cho phép thiết bị mạng thừa hưởng khóa chia sẻ TACACS+ (mã hóa AES-256-GCM) và ánh xạ quyền EXEC chung theo nhóm, vẫn giữ quyền ghi đè riêng từng thiết bị và ACL IPv4 default-deny.
- Tách riêng **Tài nguyên mạng → Nhóm thiết bị** (`Name`, `Description`, `TACACS+ Key` dùng chung, luồng `+ Add Devices` / `+ New`) khỏi mục cấp 1 **Quyền truy cập thiết bị → Ánh xạ quyền thiết bị** (2 tab: Ánh xạ theo Nhóm & Ghi đè theo Thiết bị).
- Tăng cường bảo mật `/api/device-access-groups`: bắt buộc rate-limit khi `reveal` khóa nhóm, chặn tài khoản `deviceOperator` giới hạn scope, kiểm tra tham chiếu `device_access_groups` trong `identity_groups.py`, hiển thị đúng quyền thừa hưởng trong `admin_identities.py`, và ghi `target_name` cho `device.access_group.*` trong `admin_logs.py`.
- Nâng cấp đồng bộ UX toàn hệ thống: modal xác nhận nổi giữa màn hình (bỏ hoàn toàn `window.confirm`/`window.prompt`), modal xem khóa ẩn mật khẩu, làm mới trang **Quản trị viên**, toast thông báo góc trên phải tự ẩn sau 2.5 giây, và chuẩn hóa toàn bộ cảnh báo webhook Slack/Mattermost theo tín hiệu SOC tối giản (`🟢`, `🔴`, `🟡`, `•`).
- Thêm `HEALTHCHECK` cho `Dockerfile` và `Dockerfile.postgres`, bổ sung `.trivyignore` / `.semgrepignore` / `# gitleaks:allow`, và công bố riêng **[Báo cáo Pentest Artex & Đảm bảo Bảo mật](ARTEX-PENTEST.vi.md)** (0 lỗ hổng khai thác, 0 bí mật lộ, 0 Critical/High CVE, 546/546 test PostgreSQL PASS).

## v1.3.1 — 07/12/2026

- Giới hạn khóa hàng trong `WebAdmins.change()` về `FOR UPDATE OF u` để role hạn chế `tacacs_admin` chỉ khóa bảng `users` mà không cần quyền `UPDATE` trên `web_administrators`.
- Bổ sung bản dịch tiếng Việt cho lỗi `protected administrator` trong `frontend/src/locales-vi.ts`.
- Nâng cấp gói Alpine trong cả `Dockerfile` và `Dockerfile.postgres` để yêu cầu tối thiểu `busybox>=1.37.0-r31`, `libcrypto3>=3.5.10-r0` và `libssl3>=3.5.10-r0` (khắc phục `CVE-2026-140044`, `CVE-2026-107494` và `CVE-2026-124709`).

## v1.3.0 — 07/12/2026

- Bổ sung quản lý nhiều tài khoản Web Administrators riêng biệt (`038_web_administrators.sql`) cho chế độ đăng nhập bằng mật khẩu qua `/api/web-admins` và trang `Quản trị viên`, tách biệt khỏi nhóm danh tính thiết bị.
- Thêm lệnh `tnac enable-admin` để bật lại hoặc mở khóa quản trị viên cài đặt gốc từ terminal root riêng; tự động xoay `generation` của quyền console khi tài khoản bị tắt hoặc khóa để phiên cũ không thể dùng lại.
- Thêm `scripts/update_web_admins.py` để nâng cấp nguyên tử từ 37 lên 38 migration, kiểm tra bất biến quyền DB trên bảng `web_administrators` và lưu tên tài khoản đích trong Activity Log.
- Cải tiến giao diện Device Syslog với hủy truy vấn cũ, nút xóa bộ lọc, đếm sự kiện và nhãn màu mức độ; đồng bộ liên kết repository sang `Inoji00/TNAC-`.

## v1.2.2 — 01/12/2026

- Image PostgreSQL yêu cầu libxml2 của Alpine từ 2.13.9-r2 trở lên khi build.
- Image thử nghiệm dùng r2 đã đạt Compose smoke test và khôi phục bản sao lưu dữ liệu thật với 37 migration khớp. Trivy ghi nhận 0 High và 0 Critical trên image này. Sau triển khai đã xác nhận xác thực, cấp quyền và ghi accounting từ thiết bị.

## v1.2.1 — 26/11/2026

- Tách điều phối Admin API thành các handler riêng cho đăng nhập, thiết bị, tài khoản, policy, log, Syslog và cảnh báo.
- Dùng chung kiểm tra trùng khóa JSON cho sáu nhánh xử lý. Giữ giới hạn body, session, CSRF và phân quyền hiện hành.
- Kiểm thử local: 33 bài Admin API đạt, gồm từ chối khóa JSON trùng và body thiếu. Ruff và test frontend cũng đạt.

## v1.1.9 — 26/11/2026

- Đưa source React gốc và lockfile vào repository. GitHub Actions kiểm tra kiểu dữ liệu, chạy test và build riêng. Bộ cài tiếp tục dùng console hiện hành.
- Mở rộng Ruff lint và kiểm tra định dạng sang toàn bộ tệp Python trong src/ và scripts/.
- Nghiệm thu với stack tạm: build và test React, Compose TLS và cô lập mount, sao lưu và khôi phục PostgreSQL, đối chiếu migration và 534 bài regression đều đạt. Không có bài bị bỏ qua.

## v1.1.8 — 26/11/2026

- Tính hạn mức đăng nhập Web theo IP nguồn do HTTPS relay đã xác thực cung cấp. Kết nối trực tiếp dùng IP của socket.
- Bỏ qua truy vấn PostgreSQL khi nguồn TCP/49 đã có bucket và hết token. Nguồn mới vẫn cần qua ACL trước khi được cấp bucket.
- Đổi tên gói source trong CI thành TNAC-source-<tag>.zip để phân biệt với gói cài đặt và checksum tương ứng.

## v1.1.7 — 26/11/2026

- Chuyển tra cứu thiết bị PostgreSQL vào worker có giới hạn. Nguồn bị ACL từ chối không chiếm bucket.
- Yêu cầu tài khoản TACACS+ có nhóm thiết bị. Tài khoản chỉ dùng Web không bị tăng bộ đếm khóa từ thiết bị. Tài khoản dùng cả hai luồng vẫn chia sẻ bộ đếm.
- Chờ slot xử lý mật khẩu tối đa 1,5 giây. Quá tải trả TACACS+ ERROR hoặc HTTP 503 và không cập nhật bộ đếm xác thực.
- Dùng chung helper đọc body Admin API, đặt tên trường challenge và thêm Ruff cho các module đã chuẩn hóa.
- Chặn cơ sở dữ liệu profile trình duyệt khi kiểm tra phát hành. Gói ZIP được tạo từ tệp Git theo dõi.
- Bằng chứng cho bản vá runtime trên VM lab: 531 bài Python và PostgreSQL đã đạt, gồm TCP/49 với quyền DB giới hạn. Fallback trên switch tùy thuộc cấu hình.

## v1.1.6 — 26/11/2026

- Tái sử dụng lớp thư viện Docker khi build lại sau khi sửa mã nguồn hoặc giao diện.
- Chỉ chạy thu hồi trang SQLite khi cơ sở dữ liệu Device Syslog có trang trống.
- Giữ giao diện đã phát hành, cấu trúc dịch vụ và toàn bộ migration.

## v1.1.5 — 20/11/2026

- Thêm Mattermost làm lựa chọn nhận cảnh báo bên cạnh Slack. Máy Linux chỉ gửi webhook Mattermost đến tên DNS do quản trị viên phê duyệt.

- Rút gọn bảng Device Syslog còn bốn cột. Bấm mở nội dung log ngay trong bảng để đọc đầy đủ.
- Kiểm tra đích Mattermost, chặn chuyển hướng và vô hiệu hóa thông báo nhắc tên từ nội dung log.

## v1.1.4 — 20/11/2026

- Thêm biểu tượng đầu dòng theo loại cảnh báo. Giới hạn hàng đợi Slack ở 5 sự kiện TACACS+ cho mỗi IP thiết bị và loại sự kiện trong cửa sổ trượt 60 giây. Nhật ký audit vẫn lưu đầy đủ.
- Rút gọn tag mặc định của image cập nhật Syslog thành `tnac:syslog`.
- Cập nhật dữ liệu mẫu kiểm thử PostgreSQL theo chính sách mật khẩu mới.

- Rút gọn cảnh báo Slack bằng tiếng Anh. Gửi riêng tin đăng nhập, đăng xuất, khóa tài khoản và cảnh báo vận hành. Gộp các hoạt động TACACS+ còn lại theo user và thiết bị trong cùng lượt đọc.

- Khôi phục mật khẩu admin khởi tạo bằng `tnac reset-admin` trong terminal root riêng. Thu hồi phiên Web hiện có và giữ MFA.

- Mật khẩu mới phải có tối thiểu 12 ký tự, gồm chữ hoa, chữ thường, chữ số và ký hiệu ASCII. Mật khẩu hiện tại vẫn dùng được đến khi đổi.
- Áp dụng khi tạo hoặc đặt lại mật khẩu device user, đổi mật khẩu Web và khởi tạo admin. Giao diện hiển thị yêu cầu bằng cả hai ngôn ngữ.
- Căn đều bộ lọc Syslog theo chiều rộng màn hình, giữ mỗi bản ghi trên một dòng.
- Ghi lại ranh giới các thành phần, phạm vi triển khai và phần source frontend cần đồng bộ với bundle. Xem [biên bản rà soát kiến trúc](ARCHITECTURE-REVIEW.md).

## v1.1.3 — 20/11/2026

- Cài mới tự bật Device Syslog sau khi kiểm tra UDP/514.
- Admin quản lý profile Switch, Router hoặc Firewall theo IPv4 nguồn và lọc cả log đang lưu.
- Hiển thị mỗi bản ghi Syslog trên một dòng, cuộn ngang để đọc nội dung dài.
- Bổ sung hướng dẫn CLI Anh–Việt để kiểm tra và lọc file theo ngày.

- Xuất Device Syslog còn hạn thành file theo IPv4 nguồn và ngày nhận UTC+07. Dùng tên container ngắn, giữ đủ cột trạng thái Compose. Cài mới dùng volume `tnac-syslog`; nâng cấp giữ log hiện có.

## v1.1.2 — 19/11/2026

- Thêm Device Syslog để nhận log vận hành UDP/514, kể cả thiết bị chưa đăng ký TACACS+. Admin lọc theo IP nguồn, thời gian nhận, severity và nội dung.
- Giữ log 30 ngày trong volume riêng. Dọn bản ghi hết hạn theo lô và giới hạn mỗi trang ở 100 dòng.
- Thêm hướng dẫn kết nối Cisco Anh–Việt trong Devices, đọc offline và sao chép CLI mẫu.
- ZIP cài đặt chỉ chứa thành phần vận hành và tài liệu. Source clone giữ test và workflow để tái hiện CI.

## v1.1.1 — 19/11/2026

- Chuyển runtime TNAC sang Python 3.12 trên Alpine 3.23.
- Loại binary Go `gosu` cũ khỏi các layer PostgreSQL phát hành và giữ `su-exec` cùng UID 70.
- Thêm hồi quy PostgreSQL thật, Compose smoke, dump/restore, Trivy và kiểm tra dữ liệu nhạy cảm trong CI.
- Giữ nguyên 37 migration. Clone mặc định lấy nhánh `main`; ZIP cố định theo tag.

## v1.1.0 — 18/11/2026

- Thêm cấu hình Slack Incoming Webhook, gửi tin thử qua hàng đợi, trạng thái gửi và các nhóm sự kiện trên Web Admin.
- Chuyển tiếp xác thực thiết bị thành công, xác thực thất bại và kết quả AAA khác, lệnh được ghi nhận và thao tác Web có audit.
- Thêm worker hoạt động trên host mỗi 3 giây. Khóa/mở khóa tài khoản dùng worker nhanh và được ưu tiên trước tin hoạt động thường. Mục tiêu gửi khoảng 3–5 giây, phụ thuộc mạng, hàng đợi và giới hạn Slack.
- Giữ kiểm tra Docker, kết nối, ngưỡng tài nguyên và tổng số lần xác thực thất bại theo snapshot khoảng một phút.
- Lưu hàng đợi có giới hạn và con trỏ audit bền vững. Thử lại khi lỗi, áp dụng thời gian chờ cho toàn webhook và giữ vị trí đọc khi hàng đợi đầy.
- Liên kết audit accounting mới bằng đúng ID bản ghi trong cùng giao dịch. Lệnh được áp dụng redaction trước khi gửi.
- Khóa tài khoản thiết bị ngay lần sai mật khẩu liên tiếp thứ 4. Bộ đếm lưu xuyên các phiên SSH. Xác thực Web giữ ngưỡng hiện có và dùng chung trạng thái khóa tài khoản.
- Khai báo external cho volume cấu hình và secret do bộ cài tạo. Thêm helper sao lưu và kiểm tra Compose khi nâng cấp.
- Cho phép bấm ô Inventory, giữ danh sách Users đầy đủ cùng cột Status và căn đồng nhất thời gian cập nhật Dashboard.
- Tách luồng hoạt động nhanh khỏi dữ liệu sức khỏe để tránh báo phục hồi/mở khóa sai khi chưa thu thập dữ liệu tương ứng.
- Minify UI đóng gói, giữ tên identifier. Gói cài loại trừ ZIP vá tạm, trạng thái triển khai local, thông tin đăng nhập và dữ liệu địa điểm thử nghiệm.

### Phạm vi kiểm chứng

Kiểm thử local bao phủ phân quyền repository/API, CSRF, redaction, phục hồi hàng đợi, con trỏ khi đầy hàng đợi, cooldown, lịch worker nhanh và render UI Anh/Việt. Tổng hợp kết quả phát hành nằm trong SECURITY.vi.md.

Bằng chứng do người vận hành cung cấp xác nhận tin thử Slack, xác thực PASS/FAIL, EXEC authorization allow, accounting start và cảnh báo khóa. Người vận hành đã chấp nhận các bản cập nhật hoạt động nhanh và khóa nhanh cuối cùng. Kết quả này có phạm vi theo môi trường đã thử. Chưa quét CVE lại các image v1.1.0 trong đợt xuất bản.

## v1.0

Gói cài online ban đầu, hướng dẫn cài đặt/vận hành/bảo mật song ngữ, mở khóa tài khoản, phân quyền AAA log theo phạm vi và điều chỉnh giới hạn API quản trị.
