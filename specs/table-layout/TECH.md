# Kế hoạch kỹ thuật: tự chỉnh bố cục bảng Thí nghiệm

Trạng thái: chủ dự án đã duyệt, gồm T1 đến T4 (chat 2026-12-27). Chưa có mã. Hành vi: `PRODUCT.md`. Kiểm: `ACCEPTANCE.md` (viết ở bước 1). Quyết định: D-81. Mức rủi ro: R3 cho phần chạy trong trình duyệt (bước 2 đến 5), R1 cho phần gửi (bước 6 và 7), vì đổi lược đồ cơ sở dữ liệu và thêm chỗ kiểm quyền.

## Bốn điểm đã duyệt thêm

Chủ dự án duyệt ngày 2026-12-27. `PRODUCT.md` ghi thành R18 đến R21.

| # | Điểm | Quyết định |
|---|---|---|
| T1 | Mục chưa chỉnh có nằm trong mã không | Không. Mục vắng mặt nghĩa là giữ kiểu mặc định. Nhờ vậy mở "Chỉnh bố cục" rồi bấm Xong không làm bảng đổi, và nền chưa chọn vẫn theo giao diện sáng hoặc tối |
| T2 | Giới hạn số lần gửi | Mỗi người 20 lần trong một giờ, để không ai làm đầy chuông thông báo của người khác |
| T3 | Hai trường riêng có tên hiện ra giống hệt nhau | Một dòng trong mã áp dụng cho cả hai cột, và hai cột đứng cạnh nhau |
| T4 | Nội dung không vừa cột hẹp | Cuộn ngang trong ô đó. Không cắt mất nút hoặc ô nhập |

## Thiết kế

- **Một cấu hình.** Biến môi trường `TABLE_LAYOUT=true` ở máy chủ, vắng mặt là tắt. `GET /api/me` trả thêm `features.tableLayout`, nên trình duyệt và máy chủ luôn theo cùng một giá trị. Đổi cấu hình thì khởi động lại máy chủ, không cần dựng lại giao diện.
- **Một mô-đun thuần** giữ mọi quy tắc của mã bố cục: đọc, kiểm, ghi lại thành mã, xếp cột. Trình duyệt và máy chủ cùng gọi, như `step-fields.ts` hiện nay.
- **Người chưa chỉnh đi đường vẽ cũ.** Bước 3 chỉ tách từng ô ra theo tên cột; HTML của bảng mặc định phải giống hệt trước khi tách.
- **Bảng có bố cục riêng** chỉ vẽ các cột đang hiện, theo thứ tự của bố cục. Không dùng cách ẩn cột theo số thứ tự, vì cách đó sai khi đổi chỗ cột.
- **Lưu ở trình duyệt**, theo khóa có người dùng và dự án, giống `project/sample-view.ts`. Không gọi `save()`, nên không tạo lần lưu dự án, không vào lịch sử và không vào hoàn tác chung.
- **Một lần gửi là một dòng `notifications`.** Danh sách thông báo không kèm mã. Mã chỉ được trả khi người nhận mở, sau khi kiểm lại quyền.

