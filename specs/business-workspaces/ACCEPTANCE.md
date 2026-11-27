# Tiêu chí nghiệm thu: business workspaces

Trạng thái: nhóm A, B, C đã có test tự động. Các mục đánh dấu `[chưa]` thuộc nhóm D (thanh toán thật).

## Cách chạy

```bash
docker run -d --rm --name memory-test-db -e POSTGRES_PASSWORD=t -e POSTGRES_DB=t -p 127.0.0.1:55432:5432 postgres:16
export TEST_DATABASE_URL=postgres://postgres:t@127.0.0.1:55432/t
export DATABASE_URL=postgres://x:x@127.0.0.1:1/none
npm run build && node --test --test-concurrency=1 tests/*.mjs
```

Phải chạy tuần tự (`--test-concurrency=1`) vì các file test cùng áp schema lên một DB.

## Tiêu chí nghiệm thu

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| N1 | Người dùng cá nhân không thấy thay đổi: đăng ký, đăng nhập, lưu workspace, khóa revision 409, tệp, mời thành viên, lịch sử mẫu chạy như trước | `tests/integration.mjs`, `tests/sample-history.mjs` | Đạt |
| N2 | Nâng cấp từ schema cũ giữ nguyên dữ liệu, chạy lại schema nhiều lần không lỗi | Chạy `git show HEAD:server/schema.sql` rồi schema mới 2 lần trên DB có dữ liệu | Đạt (kiểm tay) |
| N3 | Mọi user mới, kể cả tạo bằng SQL, có dòng `workspace_registry` | Trigger `users_workspace_registry` | Đạt |
| N4 | Xóa user vẫn xóa dây chuyền workspace, thành viên, tệp, lịch sử của riêng họ, không đụng workspace business | `tests/business-access.mjs` | Đạt |
| N5 | Admin business xem và sửa mọi workspace của business đó, khóa revision vẫn hoạt động | `tests/business-access.mjs` | Đạt |
| N6 | Admin hệ thống (`is_system_admin`) không xem, không sửa nội dung workspace | `tests/business-access.mjs` | Đạt |
| N7 | Admin business A không vào được workspace business B; người ngoài, id lạ, id sai định dạng đều bị từ chối | `tests/business-access.mjs` | Đạt |
| N8 | Business bị khóa (suspended): đọc được, ghi bị từ chối | `tests/business-access.mjs` | Đạt |
| N9 | Slug đúng định dạng, không trùng từ dành riêng, mọi trang `.html` ở gốc đều nằm trong danh sách dành riêng | `tests/business-units.mjs` | Đạt |
| N10 | Gói hết hạn chỉ khóa tính năng trả phí, tính năng chính vẫn bật | `tests/business-units.mjs` | Đạt |
| N11 | Thanh toán: callback lặp chỉ áp dụng một lần, sai số tiền hoặc mã tham chiếu bị từ chối, mock không chạy ở production | `tests/business-units.mjs` | Đạt |
| N12 | Audit log chỉ ghi thêm, không sửa hoặc xóa được | Kiểm tay bằng SQL (nhóm A) | Đạt |
| N13 | Tạo business, địa chỉ `/<slug>`, admin cuối cùng, một admin một business, lời mời, đổi slug (duyệt, trễ, chuyển hướng 30 ngày, giải phóng), email không gửi trùng, admin hệ thống không đọc được nội dung, khóa business, kích hoạt gói tay, audit log | `tests/business-flow.mjs` (API). Giao diện `/<slug>`, `create-business.html`, `admin.html` đã kiểm tay trên trình duyệt (tạo business, thêm workspace, mời, đổi slug, duyệt, chuyển hướng, nhận lời mời bằng địa chỉ cũ, 404 cho người không phải admin hệ thống); chưa có test trình duyệt tự động; chưa kiểm tay: hạ admin cuối cùng, từ chối yêu cầu, tạm khóa, kích hoạt gói | Đạt (API), giao diện đạt phần đã kiểm tay |
| N14 | Thanh toán VNPay, MoMo thật | Cần key sandbox | [chưa] |
| N15 | Lối vào: trong `app.html`, người dùng thấy liên kết tới từng business mình thuộc về và liên kết "Tạo business"; người chưa thuộc business chỉ thấy "Tạo business" | Kiểm tay trong trình duyệt | Đạt (kiểm tay 2026-11-26, tài khoản có 1 business; chưa thử tài khoản chưa thuộc business) |
| N16 | Mục "Thành viên" trong workspace business mở trang `/<slug>`; trong workspace cá nhân vẫn mở `members.html` | Kiểm tay trong trình duyệt | Đạt (kiểm tay 2026-11-26) |
| N17 | Trang business và trang admin không dùng `alert`, `prompt`, `confirm` | `tests/business-units.mjs` (quét nguồn) | Đạt (test tự động) |
| N18 | Hành động nhạy cảm vẫn đòi đủ thông tin: xóa workspace phải gõ đúng tên; từ chối và tạm khóa phải có lý do; kích hoạt gói cần mã gói và số ngày > 0. Sai thì báo lỗi ngay trong hộp thoại, giữ nguyên chữ đã gõ, không gửi yêu cầu | Kiểm tay trong trình duyệt | Một phần: xóa workspace đạt (sai tên báo lỗi ngay trong hộp, giữ chữ đã gõ, không gửi yêu cầu); từ chối, tạm khóa, kích hoạt gói chưa kiểm tay (cần tài khoản system admin) |
| N19 | Gán lại admin bằng email: email của thành viên thì được, email người ngoài business bị từ chối `not_member`, `userId` vẫn dùng được | `tests/business-flow.mjs` | Đạt (test tự động) |
| N20 | Trang business cho admin: workspace và thành viên hiện trước; phần đổi địa chỉ (slug) thu gọn, tự mở khi có yêu cầu đang xử lý. Nhãn vai trò hiện tiếng Việt | Kiểm tay trong trình duyệt | Một phần: thứ tự, slug thu gọn, nhãn tiếng Việt đạt; tự mở khi có yêu cầu chưa kiểm tay |
| N21 | Trang lỗi riêng `error.html`: có thông báo tiếng Việt theo mã (404, 403, 5xx, mất kết nối), nút "Tải lại", liên kết "Về trang chính"; không hiện chuỗi lỗi thô của máy chủ | Kiểm tay trong trình duyệt | Đạt (kiểm tay 2026-11-26: mã 404 và 500; chưa kiểm 403 và mất kết nối) |
| N22 | Khi tải trang thất bại, các trang `app`, `business`, `admin`, `members`, `create-business` chuyển sang `error.html` thay vì ghi chữ thô vào trang | Kiểm tay (tắt DB hoặc dừng server) và quét nguồn `tests/business-units.mjs` | Một phần: quét nguồn đạt cho 5 trang; kiểm tay chỉ với `app.html` (lỗi 500 do đổi tên bảng trên DB test) |
| N23 | Trình duyệt mở một đường dẫn không tồn tại nhận trang `error.html` với mã 404; gọi `/api/...` vẫn nhận JSON, không nhận HTML | `tests/integration.mjs` | Đạt (test tự động và kiểm tay) |
| N24 | `error.html` không gọi API, không chuyển hướng vô hạn; nút "Tải lại" chỉ quay về đường dẫn nội bộ (không nhận `//host` hoặc `https://...`) | Quét nguồn và kiểm tay | Đạt (quét nguồn; kiểm tay `from=//evil.com` thành `app.html`) |
| N25 | Ở màn hình 320px và 375px, các trang `business`, `admin`, `create-business`, `members`, `error` không tràn ngang (`scrollWidth` = `clientWidth`); ô nhập co lại theo thẻ, nút trong danh sách xuống dòng thay vì bị đẩy ra ngoài | Quét nguồn (CSS dùng chung, không `min-width` cố định trên input) và đo trong trình duyệt ở 320 và 375 | Đạt ở 320px: `business`, `admin`, `create-business`, `members`, `app` không tràn ngang (đo 2026-11-26 trên DB tạm, tài khoản `zz-`); 375px chỉ đo `app.html`. Phát hiện và sửa: tên business dài đè mục sidebar |
| N26 | Trên màn hình nhỏ (≤860px) mọi ô nhập của `app.html` có cỡ chữ ≥16px để iOS không tự zoom | Quét nguồn và đo `getComputedStyle` ở 375 | Đạt: ô nhập đo được 16px ở 320px trên trang business; quét nguồn đạt cho `app.html`; chưa thử trên iOS thật |
| N27 | Trên thiết bị cảm ứng (`pointer:coarse`) nút và liên kết bấm được cao ≥44px ở các trang business, admin, create-business, members, error và dialog | Quét nguồn và đo `getBoundingClientRect` với giả lập cảm ứng | Đạt một phần: với giả lập cảm ứng, burger, chuông và mục sidebar đạt 44px sau khi sửa (đo ở 375px); các trang business chưa đo chiều cao nút |
| N28 | `app.html` dùng `100dvh` (có `100vh` dự phòng) cho `.app`, `.side`, `.tblwrap`, `.xscroll`, `.cset`, `.dlg` | Quét nguồn; kiểm tay trên Safari iOS chưa làm | Một phần: quét nguồn đạt; chưa kiểm tay trên Safari iOS |
| N29 | Năm trang `business`, `admin`, `create-business`, `members`, `error` dùng chung `src/shared.css` thay vì năm bản sao CSS | Quét nguồn: bốn trang đầu không còn khối `<style>`; `error.html` chỉ giữ phần riêng của nó | Đạt (quét nguồn, `tests/business-units.mjs` 11 của 11; build thành công, `shared.css` được gói vào `dist`) |
| N30 | Máy chủ từ chối (400) tài liệu workspace có trường định danh (`id`, `project`, `tpl`, `status`, `*Id`) không phải token `[A-Za-z0-9_-]{1,64}`; không lưu gì | `tests/security-units.mjs`, `tests/integration.mjs` | Đạt (tự động) |
| N31 | Nguồn ảnh chỉ nhận `data:image/(png|jpeg|gif|webp)` hoặc `/api/files/<id>`; `javascript:`, `data:text/html`, `https://`, svg bị từ chối | `tests/security-units.mjs`, `tests/integration.mjs` | Đạt (tự động) |
| N32 | Mọi phản hồi có CSP `script-src 'self'` và `frame-ancestors 'none'`, `nosniff`; `login.html` không còn script inline; tệp tải lên có `sandbox` | `tests/integration.mjs` | Đạt (tự động); kiểm tay 2026-11-27 trong trình duyệt trên DB tạm: signup, login, forgot-password, create-business, members, app (tạo dự án, mẫu, hộp nhập nồng độ, các trang biểu đồ, tính toán, xuất) không có vi phạm CSP; ảnh `data:` tải được; `eval` bị chặn; PUT id độc hại nhận 400. Chưa kiểm: trang business, admin, tải ảnh lên, Safari |
| N33 | Tài liệu quá sâu (>24 cấp) hoặc quá lớn bị từ chối | `tests/security-units.mjs` | Đạt (tự động) |
| N34 | Khi `NODE_ENV` khác `development`, máy chủ không khởi động nếu thiếu `APP_ORIGIN` (https), `SMTP_HOST`, `MAIL_FROM`; cookie có `Secure`; giới hạn tần suất dùng `X-Forwarded-For` chỉ khi `TRUST_PROXY=true`, bảng đếm được dọn định kỳ | `tests/security-units.mjs`; phần proxy chưa có test | Một phần: khởi động đạt; proxy và dọn bảng chưa test |

