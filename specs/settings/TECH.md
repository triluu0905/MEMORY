# Kế hoạch kỹ thuật: trang Cài đặt

Trạng thái: chủ dự án đã duyệt, T1 đến T3 theo đề xuất (chat 2026-12-27). Theo [PRODUCT.md](PRODUCT.md) (đã duyệt 2026-12-27). Vùng R1: mật khẩu, phiên đăng nhập, thư đã gửi.

## Đã quyết

| # | Câu hỏi | Đề xuất | Lý do |
|---|---|---|---|
| T1 | Giới hạn đổi mật khẩu đếm lần sai hay mọi lần gửi? | Mọi lần gửi, 8 lần mỗi 15 phút cho một tài khoản | Bộ giới hạn hiện có đếm như vậy, giống đăng nhập. Hơi chặt hơn R5 |
| T2 | Trang đứng riêng hay nằm trong màn hình làm việc? | Đứng riêng tại `/me/settings`, dùng khung `page-shell` | Một bản giao diện duy nhất, không phải ghép hai nơi như trang Thành viên |
| T3 | Đang ở không gian lab, bấm Cài đặt thì sao? | Sang `/me/settings`; quay lại bằng nút quay lại của trình duyệt | Cài đặt thuộc tài khoản, không thuộc lab |

## Thiết kế

Bản đầu (2026-12-27) không đổi lược đồ và thêm một đường API. Danh sách thiết bị (2027-01-02) thêm bốn cột vào `sessions` (`id`, `device`, `created_at`, `last_seen_at`) và hai đường API.

| Tệp | Loại | Nội dung |
|---|---|---|
| `server/routes/account.ts` | sửa | `POST /api/change-password` |
| `server/routes/account.ts`, `server/device.ts` | sửa, mới 2027-01-02 | `GET /api/sessions`, `DELETE /api/sessions/<mã>` (chỉ phiên của mình; phiên đang dùng trả 400; không có trả 404); `deviceName` rút tên ngắn, không lưu chuỗi trình duyệt gốc. Không gửi `token_hash` xuống trình duyệt |
| `src/pages/settings-devices.ts` | mới 2027-01-02 | Danh sách thiết bị trong mục Bảo mật |
| `server/repositories/users.ts` | sửa | Đọc mật khẩu theo mã tài khoản; đổi mật khẩu trong một giao dịch |
| `server/outbox.ts` | sửa | Mẫu thư `password_changed`, hai ngôn ngữ |
| `server/rate-limit.ts` | sửa | Phạm vi `password`: 40 lần mỗi địa chỉ, 8 lần mỗi tài khoản |
| `server/slug.ts`, `vite.config.ts` | sửa | `/me/settings` mở `settings.html` |
| `settings.html`, `src/pages/settings.ts`, `settings-page.ts` | mới | Ba mục theo bản vẽ, `wireSections` chuyển mục |
| `src/styles/page.css` | sửa | Kiểu của trang, trong phạm vi `.pg` |
| `src/shell/text-size.ts` | mới 2027-01-01 | Cỡ chữ: đọc, lưu và đặt `data-text` trên trang; hai khung gọi trước khi vẽ. Hệ số `--fs`, `--fs-sm` ở `src/styles/tokens.css`, đặt lại bằng 1 cho `.paper` (báo cáo) |
| `src/lib/auth.ts` | sửa | `changePassword` |
| `src/shell/theme.ts` | sửa | Thêm "Theo máy" (xóa lựa chọn đã lưu); báo cho trang khi nút trên thanh trên đổi |
| `src/shell/app-shell.ts`, `page-shell.ts` | sửa | Liên kết "Cài đặt"; "Hồ sơ" mở cùng trang |
| `src/workspace/dialogs/dialogs.ts`, `events/actions/app.ts`, `export.ts` | sửa | Bỏ `settingsDlg`, `profileDlg`, `saveSettings`, `logoutAll`, `exportJson`; hai nút chuyển sang trang mới sau khi lưu xong |
| `src/lib/language-map.json`, `i18n.ts` | sửa | Tiếng Anh cho chữ mới |
| `tests/click-smoke.js`, `tests/icon-coverage.mjs` | sửa | Đang gọi hộp thoại cũ |