| Tệp | Loại | Nội dung |
|---|---|---|
| `src/lib/table-layout.ts` | mới | Giới hạn, đọc và ghi mã, lỗi theo dòng, xếp cột, chọn chữ tối hoặc sáng theo nền, bảng hướng dẫn cho AI |
| `src/workspace/project/table-layout-store.ts` | mới | Bố cục đang dùng, "Mẫu của tôi", trạng thái đang chỉnh, hoàn tác riêng |
| `src/workspace/project/table-layout-bar.ts` | mới | Thanh chỉnh, tiêu đề cột khi chỉnh, thanh xem thử |
| `src/workspace/dialogs/table-layout.ts` | mới | Hộp thoại mã, "Mẫu của tôi", gửi |
| `src/workspace/events/actions/table-layout.ts` | mới | Các thao tác, tên bắt đầu bằng `tlay` |
| `src/styles/table-layout.css` | mới | Toàn bộ kiểu dáng mới, chỉ áp dụng khi bảng có lớp riêng |
| `src/workspace/project/project.ts` | sửa | Tách ô theo tên cột, gọi phần xếp cột |
| `src/workspace/project/field-cells.ts` | sửa | Trả từng cột riêng thay vì một khối |
| `src/workspace/project/output.ts` | sửa | Nút "Chỉnh bố cục", số cột ẩn, thay nút chọn cột và mật độ hàng khi đang có bố cục riêng |
| `src/workspace/core/render.ts`, `trash/archive-guard.ts`, `shell/topbar.ts` | sửa | Ngoại lệ cho nút chỉnh bố cục; phím hoàn tác |
| `src/lib/auth.ts`, `src/lib/api.ts` | sửa | Đọc và giữ `features` |
| `server/config.ts`, `routes/account.ts`, `.env.example` | sửa | Cấu hình |
| `server/routes/layout-shares.ts`, `repositories/layout-shares.ts` | mới | Gửi, mở, trả lời một lần gửi |
| `server/schema.sql`, `repositories/project-access.ts`, `server.ts` | sửa | Loại thông báo mới, danh sách thông báo, đăng ký đường dẫn |
| `src/access/project-access-ui.ts`, `project-access-pure.ts` | sửa | Dòng thông báo "gửi bạn bố cục" |
| `tsconfig.server.json`, `src/styles/app.css`, `language-map.json`, `i18n.ts` | sửa | Đăng ký tệp mới, tiếng Anh |

## Máy chủ kiểm

| Đường dẫn | Việc | Từ chối khi |
|---|---|---|
| Cả ba đường dẫn | | Cấu hình tắt: 404 |
| `POST /api/layout-shares` | Gửi | Người gửi hoặc người nhận không xem được dự án: 403. Dự án không còn: 404. Tự gửi cho mình, tên hoặc mã sai giới hạn, mã không đọc được: 400. Quá T2: 429 |
| `GET /api/layout-shares/<mã>` | Mở để xem thử | Không phải người nhận: 404. Mất quyền xem: 403, không kèm mã. Dự án không còn: 404 |
| `PUT /api/layout-shares/<mã>` | Ghi "đã dùng" hoặc "đã bỏ qua" | Không phải người nhận: 404. Đã trả lời trước đó: 409 |

- Quyền xem dự án hiện nay là quyền vào không gian làm việc: `GET /api/workspace` trả toàn bộ dự án cho mọi thành viên. Vì vậy máy chủ dùng `AccessPolicy.accessFor` cho cả hai người và kiểm dự án còn trong cây. Nếu sau này có dự án riêng tư, phải sửa chỗ này.
- Giới hạn T2 đếm theo người gửi bằng bộ đếm riêng trong bộ nhớ, không đếm dòng `notifications`, vì gửi lại thay dòng cũ. Khởi động lại máy chủ thì bộ đếm về 0, chấp nhận. Tiêu chí chặn mã độc: `ACCEPTANCE.md`, C1 đến C12.
- Danh sách người nhận lấy từ `GET /api/workspace-people`, bỏ chính người gửi.
- Gửi lại khi lần trước còn chờ: một chỉ mục duy nhất trên người nhận, người gửi, không gian làm việc và dự án, chỉ tính dòng `layout_share` đang chờ. Hai lần gửi cùng lúc vẫn chỉ còn một dòng. Dòng được thay trở lại chưa đọc và lên đầu.
- Tên người gửi tra theo mã người dùng lúc đọc. Không còn tài khoản thì trả "Người dùng đã xóa".
- Đổi ràng buộc `kind` bằng cách bỏ rồi tạo lại, như `users_language_check` ở `schema.sql:13`. Chạy lại nhiều lần vẫn đúng.

## Ảnh hưởng đã xác định

