# Kế hoạch kỹ thuật: trường tự tạo theo bước

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27). Đã xong bước 0 đến 8. F49 (sao lưu và khôi phục thử) đạt ngày 2026-12-27; chưa phát hành. Tốc độ vẽ bảng (F27): ô chọn đơn vị chỉ vẽ đơn vị đang chọn (`unitSelect` trong `cells.ts`), danh sách đầy đủ được thêm khi mở. Chủ dự án duyệt nâng giới hạn nút của bảng Thí nghiệm (chat 2026-12-27): hàng bước 3 lên 4, màn hình 47 lên 50. Hành vi: `PRODUCT.md`. Kiểm: `ACCEPTANCE.md`. Quyết định: D-74. Mức rủi ro: R1, vì thay đổi dữ liệu dự án đã lưu.

## Thiết kế

- Thêm hai khóa trong `projects.data`: `ProcessStep.fields[]` = `{ id, name, unit, hidden? }` và `TrialStep.values` = `{ [fieldId]: { v } }`. Không đổi lược đồ PostgreSQL, không chuyển đổi dữ liệu cũ.
- Khóa vắng mặt nghĩa là không có trường. Không tự thêm khóa rỗng khi mở dự án, để không phát sinh lần lưu.
- Xóa hết chữ trong ô thì xóa luôn khóa của trường đó. Vì vậy "có giá trị" là có khóa với `v` khác rỗng.
- Mọi quy tắc nằm trong một mô-đun thuần, giao diện, tệp xuất và máy chủ cùng gọi. Cách này tránh mỗi nơi tự hiểu một kiểu.

| Tệp | Loại | Nội dung |
|---|---|---|
| `src/lib/step-fields.ts` | mới | Giới hạn, so tên, danh sách cột của các bước đang mở, kiểm số, "có giá trị", chép trường, chuyển giá trị sang bước khác |
| `src/lib/workspace-types.ts` | sửa | Kiểu `StepField`, `fields?`, `values?` |
| `server/workspace-validate.ts` | sửa | Từ chối trường và giá trị sai dạng hoặc quá giới hạn |
| `server/sample-history.ts` | sửa | Ghi thay đổi giá trị theo mã trường |
| `src/workspace/dialogs/step-fields.ts` | mới | Hộp thoại "Trường của mọi bước" (D-88); HTML của từng dòng ở `step-fields-rows.ts` |
| `src/workspace/events/actions/step-fields.ts` | mới | Các thao tác; tên bắt đầu bằng `pstep` để `archive-guard.ts` đã chặn sẵn ở dự án lưu trữ |
| `src/workspace/project/project.ts`, `output.ts`, `process-view.ts` | sửa | Cột, ô, nút `Trường`, nút "Trường riêng" ở Tùy chỉnh |
| `src/workspace/events/events-input.ts` | sửa | Nhập giá trị, báo "Không phải số" mà không vẽ lại bảng |
| `src/lib/sample-view.ts`, `project/sample-view.ts` | sửa | Cột trường ở "Theo mẫu" |
| `src/lib/paste-grid.ts`, `samples/paste-grid-ui.ts`, `samples/sample-clip.ts` | sửa | Dán từ Excel, dán mẫu |
| `export/export-io.ts`, `zip-xlsx.ts`, `xlsx-steps.ts`, `report.ts` | sửa | Tệp xuất |
| `src/styles/project.css`, `project-tools.css`, `language-map.json`, `i18n.ts` | sửa | Kiểu dáng, tiếng Anh |

## Máy chủ kiểm

| Kiểm | Từ chối khi |
|---|---|
| Danh sách trường | Không phải mảng, quá 20 trường, trùng mã trong bước, có khóa lạ |
| Một trường | Mã không phải chữ, số, `_`, `-`; tên trống hoặc quá 60 ký tự; đơn vị quá 20 ký tự; `hidden` không phải đúng hoặc sai |
| Giá trị của lần thử | Mã sai dạng, giá trị không phải chữ, quá 40 ký tự, có khóa lạ |

- Kiểm cả mẫu, quy trình và bước nằm trong Thùng rác.
- Giá trị không còn định nghĩa trường vẫn được nhận, theo trường hợp biên của `PRODUCT.md`.
- Máy chủ không từ chối vì trùng tên trường. Từ chối sẽ chặn mọi lần lưu của người dùng, trong khi trùng tên chỉ gây khó đọc. Giao diện chặn việc này.
- Quyền sửa giữ như hiện nay: lưu dự án khi không có quyền trả 403. Không thêm API.

## Ảnh hưởng đã xác định

