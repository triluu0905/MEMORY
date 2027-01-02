# Task và mục đích dự án: nghiệm thu

Trạng thái: đã chạy một phần 2026-12-06; ca "chưa chạy" vẫn mở. Nguồn: `PRODUCT.md` (R1 đến R12, bảng ca biên, bảng giới hạn) và `TECH.md`. Cách: U = test đơn vị, I = test tích hợp trên PostgreSQL dùng một lần (không phải DB thật), H = kiểm tay ở 1280 px và 375 px. Cột Kết quả ghi bằng chứng; chỉ ghi "qua" khi đã chạy.

## Trạng thái và quá hạn

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-01 | Bước chưa có mẫu: "Chưa bắt đầu 0/0", không bao giờ Hoàn thành | U | qua: task-status.mjs |
| AC-02 | x=0, y=6: Chưa bắt đầu. x=3, y=6: Đang làm. x=6, y=6: Hoàn thành | U | qua: task-status.mjs |
| AC-03 | Hoàn thành, thêm mẫu: về "Đang làm 6/9" không thao tác nào khác (ví dụ bước 5) | U | qua: task-status.mjs |
| AC-04 | Bỏ đánh dấu một lần thử: Hoàn thành về Đang làm; bỏ hết: về Chưa bắt đầu | U | qua: task-status.mjs |
| AC-05 | Hạn chót hôm qua, chưa xong: có cờ Quá hạn. Hôm nay: chưa Quá hạn. Hoàn thành: không cờ | U | qua: task-status.mjs |
| AC-06 | Không hạn chót: không bao giờ Quá hạn | U | qua: task-status.mjs |
| AC-07 | Trạng thái không có trong JSON lưu (không có khóa `state`, `overdue`) | U | chưa chạy |

## Giao task và quyền

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-10 | R1: tạo bước có task chưa giao; xóa bước xóa task; đổi tên hoặc thứ tự bước giữ nguyên task | U | chưa chạy |
| AC-11 | R2: giao cho 0, 1, nhiều người; người trùng bị từ chối; người không sửa được dự án bị từ chối | U, I | qua một phần: người không sửa được dự án bị từ chối (assignee-check.mjs, project-owners.mjs); trùng người chưa test riêng |
| AC-12 | R3: danh sách chọn chỉ có người sửa được dự án | H | chưa chạy: dữ liệu thử chỉ có người sửa được, chưa có người bị loại để so |
| AC-13 | Chủ dự án và admin business lưu được người nhận, hạn, ghi chú | I | qua: project-owners.mjs (admin; chủ dự án) |
| AC-14 | Người được cấp quyền sửa gửi `assigneeIds`, `due`, `taskNote` hoặc `purpose` khác: 403, không lưu | I | qua: project-owners.mjs (403) |
| AC-15 | Người xem: mọi ghi bị chặn như hiện nay | I | chưa chạy |
| AC-16 | Người được cấp quyền sửa vẫn điền kết quả và đánh dấu lần thử xong | I | chưa chạy |
| AC-17 | Một người nhận nhiều task: được | I | qua: project-owners.mjs |
| AC-18 | Dự án con: chủ dự án cha sửa được task con (thừa quyền, R8) | I | qua: project-owners.mjs |
| AC-19 | Dự án lưu trữ hoặc workspace khóa ghi: mọi ghi task bị chặn, nêu lý do | I | chưa chạy |

## Chủ dự án và mục đích

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-20 | R4: nâng người đang sửa được lên chủ, chủ cũ vẫn là chủ, hai dòng `owner` | I | qua: project-owners.mjs |
| AC-21 | R5: hạ hoặc gỡ chủ cuối cùng: từ chối, có lý do, dòng không đổi | I | qua: project-owners.mjs |
| AC-22 | R5: có hai chủ, hạ một người: được, còn một chủ | I | qua: project-owners.mjs |
| AC-23 | R6: chủ rời workspace, còn chủ khác: dự án giữ nguyên. Hết chủ: admin business tiếp quản | I | qua: project-owners.mjs |
| AC-24 | R12: admin business sửa mục đích và task mọi dự án dù không có dòng chủ | I | qua: project-owners.mjs (không có dòng chủ) |
| AC-25 | R7: chủ sửa mục đích, lưu được, có dòng Hoạt động, không lưu nội dung cũ | I | qua một phần: lưu được; dòng Hoạt động chưa kiểm |
| AC-26 | R8: dự án con có mục đích riêng, không hiện mục đích của cha | U | chưa chạy |
| AC-27 | Dự án cũ không có mục đích: hiện "Chưa ghi mục đích"; chủ thấy nút "Ghi mục đích" | H | chưa chạy |

## Thu quyền và dữ liệu

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-30 | R10: thu quyền sửa của Bình, Bình bị gỡ khỏi mọi task của dự án, An còn nguyên; có Hoạt động | I | qua: project-owners.mjs |
| AC-31 | R10: Bình còn quyền ở dự án con theo chuỗi thừa quyền: không bị gỡ ở dự án con | I | qua: project-owners.mjs |
| AC-32 | `stripAssignee` chạy lúc người khác đang lưu: thử lại, không mất chỉnh sửa của người đó | I | qua: project-owners.mjs |
| AC-33 | Dự án cũ có `ownerId`: mở lên thành `assigneeIds:[id]`, không còn `ownerId`, không mất người phụ trách | U | qua: task-status.mjs |
| AC-34 | Server đọc được dữ liệu còn `ownerId` cũ và không báo lỗi | U | qua: assignee-check.mjs |
| AC-35 | R11: nhân bản quy trình giữ người nhận và ghi chú, `due` trống | U | chưa chạy |
| AC-36 | R9: khối Task của dự án cha chỉ đếm task của chính nó | U | chưa chạy |
| AC-37 | Hai người sửa task cùng dự án: người sau thấy báo xung đột (FR-PA-14), chữ đang nhập còn | I, H | chưa chạy |