| Nơi | Ảnh hưởng | Việc làm |
|---|---|---|
| Ẩn cột (`project-tools.css:3-9`) | Ẩn theo số thứ tự, sai khi đổi chỗ cột | Bảng có bố cục riêng để trống `data-hide`; bảng mặc định và "Tóm tắt" giữ cách cũ |
| "Tóm tắt" và "Theo mẫu" | Dùng chung cột ẩn và mật độ hàng với "Đầy đủ" | Bố cục riêng chỉ có tác dụng ở "Đầy đủ". Ở hai kiểu kia, "Tùy chỉnh" giữ nguyên |
| Trường riêng khi thu gọn bước | Cột chỉ lấy từ các bước đang mở, nên trường của bước thu gọn dễ bị báo nhầm là không có | Khi dán mã, so với mọi trường của dự án, kể cả bước đang thu gọn và trường đang ẩn |
| Trường bị xóa sau này | Bố cục còn nhắc tên cũ | Bỏ qua, không báo khi mở bảng. Chỉ báo lúc dán mã hoặc nhận bố cục |
| Nhãn ô nhập (`aria-labelledby="fh-<số>"`) | Số thứ tự trường đổi khi đổi chỗ cột | Giữ số gốc của trường, không lấy vị trí trên màn hình |
| Độ rộng ghi cứng trong từng ô (`project.ts`) | Cột không nhỏ hơn nội dung được | Bảng có bố cục riêng dùng `table-layout:fixed`, độ rộng đặt ở `<col>` |
| Cỡ chữ (`project.css:354-362`) | Đã có biến `--tb-body`, `--tb-head`, `--tb-meta` | Đặt ba biến này trên bảng, không sửa từng quy tắc |
| Lề trong khi mật độ là "Gọn" | Lề hiện tại 3,2 px, mã chỉ nhận số nguyên | Lần chỉnh đầu ghi `padding: 3` |
| Màu chữ theo nền | Màu giao diện tối gắn với cả trang (`tokens.css:12`) | Đặt lại màu chữ cho riêng ô thường và tiêu đề. Ô của bước, ô khóa và ô xám giữ màu của trang |
| Chế độ chỉ xem (`render.ts:68`) | Khóa mọi nút và ô nhập trong trang | Bỏ qua phần tử có `data-tlay` |
| Dự án lưu trữ (`trash/archive-guard.ts`) | Hỏi khôi phục khi chạm vào bất kỳ ô nhập nào, kể cả ô "Lề trong" | Bỏ qua phần tử có `data-tlay` |
| Phím hoàn tác (`shell/topbar.ts:253`) | Hoàn tác số liệu khi đang chỉnh bố cục | Đang chỉnh thì chuyển sang lịch sử riêng |
| Dán từ Excel, dán mẫu, menu chuột phải | Có thể sửa số liệu khi ô đang khóa | Thân bảng đặt `inert`; các thao tác này kiểm thêm trạng thái đang chỉnh |
| Vẽ lại khi có số liệu mới | Có thể làm mất phần đang chỉnh | Trạng thái chỉnh nằm ngoài trang và ngoài dữ liệu dự án |
| Tên cột tự đặt | Trùng một từ của giao diện thì bị dịch | `translate="no"`, tên gốc ở `title` |
| Danh sách thông báo | Trả nguyên `payload`, sẽ lộ mã cho người đã mất quyền | Với `layout_share` chỉ trả người gửi, dự án, tên và trạng thái |
| Số thông báo chưa đọc | Tắt cấu hình mà số vẫn tính thì chuông báo có nhưng mở ra trống | Lọc `layout_share` ở cả danh sách và số đếm |
| Chuông chỉ giữ 50 thông báo mới nhất | Lần gửi cũ có thể trôi mất | Chấp nhận. Người gửi gửi lại thì lên đầu |
| `output.ts` 615 dòng, giới hạn riêng 640 (`tests/style-fitness.mjs:12`) | Chỉ còn thêm được 25 dòng | Phần mới nằm ở tệp riêng, `output.ts` chỉ gọi |

## Các bước

Mỗi bước là một commit riêng. Cấu hình tắt trong suốt quá trình, nên người dùng không thấy gì cho đến khi chủ dự án bật.

