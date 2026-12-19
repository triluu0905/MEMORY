# Tiêu chí nghiệm thu: thùng rác

Trạng thái: đã code giai đoạn 1 (2026-12-08). Xem cột Trạng thái; mục "chưa" chưa được kiểm. Nguồn hành vi: `PRODUCT.md`, cột "Mục" trỏ tới số mục ở đó.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Chuyển vào, khôi phục, xóa vĩnh viễn, dọn tự động | R1 | Mất hoặc nhân đôi dữ liệu thí nghiệm |
| Kiểm tra phía máy chủ, gộp xung đột, quyền | R1 | Mất dữ liệu, rò rỉ giữa business |
| Trang Thùng rác, bộ lọc, hộp xác nhận | R2 | Luồng chính của tính năng |
| Chữ, bố cục, bản tiếng Anh | R3 | Hiển thị |

## Tiêu chí nghiệm thu

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| T1 | 1 | Xóa mẫu, quy trình, sơ đồ, bước thì mục vào `project.trash` và rời khỏi mảng gốc trong cùng một lần lưu | `tests/trash.mjs` | [đạt] test đơn vị; xóa mẫu trên app thật vào thùng rác và lưu lên máy chủ |
| T2 | 2 | Mục trong thùng rác không hiện ở tìm kiếm, xuất PDF/Excel/CSV, đếm mẫu, tác vụ và hạn | `tests/trash.mjs`, kiểm tay | [một phần] 2026-12-17 thử tay trên CSDL thật: tìm kiếm không thấy mẫu đã xóa, bản xem trước xuất ghi 0 mẫu, thẻ Lưu trữ đếm 1 mẫu (không tính mẫu trong thùng rác). Chưa thử tay tác vụ và hạn |
| T3 | 3 | Quy trình còn mẫu vẫn không xóa được | Test chạy lại không đổi | [đạt] mã chặn xóa quy trình còn mẫu không đổi |
| T4 | 4, 21 | Tệp đính kèm giữ nguyên khi vào thùng rác; chỉ xóa khi xóa vĩnh viễn hoặc quá hạn, sau khi lưu thành công | Test API, kiểm tay | [một phần] `fileIds` có test; chưa thử xóa tệp trên máy chủ từ đầu đến cuối |
| T5 | 5 | Dự án đủ 200 mục thì không xóa thêm, hiện lý do và đường tới Thùng rác, không tự bỏ mục cũ | Test đơn vị, kiểm tay | [một phần] test đơn vị đạt; chưa xem thông báo đầy trên giao diện |
| T6 | 6 đến 9 | Trang Thùng rác có lọc dự án và loại, hiện đủ thông tin, mục mới trên cùng, trạng thái trống | Kiểm tay | [đạt] kiểm tay desktop và 860 px, có lọc, trạng thái trống chưa chụp |
| T7 | 11, 15 | Khôi phục đúng dự án và vị trí; khôi phục bước trả lại số liệu từng mẫu; mẫu mới sau khi xóa nhận bước trống | `tests/trash.mjs` | [đạt] test đơn vị; khôi phục mẫu trên app thật, lưu đúng. 2026-12-17: bước thêm sau khi xóa và mẫu tạo sau khi xóa bước nhận `skip: true` theo D-62 (`tests/trash.mjs`) |
| T8 | 13 | Chặn khôi phục khi dự án đã lưu trữ, khi quy trình cha còn trong thùng rác, và nêu lý do | `tests/trash.mjs`, kiểm tay | [đạt] 2026-12-17 thử tay: dự án ở Lưu trữ thì khôi phục báo "Dự án đang ở Lưu trữ. Khôi phục dự án trước"; đưa dự án ra thì khôi phục được |
| T9 | 14 | Mã mẫu trùng: hỏi đổi mã, không ghi đè mẫu đang có | `tests/trash.mjs` | [đạt] 2026-12-17 thử tay: hộp "Mã mẫu mới" hiện, mẫu về đúng chỗ với mã mới và giữ dữ liệu, máy chủ lưu đúng. Thông báo sau khôi phục giờ ghi mã mới |
| T10 | 12, 16 | Người chỉ xem không thấy mục; người phụ trách mất quyền bị gỡ khi khôi phục | `tests/project-access.mjs` mở rộng | [một phần] 2026-12-17: thu hồi quyền gỡ người đó khỏi bước nằm trong thùng rác (`tests/project-owners.mjs`); khôi phục gỡ người đã rời không gian làm việc (giao diện, chưa thử tay). Người chỉ xem: chưa kiểm |
| T11 | 22 | Hai người: một xóa, một sửa cùng mẫu thì báo xung đột, không ghi đè im lặng | `tests/project-merge.mjs` mở rộng | [chưa] |
| T12 | 17 | Hoàn tác ngay sau khi xóa đưa mục về và gỡ khỏi thùng rác; một mục không nằm ở cả hai nơi | `tests/trash.mjs` | [đạt] test đơn vị; hoàn tác trên app thật đưa mẫu về và gỡ khỏi thùng rác |
| T13 | 1 | Lịch sử mẫu: xóa ghi `deleted`, khôi phục ghi `created` | `tests/sample-history.mjs` mở rộng | [đạt] `tests/trash-api.mjs`: vào thùng rác ghi `deleted`, khôi phục ghi `created` |
| T14 | 1 | Chuyển vào thùng rác không tạo thông báo "details" sai | `tests/project-changes` hiện có hoặc ca mới | [đạt] 2026-12-17: `changedParts` bỏ qua khóa `trash` (`tests/trash.mjs`) |
| T15 | 5 | Máy chủ từ chối `kind` lạ, `deletedAt` không phải số, hơn 200 mục, sơ đồ hỏng trong thùng rác | `tests/integration.mjs` | [đạt] `tests/trash.mjs` và `tests/trash-api.mjs` (PUT sai bị 400) |
| T16 | Non-goals | Xóa mẫu rồi dọn vĩnh viễn không đổi số dòng của `chemicals` | Test API | [chưa] |
| T17 | 18, 19 | Xóa vĩnh viễn và Dọn sạch: chỉ chủ dự án thấy nút; có hộp xác nhận nêu tên mục hoặc số mục | Kiểm tay | [một phần] nút chỉ hiện cho chủ (paOwns); hộp xác nhận có mã, chưa thử tay |
| T18 | 20 | Dọn tự động theo giờ máy chủ: máy lệch giờ không xóa sớm; không có header `Date` thì không dọn; tối đa 50 mục mỗi lần | Test đơn vị | [đạt] giờ máy chủ qua `serverNow`; dọn thật trên app thật (mục 35 ngày bị xóa); không có giờ máy chủ thì không dọn; tối đa 50 có test |
| T19 | 23, 24 | Business bị khóa: xem được, không khôi phục, thấy lý do; admin hệ thống không đọc được | `tests/business-access.mjs` mở rộng | [chưa] |
| T20 | 13 | Action thùng rác bị `archive-guard` chặn trong dự án lưu trữ | Test đơn vị | [không áp dụng] trang Thùng rác không thuộc route dự án nên guard không chạm tới; khôi phục vào dự án lưu trữ bị chặn bởi `restoreEntry` |
| T21 | 25 | Mọi chuỗi có bản Việt và Anh đúng glossary; `tests/i18n-terms.mjs` và `i18n-coverage` qua | `npm run test:unit` | [đạt] `npm run test:unit` 122/122; chuỗi Việt và Anh đã thêm vào `language-map.json` |
| T22 | 6 đến 9 | Giao diện dùng lại class của `app.html`; chụp màn hình desktop và điện thoại 860 px; bàn phím tới được mọi nút; chữ dài không tràn | Kiểm tay theo [[UI Delivery Checklist]] | [một phần] đã chụp desktop và 860 px; chưa kiểm bàn phím |

## Chưa kiểm được lúc viết

- Tên trường nối mẫu với quy trình (cần cho T8) và tên quyền "chủ dự án" (cần cho T10, T17): xác định khi code.
- Chưa chạy ứng dụng với dữ liệu thật để thử các ca trên.