## Giới hạn

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-40 | Mục đích 2000 ký tự lưu được, 2001 bị từ chối cả client lẫn server | U, I | qua một phần: validate (task-status.mjs); phía server chưa test riêng 2001 ký tự |
| AC-41 | Ghi chú task 1000 lưu được, 1001 bị từ chối, bộ đếm đỏ, giữ nguyên chữ | U, H | qua một phần: validate; bộ đếm đỏ chưa xem |
| AC-42 | Hạn chót sai định dạng bị từ chối; ngày đã qua và để trống được lưu | U | qua: task-status.mjs |
| AC-43 | Id người nhận sai token (`../`, dài hơn 64) bị từ chối | U | qua: task-status.mjs |
| AC-44 | Dòng bước hiện tối đa 3 tên rồi "+n" | U, H | qua (U: task-status.mjs); tay chưa |

## Màn hình, điện thoại, bàn phím

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| AC-50 | Tab Quy trình: dòng bước hiện đủ ba trạng thái (đầy, trống, lỗi) như wireframe | H | chưa chạy |
| AC-51 | Tab Tổng quan: Mục đích, Chủ, Task theo thứ tự; trống và đầy đúng wireframe | H | chưa chạy |
| AC-52 | Khối Mục đích và Task nằm trong menu Tùy chỉnh, ẩn rồi hiện lại được, nhớ sau tải lại | H | chưa chạy |
| AC-53 | Nhấn một task ở Tổng quan mở bước đó ở tab Quy trình | H | chưa chạy |
| AC-54 | Tab Thí nghiệm: tiêu đề nhóm hiện người nhận cạnh số lần thử xong, không có chip trạng thái task | H | qua (tay 2026-12-06, 1280 và 375 px) |
| AC-59 | Dự án có dưới 2 người sửa được và chưa bước nào có người nhận: khối Tổng quan tên "Hạn chót và tiến độ", không bộ lọc, không cột tên, hiện hạn; dự án 2 người giữ "Phụ trách bước"; mọi chữ mới có bản tiếng Anh (i18n-coverage) | H, U | qua (tay 2026-12-07, 1280 và 375 px, không tràn ngang; i18n-coverage qua) |
| AC-60 | Tab Quy trình: dự án một người có cột "Hạn chót", nút "Đặt hạn" hoặc "Đổi hạn", gợi ý "Đặt hạn chót..."; dự án nhiều người có cột "Phụ trách và hạn", tên hoặc "Chưa giao", nút "Giao việc"; hộp thoại liệt kê người sửa được | H | qua (tay 2026-12-07, 800 px và 375 px, trang không tràn ngang) |
| AC-55 | 375 px: dòng task và ô sửa không tràn ngang, nút bấm được bằng ngón tay | H | chưa chạy: mới xem tiêu đề nhóm ở 375 px, chưa xem ô sửa |
| AC-56 | Bàn phím: Enter mở ô sửa; Tab đi hết ô; Space chọn người nhận; Esc bỏ thay đổi | H | qua một phần (tay 2026-12-06): Enter mở, Tab và Space chọn, Esc bỏ thay đổi; mũi tên không di chuyển (đã đổi spec) |
| AC-57 | Người không phải chủ: ô sửa chỉ đọc, không nút Lưu, nhấn thử thấy lý do | H | qua (tay 2026-12-06, tài khoản An) |
| AC-58 | Đổi màu bước vẫn hiện ở mọi nơi có bước; không tên lớp riêng của beta; `tests/style-fitness.mjs` qua | H, U | qua một phần: style-fitness qua; màu bước chưa nhìn |
| AC-61 | Tab Quy trình: chọn một người cho cả quy trình thì mọi bước đổi theo; đổi một bước thì ô chung ghi "Nhiều người"; ghi đè thì hỏi, Hủy giữ nguyên, hoàn tác được; bước mới nhận người chung | H, U | qua (tay 2027-01-02, 1280 px; `tests/task-status.mjs`) |
| AC-62 | Người không sửa được dự án hiện tên nhưng không chọn được; người không phải chủ chỉ đọc tên | H | qua (tay 2027-01-02) |
| AC-63 | "Việc của tôi" hiện bước được giao kể cả khi chưa có mẫu, ghi "Chưa có mẫu" | H | qua (tay 2027-01-02, tài khoản An) |

## Cổng phát hành

Cấp R2 (bước 1 đến 4 trong TECH.md): AC-01 đến AC-19, AC-25 đến AC-27, AC-33 đến AC-36, AC-40 đến AC-58 phải qua. Cấp R1 (bước 5 và 6): AC-20 đến AC-24, AC-30 đến AC-32 phải qua trên DB dùng một lần, có sao lưu DB thật và chủ app duyệt trước khi bỏ chỉ mục trên DB thật.

## Links

Parent: [[MEMORY]]
Related: [[Memory ERD]], [[Memory Decision Log]], [[Memory Functional Requirements]], [[Memory Project Profile]]