| Bước | Việc | Kiểm | Quy tắc |
|---|---|---|---|
| 0 | Chủ dự án quyết định về phần chưa commit ở các tệp sẽ sửa, nhất là `output.ts`, `field-cells.ts`, `render.ts`, `project.css`, `project-tools.css`, `language-map.json`, `i18n.ts` | `git status` sạch ở các tệp này | |
| 1 | Viết `ACCEPTANCE.md`: mối nguy và tiêu chí cho từng quy tắc, có ca phải bị từ chối | Chủ dự án đọc | R1 đến R21 |
| 2 | Cấu hình, `features` ở `/api/me`, mô-đun `table-layout.ts` | Test đơn vị: đọc rồi ghi lại ra cùng mã, mọi giới hạn, mã độc hại; tắt thì `features.tableLayout` là `false` | R1, R3 đến R6, R12, R13, R18, R20 |
| 3 | Tách ô theo tên cột, vẽ bảng theo bố cục đã lưu | HTML bảng mặc định giống hệt trước và sau; `npm run check` | R3 đến R7, R10, R18, R20, R21 |
| 4 | Thanh chỉnh, kéo và nút mũi tên, khóa ô số liệu, hoàn tác riêng | Ảnh máy tính, 375 px và 320 px, giao diện sáng và tối; cột 60 px và cỡ chữ 22; tài khoản chỉ xem; dự án lưu trữ | R2, R7 đến R11 |
| 5 | Hộp thoại mã, "Sao chép cho AI", "Mẫu của tôi" | Test đơn vị, ảnh như bước 4; đưa mã cho một AI thật rồi dán lại | R5, R12, R13 |
| 6 | Máy chủ: lược đồ, ba đường dẫn, danh sách thông báo | Bộ test mới trên cơ sở dữ liệu thử: từng ca từ chối, hai lần gửi cùng lúc, chạy lại lược đồ hai lần; `npm run test:db`, `npm run test:project-access` | R1, R14, R15, R17, R19 |
| 7 | Hộp thoại gửi, dòng thông báo, xem thử, Dùng và Bỏ qua | Hai tài khoản trên hai trình duyệt; mất quyền giữa chừng; "Mẫu của tôi" đã đầy | R14 đến R17 |
| 8 | Tiếng Anh, chạy hết `ACCEPTANCE.md`, cập nhật sơ đồ dữ liệu, yêu cầu chức năng và `APP_MAP.md` | `npm run check`, `check:density`, `check:clipped`, `test:db`, một lượt kiểm riêng | Toàn bộ |

Sau bước 5, chủ dự án có thể bật thử ở máy của mình để quyết định có làm tiếp phần gửi không. Lúc đó cơ sở dữ liệu chưa đổi gì.

Khi người nhận bấm Dùng: lưu bố cục cũ vào "Mẫu của tôi", lưu bố cục mới, rồi mới báo máy chủ. Hỏng ở bước nào thì dừng ở đó, nên bố cục cũ không bị mất. Bấm lại không tạo mẫu trùng.

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Tách ô ở bước 3 làm hỏng bảng của mọi người, kể cả khi cấu hình tắt | Đây là rủi ro lớn nhất. So HTML trước và sau với dự án có trường riêng, bước đã khóa, "Tóm tắt" và nhiều quy trình |
| Vẽ chậm hơn | Xếp cột một lần cho mỗi lần vẽ. Đo với 30 mẫu, 5 bước, 20 trường, trước và sau |
| AI trả mã sai dạng | Báo dòng và lý do, giữ bảng cũ. Bảng hướng dẫn có ví dụ đúng và giới hạn |
| Mất bố cục khi xóa dữ liệu trình duyệt | Đã chấp nhận ở D-81. Cách giữ lại là sao chép mã |
| Chưa có phòng thí nghiệm nào yêu cầu | Điểm dừng sau bước 5, trước khi tốn công cho phần máy chủ |

## Phát hành và quay lui

1. Trước khi áp dụng bước 6 vào dữ liệu thật: sao lưu cơ sở dữ liệu `memory` và thư mục `uploads`, khôi phục thử vào một cơ sở dữ liệu trống. Chủ dự án duyệt trước khi áp dụng.
2. Nếu máy chủ chạy với `SKIP_SCHEMA=1`, phải chạy lược đồ riêng trước khi bật cấu hình.
3. Quay lui thường: tắt `TABLE_LAYOUT`, khởi động lại. Không mất dữ liệu.
4. Quay lui về bản mã cũ: bản cũ không hiện `layout_share` nhưng vẫn tính vào số chưa đọc và trả nguyên `payload`. Vì vậy xóa các dòng `layout_share` trước, sau khi chủ dự án duyệt. Ràng buộc đã mở rộng không ảnh hưởng bản cũ.