| Nơi | Ảnh hưởng | Việc làm |
|---|---|---|
| Ẩn cột ở Tùy chỉnh (`project-tools.css:3-9`) | Ẩn theo số thứ tự cột. Chèn cột mới thì nút "Hình ảnh" và "Ghi chú" ẩn nhầm cột | Hai cột này chọn theo vị trí từ cuối; cột trường có lớp riêng và khóa `f` trong `wsHide` |
| Dòng nhóm và dòng trống (`project.ts:191`, `:214`) | `colspan="8"` cố định | Tính theo số cột thật |
| `procClone` (`actions/process.ts:125`) | Chép từng khóa, sẽ bỏ mất trường | Chép trường, kể cả trường ẩn, với mã mới |
| `stepHasData` (`process.ts:94`) | Lần thử chỉ có giá trị trường bị coi là trống khi xóa bước | Tính cả `values` |
| `outRows` (`output.ts`) | Lần thử chỉ có giá trị trường không hiện ở Output | Tính là có kết quả khi có giá trị ở trường đang dùng |
| Dán mẫu (`sample-clip.ts`) | Chép cả lần thử theo vị trí bước, mang theo mã trường của quy trình khác | Lưu kèm định nghĩa trường khi sao chép; chuyển theo tên và đơn vị, đếm phần không dán được |
| Mẫu ghép cột đã lưu (`paste-grid-ui.ts`) | Danh sách cột là cố định; mã trường của bước khác có thể còn trong mẫu đã lưu | Nhận mã `f:<mã trường>`; mã không có ở bước đích thì đoán lại |
| Lịch sử mẫu | So theo nhãn: đổi tên trường sẽ tạo dòng giả | So theo mã trường, lấy tên mới nhất; tra quy trình của dự án để có tên |
| Dịch tự động | Tên hoặc đơn vị trùng một từ của giao diện sẽ bị dịch | Đưa đơn vị vào danh sách chữ người dùng; tên và đơn vị nằm ở hai phần chữ riêng |
| `xlsx-steps.ts` | Vị trí cột tính cứng | Thêm cột trường sau "Ghi chú", nên các vị trí cũ không đổi |
| Chế độ chỉ xem (`render.ts:68`) | Ứng dụng chỉ khóa nút và ô nhập, không ẩn | Không vẽ nút `Trường`; ô trường hiện giá trị dạng chữ |
| Báo cáo | Bảng chín cột đã đầy khổ giấy | Ghi trường thành dòng trong ô "Kết quả", không thêm cột |
| Hoàn tác (`undo-history.ts`) | So sánh chung theo khóa và mã, không cần sửa | Chỉ thêm test |
| Gộp khi lưu (`project-merge.ts`) | Gộp theo cả dự án, hai người cùng sửa thì 409 | Chỉ thêm test |

## Các bước

Bước 1 đến 3 không thay đổi gì trên màn hình. Mỗi bước là một commit riêng.

| Bước | Việc | Kiểm | Quy tắc |
|---|---|---|---|
| 0 | Chủ dự án quyết định về phần sửa giao diện đang chưa commit ở `project.ts`, `output.ts`, `project.css`, `project-tools.css`, `sample-view.css` | `git status` sạch ở các tệp này | |
| 1 | Viết `ACCEPTANCE.md`: danh sách mối nguy và tiêu chí cho từng quy tắc, có ca phải bị từ chối | Chủ dự án đọc | R1 đến R20 |
| 2 | `step-fields.ts`, kiểu dữ liệu, test đơn vị | `npm run check` | R2 đến R6, R9, R11 |
| 3 | Máy chủ kiểm dữ liệu, lịch sử mẫu | `npm run check`, `npm run test:db` trên cơ sở dữ liệu thử | R19, giới hạn |
| 4 | Hộp thoại, kéo thả và phím mũi tên, nhân bản quy trình, `stepHasData` | Test đơn vị, ảnh máy tính, 375px và 320px | R1, R3, R5 đến R10, R13 |
| 5 | Cột ở "Đầy đủ" và "Tóm tắt", nhập giá trị, Tùy chỉnh, dòng "Không phải số" | `npm run check:density`, `npm run check:clipped`, ảnh như bước 4 | R1, R2, R4, R12, R14, R15 |
| 6 | "Theo mẫu", Output, CSV, XLSX, báo cáo | Test đơn vị; mở tệp XLSX thật để xem | R8, R16, R17 |
| 7 | Dán từ Excel, dán mẫu | Test đơn vị, kiểm tay | R11, R18 |
| 8 | Tiếng Anh, chạy hết `ACCEPTANCE.md`, cập nhật sơ đồ dữ liệu, yêu cầu chức năng và `APP_MAP.md` | `npm run check`, `npm run test:db`, một lượt kiểm riêng | R20, toàn bộ |

Không phát hành khi mới xong bước 5: lúc đó người dùng nhập được số nhưng tệp xuất chưa có. Phát hành sau bước 8.

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Bảng quá rộng khi nhiều trường | Ẩn trường, thu gọn bước, nút "Trường riêng". Đo với 20 trường ở bước 5 |
| Vẽ bảng chậm với nhiều mẫu và trường | Tính danh sách cột một lần cho mỗi lần vẽ. Đo với 30 mẫu, 5 bước, 20 trường |
| Trình duyệt còn mở bản cũ | Bản cũ giữ khóa lạ khi lưu, nhưng nhân bản quy trình ở bản cũ sẽ không có trường |
| Hộp thoại đang mở khi dữ liệu được tải lại | Mỗi thao tác tìm lại bước theo mã; không còn bước thì đóng và báo |

## Phát hành và quay lui

1. Trước khi phát hành: sao lưu cơ sở dữ liệu `memory` và thư mục `uploads`, khôi phục thử vào một cơ sở dữ liệu trống, theo ghi chú "Memory Release And Recovery" của kho. Chủ dự án duyệt trước khi áp dụng.
2. Quay lui: chạy lại bản trước. Bản trước bỏ qua hai khóa mới nhưng vẫn giữ chúng khi lưu, nên cài lại bản mới thì trường hiện lại. Đã chạy thử với bản `6212d53` ngày 2026-12-27: trường và giá trị còn nguyên (F48).
3. Không cần khôi phục dữ liệu khi quay lui mã.
