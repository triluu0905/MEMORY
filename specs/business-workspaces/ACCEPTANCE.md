# Tiêu chí nghiệm thu: business workspaces

Trạng thái: nhóm A, B, C đã có test tự động. Các mục đánh dấu `[chưa]` thuộc nhóm D (thanh toán thật).

## Cách chạy

```bash
docker run -d --rm --name memory-test-db -e POSTGRES_PASSWORD=t -e POSTGRES_DB=memory_test -p 127.0.0.1:55432:5432 postgres:16
export TEST_DATABASE_URL=postgres://postgres:t@127.0.0.1:55432/memory_test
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
| N34 | Khi `NODE_ENV` khác `development`, máy chủ không khởi động nếu thiếu `APP_ORIGIN` (https), `SMTP_HOST`, `MAIL_FROM`; cookie có `Secure`; giới hạn tần suất dùng `X-Forwarded-For` chỉ khi `TRUST_PROXY=true`, bảng đếm được dọn định kỳ | `tests/security-units.mjs`, `tests/rate-limit-units.mjs` (proxy, hạn mức theo đối tượng, hết cửa sổ) | Một phần: khởi động đạt; dọn bảng định kỳ chưa test |
| N35 | Mật khẩu mới được băm bằng `scrypt-v2` (N=2^17, r=8, p=1, khóa 64 byte), băm bất đồng bộ không chặn event loop, tối đa 2 phép băm chạy cùng lúc; cột `users.password_algo` ghi thuật toán | `tests/security-units.mjs` | Đạt (2026-12-01, `tests/security-units.mjs`) |
| N36 | Tài khoản cũ (`scrypt-v1`) vẫn đăng nhập được; sau lần đăng nhập đúng đầu tiên được nâng lên `scrypt-v2`, mật khẩu không đổi; đăng nhập sai không đổi gì; nâng cấp không ghi đè mật khẩu vừa được đặt lại | `tests/security-units.mjs`, `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/security-units.mjs`) |
| N37 | Đăng nhập với danh tính không tồn tại chạy cùng một phép băm `scrypt-v2` như đăng nhập sai mật khẩu và trả 401 cùng nội dung | `tests/security-units.mjs` | Đạt (2026-12-01, `tests/security-units.mjs`) |
| N38 | Đăng ký gửi email xác minh (hết hạn sau 24 giờ, chỉ lưu SHA-256 của token, dùng một lần, song ngữ vi/en); tài khoản mới có `emailVerified=false` | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |
| N39 | `POST /api/verify-email` với token đúng: 200, `emailVerified=true`, token bị xóa; token sai, hết hạn hoặc dùng lại: 400 | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |
| N40 | `POST /api/resend-verification`: tối đa một lần mỗi 60 giây cho mỗi tài khoản (429), token cũ bị thay; tài khoản đã xác minh nhận 200 với `alreadyVerified=true` | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |
| N41 | Tài khoản chưa xác minh bị 403 `email_unverified` khi tạo business, mời thành viên workspace (gửi và gửi lại), mời thành viên business; vẫn dùng workspace cá nhân bình thường; sau khi xác minh các thao tác này được phép | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |
| N42 | Đặt lại mật khẩu thành công thì tài khoản được coi là đã xác minh (liên kết đã đến đúng hộp thư) | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |
| N43 | Trang `verify-email.html` và banner "chưa xác minh" (có nút gửi lại) có đủ tiếng Việt và tiếng Anh; không thêm khối `<style>` inline | `tests/i18n-coverage.mjs`, `tests/style-fitness.mjs`, kiểm tay ở 375px và desktop | Đạt một phần (2026-12-01): style-fitness và i18n-coverage đạt; chưa kiểm tra bằng trình duyệt |
| N44 | Chạy `schema.sql` hai lần và trên DB có tài khoản cũ: không lỗi, tài khoản cũ vẫn đăng nhập được, chưa được xác minh sẵn (`email_verified_at` rỗng) | `tests/email-verify.mjs` | Đạt (2026-12-01, `tests/email-verify.mjs`, DB tạm) |

## Testcase quan trọng, theo mức ưu tiên

### Phải qua trước khi triển khai lên DB thật
1. **Sao lưu rồi nâng cấp.** `pg_dump` DB thật, áp schema mới, so số dòng `users`, `workspaces`, `workspace_members`, `attachments`, `sample_history` trước và sau. Phải bằng nhau. `workspace_registry` phải có đúng bằng số user.
2. **Chạy schema lần hai** trên DB đã nâng cấp: không lỗi, không thêm dòng.
3. **Người dùng cũ đăng nhập**, mở workspace cá nhân, sửa và lưu, tải tệp cũ xuống được.
4. **Quyền riêng tư:** admin hệ thống gọi `GET` và `PUT /api/workspace?workspace=<id business>` đều nhận 403.
5. **Cách ly business:** admin business A gọi workspace của B nhận 403, không lộ thông tin workspace có tồn tại hay không.

### Hoàn thành lần thử

- Bấm dấu tích ở ô Bước đánh dấu đúng một lần thử (một mẫu, một bước). Các mẫu và bước khác không đổi.
- Tải lại trang vẫn giữ trạng thái. Bấm lần nữa để bỏ.
- Lịch sử mẫu ghi dòng `Bước N · Hoàn thành`. Đổi mốc thời gian không tạo dòng mới.

### Quy trình và người phụ trách

- Dự án cũ mở lên có một quy trình "Quy trình chung"; mọi mẫu thuộc quy trình đó.
- Thêm, xóa, đổi thứ tự bước trên tab Quy trình đổi cả các mẫu của quy trình đó. Bảng Thí nghiệm khớp theo.
- Xóa bước hỏi lại, nêu số lần thử có số liệu, và hoàn tác được.
- `GET /api/workspace-people`: thành viên đọc được danh sách chỉ có `id` và `name`; người ngoài workspace nhận 403.
- Chỉ chủ workspace cá nhân hoặc admin business có `canAssign`; editor và viewer không giao được.
- Quy trình còn mẫu thì không xóa được.
- Mỗi bước có "Cách thực hiện" (mỗi dòng một thao tác). Tab Thí nghiệm hiện nó ở từng hàng và trong panel Quy trình.
- Panel Quy trình ở tab Thí nghiệm luôn hiện cạnh bảng, cố định khi cuộn, thu gọn được, kéo giãn 220 đến 520 px và nhớ sau khi tải lại.
- Nhập quy trình từ file hoặc văn bản dán: xem lại, sửa, gộp, xóa; áp dụng thêm cuối hoặc ghi đè theo thứ tự; hoàn tác được; số liệu cũ giữ nguyên.
- Dự án có từ 2 quy trình: bảng Thí nghiệm chỉ hiện mẫu của quy trình đang chọn trên panel. "Thêm mẫu" thêm vào quy trình đó. Dòng mẫu không có nút đổi quy trình.
- Bảng Thí nghiệm có một cột "Hóa chất & định lượng": mỗi dòng gồm tên, lượng, đơn vị, xóa.

### Output và đầu trang dự án

- Bấm ghim ở cột Bước mở hộp chọn dữ liệu và ghi chú. Lưu xong, lần thử hiện ở tab Output và số trên tab tăng.
- Tab Output: "Chỉ mục đã ghim" ẩn các lần thử chưa ghim. Bật tắt cột đổi bảng. Bỏ ghim đưa thẻ ra khỏi danh sách. Xuất CSV theo các cột đang bật.
- Đầu trang dự án gọn một hàng. Không còn nút Thêm mẫu và Xuất CSV ở đó.
- Bảng Quy trình: gõ tên bước ngay trong bảng thì lưu; có vạch nối giữa các vòng số; thu gọn hiện số bước; chưa mô tả thì có ô gợi ý.
- Ghi chú chung của quy trình lưu khi gõ và còn sau khi tải lại. Quy trình nhập từ tệp hiện chip tên tệp, bấm × gỡ chip. Ngôn ngữ English: dòng số bước hiện "3 steps".
- Bấm "Hoàn thành bước" ở đầu một bước: mọi lần thử của bước thành "Đã xong" và bị khóa (không gõ, không mở được ô điều kiện, kết quả). Bấm lại thì mở khóa. Hoàn tác khôi phục trạng thái cũ.
- Ô mã mẫu chỉ có ngày, lịch sử và ⋯. Không có nút + Bước và Xóa riêng.
- Thanh tab dự án gọn một hàng, nhãn chữ hoa, tab đang mở nền xanh đậm, không hiện dòng mô tả nhỏ (có gợi ý khi rê chuột).

### Sơ đồ quy trình

- Thanh "Hiển thị" của tab Thí nghiệm: Tóm tắt không có ô nhập, mỗi mẫu một dòng. Không có chế độ Chỉ tên bước. "Mở mọi bước" chỉ hiện khi có nhóm thu gọn. Thanh tiến độ đếm lần thử đã hoàn thành.

- Tab "Sơ đồ" của dự án thêm, đổi tên, xóa được sơ đồ tự do. Xóa hoàn tác được. Sơ đồ tự do không đổi bước nào của quy trình.
- Máy chủ từ chối `project.flows[].flow` sai cấu trúc.

- [ ] Tab Quy trình có kiểu xem Bảng và Sơ đồ; sơ đồ vẽ ngay trong trang, không popup.
- [ ] "Tạo sơ đồ từ các bước" dựng sơ đồ nối các bước; hoàn tác được.
- [ ] "Tạo bước từ sơ đồ" mở hộp kiểm tra nhập với các hộp bước theo thứ tự đọc.
- [ ] Màn hình Thí nghiệm cho xem sơ đồ của quy trình đang chọn, chỉ đọc. Dòng mẫu không còn nút flowchart.
- [ ] Đổi tên bước ở bảng, mở Sơ đồ: hộp đã đổi tên. Đổi tên hộp trong sơ đồ, mở Bảng: bước đã đổi tên.
- [ ] "Tạo bước từ sơ đồ" chỉ liệt kê hộp chưa gắn; sau khi áp dụng, bấm lại báo mọi hộp đã gắn.

### Lưu trữ dự án

- "Lưu trữ" đưa dự án ra khỏi cây, vào mục Lưu trữ (có số đếm); hoàn tác được. Tải lại trang vẫn còn lưu trữ. "Khôi phục" đưa dự án về cây.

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