## Đổi mật khẩu

Đầu vào: `currentPassword`, `newPassword`. Ô "Nhập lại" chỉ kiểm trên trang.

| Thứ tự | Kiểm | Trả về |
|---|---|---|
| 1 | Chưa đăng nhập, hoặc nguồn không tin cậy | Như các đường API hiện có |
| 2 | Quá giới hạn | 429 |
| 3 | Mật khẩu hiện tại sai hoặc dài quá 256 | 400 `wrong_password`. Không dùng 401 để trang không tưởng là hết phiên |
| 4 | Mật khẩu mới ngoài 12 đến 256, hoặc trùng mật khẩu cũ | 400 kèm lý do |
| 5 | Mật khẩu đã bị đổi ở nơi khác giữa lúc kiểm và lúc ghi | 409, không đổi gì |

Một giao dịch làm đủ năm việc hoặc không việc nào:

1. Ghi mật khẩu mới bằng thuật toán hiện hành, với điều kiện mã băm cũ còn nguyên.
2. Xóa mọi phiên của tài khoản trừ phiên đang gửi yêu cầu.
3. Xóa mã đặt lại mật khẩu của tài khoản.
4. Xóa thư đặt lại mật khẩu còn chờ gửi.
5. Xếp thư báo vào `email_outbox`. Thư không chứa mật khẩu hay liên kết dùng một lần, chỉ có liên kết tới trang quên mật khẩu.

## Dữ liệu, giao diện

- Xuất dữ liệu: gọi `GET /api/workspace` không kèm `workspace`, máy chủ trả không gian cá nhân. Tệp vẫn tên `memory-lab.json`. Khác trước: tệp lấy từ dữ liệu đã lưu trên máy chủ, không lấy từ trạng thái của màn hình.
- Lưu tài khoản: dùng `PATCH /api/me` như cũ, gửi kèm tên hiển thị hiện tại.
- Trước khi rời màn hình làm việc sang trang Cài đặt: lưu xong mới chuyển. Lưu không được thì ở lại và báo, như khi đăng xuất hiện nay.
- Sau khi lưu ngôn ngữ mới: tải lại trang.

## Thứ tự làm

| Bước | Việc | Xong khi |
|---|---|---|
| 0 | Viết kiểm thử của máy chủ (`tests/account-settings.mjs`), thêm vào `test:db` | Kiểm thử chạy và hỏng đúng chỗ |
| 1 | Đổi mật khẩu ở máy chủ và thư | Các ca A đạt |
| 2 | Địa chỉ, trang, nhóm Tài khoản | Lưu được tên, mã lab, ngôn ngữ |
| 3 | Nhóm Bảo mật | Đổi được mật khẩu trên trang |
| 4 | Nhóm Giao diện, xuất dữ liệu | Ba lựa chọn giao diện, tệp xuất |
| 5 | Nối liên kết, bỏ hộp thoại cũ | `npm run check` đạt |
| 6 | Kiểm trên trình duyệt ở 1280 px và 375 px | Ảnh chụp cạnh trang Thành viên |

## Rủi ro và đường lùi

| Rủi ro | Xử lý |
|---|---|
| Lỗi làm người dùng mất quyền đăng nhập | Kiểm thử đăng nhập bằng mật khẩu mới và cũ; luồng quên mật khẩu không đổi |
| Một lần đăng nhập bằng mật khẩu cũ xen đúng lúc đang đổi vẫn tạo được phiên | Chấp nhận ở bản này, cửa sổ rất ngắn |
| Thư báo không gửi được vì chưa cấu hình máy gửi thư | Việc đổi mật khẩu vẫn thành công; thư nằm trong hàng đợi như thư khác |
| Cần lùi bản | Quay lại mã cũ là đủ: bốn cột mới của `sessions` đều có giá trị mặc định hoặc được để trống, mã cũ bỏ qua chúng |