## Testcase quan trọng, theo mức ưu tiên

### Phải qua trước khi triển khai lên DB thật
1. **Sao lưu rồi nâng cấp.** `pg_dump` DB thật, áp schema mới, so số dòng `users`, `workspaces`, `workspace_members`, `attachments`, `sample_history` trước và sau. Phải bằng nhau. `workspace_registry` phải có đúng bằng số user.
2. **Chạy schema lần hai** trên DB đã nâng cấp: không lỗi, không thêm dòng.
3. **Người dùng cũ đăng nhập**, mở workspace cá nhân, sửa và lưu, tải tệp cũ xuống được.
4. **Quyền riêng tư:** admin hệ thống gọi `GET` và `PUT /api/workspace?workspace=<id business>` đều nhận 403.
5. **Cách ly business:** admin business A gọi workspace của B nhận 403, không lộ thông tin workspace có tồn tại hay không.

### Quyền và vai trò
6. Thành viên business không có vai trò workspace: 403. Có vai trò `viewer`: đọc được, ghi 403.
7. Business bị khóa: ghi 403 cho cả admin, đọc vẫn được.
8. Không thể hạ hoặc xóa admin cuối cùng của business.
9. Một người chỉ là admin của một business.

### Toàn vẹn dữ liệu
10. Hai người lưu cùng lúc cùng revision: một người 200, người kia 409, không mất dữ liệu.
11. Xóa user có workspace cá nhân và là thành viên business: dữ liệu cá nhân mất, workspace business còn nguyên.
12. Callback thanh toán gửi 2 lần song song: gói chỉ cộng một lần, một dòng đơn.

### Slug
13. Slug trùng, trùng từ dành riêng, trùng slug cũ đang được giữ 30 ngày: bị từ chối ngay lúc gửi yêu cầu.
14. Slug cũ chuyển hướng đúng 30 ngày, sau đó được giải phóng.
15. Duyệt yêu cầu đổi slug: áp dụng trong 1 giờ, email gửi đủ cho mọi thành viên, không gửi trùng khi sweeper chạy lại.
16. Hai admin gửi đổi sang cùng một slug cùng lúc: chỉ một yêu cầu thành công.

### Bảo mật
17. Mock thanh toán không bật được khi `NODE_ENV=production` (server không khởi động).
18. `login.html?next=` chỉ nhận đường dẫn nội bộ, không nhận `//host` hoặc `https://...`.
19. Giới hạn tần suất khi chạy sau reverse proxy: hiện đang dùng chung một bucket cho mọi người (lỗi cũ, cần sửa trước khi mở đăng ký rộng).
