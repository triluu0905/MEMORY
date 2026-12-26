# Tiêu chí nghiệm thu: mỗi dự án một dòng

Trạng thái: viết 2026-12-24, trước khi có mã. K1 đến K12 đạt 2026-12-24 trên PostgreSQL 14.25 và 16.16. K13 đến K27 đạt cùng ngày ở lớp L1 và L2. K28, K29 đạt 2026-12-25 trên bản sao dữ liệu thật; K30, K31 cũng đạt. Phần L3 của K15, K16, K19, K22, K26, K30, K31 do Claude thao tác trong trình duyệt trên bản sao, theo yêu cầu của chủ sản phẩm; chủ sản phẩm chưa tự xem. K32 đến K35 đạt cùng ngày trên dữ liệu thật. K36 chưa kiểm, K37 mới đạt một phần. Kế hoạch: `TECH.md`. Mức R1 cho mọi mục.

Lớp kiểm: L1 là kiểm thử thuần, L2 là trên cơ sở dữ liệu thử, L3 là chủ sản phẩm kiểm tay trong trình duyệt. L2 chạy trên cả PostgreSQL 14 và 16. Kết quả ghi `đạt`, `không đạt` hoặc `chưa kiểm`, kèm ngày và cách kiểm.

## Bước 2: tách và ghép

| ID | Tiêu chí | Lớp | Kết quả |
|---|---|---|---|
| K1 | Tách rồi ghép ra đúng tài liệu ban đầu: dự án lồng 3 cấp, thứ tự anh em, thùng rác, sơ đồ, kết quả phân tích, chữ có dấu, số lẻ | L1, L2 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K2 | Tài liệu rỗng, thiếu `projects`, thiếu `charts`, và không gian làm việc chưa có tài liệu đều chạy được | L1, L2 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K3 | Khóa lạ ở phần chung vẫn còn nguyên sau khi tách và ghép | L1 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K4 | Dự án thiếu `id` hoặc trùng `id`: lệnh dừng, nêu đúng chỗ, không đổi gì | L1, L2 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K5 | Biểu đồ thiếu hoặc trùng `id`: lệnh dừng, không đổi gì. Biểu đồ trỏ tới dự án đã xóa: vẫn tách, `project_id` trống, nêu trong báo cáo | L1, L2 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K6 | Quyền, theo dõi, yêu cầu trỏ tới dự án không có: lệnh dừng và liệt kê | L2 | đạt 2026-12-24, `split-projects.mjs` |
| K7 | Dự án không có dòng `project_state` hoặc không có chủ vẫn được tách và được nêu trong báo cáo | L2 | đạt 2026-12-24, `split-projects.mjs` |
| K8 | Lỗi cố ý ở không gian làm việc cuối: tất cả trở về như trước khi chạy | L2 | đạt 2026-12-24, `split-projects.mjs` |
| K9 | Chế độ xem trước không ghi gì; chạy tách lần hai không đổi gì | L2 | đạt 2026-12-24, `split-projects.mjs` |
| K10 | `revision` và mã băm từng dự án, từng biểu đồ giống hệt trước và sau khi tách | L2 | đạt 2026-12-24, `project-rows.mjs` và `split-projects.mjs` |
| K11 | Ghép ngược ngay sau khi tách trả lại đúng dữ liệu ban đầu | L2 | đạt 2026-12-24, `split-projects.mjs` |
| K12 | Lệnh in rõ cơ sở dữ liệu đích và dừng khi gõ sai tên | L2 | đạt 2026-12-24, `split-projects.mjs` |

## Bước 3: máy chủ đọc và lưu theo dòng

| ID | Tiêu chí | Lớp | Kết quả |
|---|---|---|---|
| K13 | `GET` trả đúng dữ liệu, `revision` và mã băm như bản cũ trên cùng bộ dữ liệu | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K14 | Sửa một dự án chỉ đổi `rev` của đúng dòng đó | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K15 | Hai người lưu cùng lúc hai dự án khác nhau: cả hai còn đủ | L2, L3 | L2 đạt 2026-12-24, `project-rows-server.mjs`; L3 đạt 2026-12-25, Claude làm thay: hai tài khoản, hai trình duyệt, tải lại còn đủ cả hai |
| K16 | Hai người sửa cùng một dự án: người sau nhận 409, không mất bản của ai | L2, L3 | L2 đạt 2026-12-24, `project-rows-server.mjs`; L3 đạt 2026-12-25, Claude làm thay: người sau thấy báo đỏ và nút Tải lại, bản của người trước còn nguyên |
| K17 | Lưu nhiều lần liên tiếp từ một thẻ đang cũ không ghi đè người khác (`tests/save-overwrite.mjs` và ca lặp trong `project-merge.mjs`) | L1, L2 | đạt 2026-12-24, `project-rows-server.mjs`, `save-overwrite.mjs`, `project-merge.mjs` |
| K18 | Một lần lưu vừa tạo cha và con, vừa dời, vừa xóa cha cũ: đúng cây, đúng thứ tự | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K19 | Chỉ đổi thứ tự anh em: thứ tự mới còn sau khi tải lại | L2, L3 | L2 đạt 2026-12-24, `project-rows-server.mjs`; L3 đạt 2026-12-25, Claude làm thay: đổi bằng menu Lên, tải lại vẫn đúng ở cả hai tài khoản |
| K20 | Hai lần dời cùng lúc không tạo được vòng lặp cha con | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K21 | Xóa dự án thì quyền, theo dõi, yêu cầu của nó mất theo; `project_changes` và `sample_history` còn. Biểu đồ của nó còn và hiện như chưa gắn; Hoàn tác thì gắn lại | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K22 | Lỗi giữa lúc lưu: không dòng nào đổi, `revision` giữ nguyên, giao diện không báo đã lưu | L1, L2, L3 | L1, L2 đạt 2026-12-24, `project-rows-server.mjs`, `save-overwrite.mjs` (giao diện báo chưa lưu được); L3 đạt 2026-12-25, Claude làm thay: báo chưa lưu được, cơ sở dữ liệu không đổi, bấm thử lại thì lưu |
| K23 | Đọc trong lúc người khác lưu liên tục không bao giờ nhận bản nửa cũ nửa mới | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K24 | Không có quyền thì bị từ chối và không bảng nào đổi. Phép kiểm này đã được thử cho thất bại một lần | L2 | đạt 2026-12-24, `project-rows-server.mjs`, `project-access.mjs`; cố ý ghi sai khi bị từ chối thì cả hai bộ đều báo lỗi |
| K25 | Trao quyền hoặc theo dõi đúng lúc dự án bị xóa: trả về như dự án không tồn tại, không phải 500 | L2 | đạt 2026-12-24, `project-rows-server.mjs` |
| K26 | Thẻ mở từ trước khi tách vẫn lưu được sau khi tách, không cần tải lại | L2, L3 | L2 đạt 2026-12-24, `project-rows-server.mjs`; L3 đạt 2026-12-25, Claude làm thay: thẻ mở từ trước khi tách lưu được, không tải lại |
| K27 | Bản máy chủ mới không khởi động khi còn tài liệu chưa tách; bản cũ không lưu được sau khi tách. Dữ liệu không đổi trong cả hai | L2 | đạt 2026-12-24, `project-rows-server.mjs` |

Ngoài ra `npm run test:db` phải đạt đủ và `npm run check` không có lỗi mới so với lần ghi ở bước 1. Tải và lưu với 300 dự án giả (2,7 MB, `scripts/measure-save.mjs`) không chậm hơn gấp đôi số gốc trong `TECH.md`, bước 1. Máy chủ từ chối gói gửi quá 5 MB (`server/http.ts`); việc tách dòng không đổi giới hạn này.

## Bước 4: diễn tập trên bản sao dữ liệu thật

| ID | Tiêu chí | Lớp | Kết quả |
|---|---|---|---|
| K28 | Bản sao lưu khôi phục được trên PostgreSQL 14, số dòng mọi bảng khớp | L2 | đạt 2026-12-25, 28 bảng khớp số dòng và nội dung, 18 tệp giống hệt |
| K29 | Tách bản sao: đối chiếu khớp mọi tài liệu, đủ dự án và biểu đồ so với xem trước | L2 | đạt 2026-12-25, 7 tài liệu, 20 dự án, 2 biểu đồ, khớp xem trước |
| K30 | Lưu vài thay đổi sau khi tách, ghép ngược, mở bằng bản cũ: thay đổi vẫn còn | L2, L3 | L2 đạt 2026-12-25: 35 lần lưu giống nhau ở hai bản; ghép ngược, mở bằng bản cũ, 98 lượt đọc giống hệt, lưu tiếp được; L3 đạt 2026-12-25, Claude làm thay: tên, thứ tự, dự án con còn nguyên trên bản cũ, lưu tiếp được |
| K31 | Mở dự án, mẫu, thùng rác, biểu đồ, lịch sử mẫu, xuất tệp: giống bản cũ | L3 | đã so bằng máy 2026-12-25: 138 màn hình, tệp JSON và Excel của 7 tài khoản, 10 tệp đính kèm, khôi phục thùng rác đều khớp; L3 đạt 2026-12-25, Claude làm thay: dự án, mẫu, lịch sử mẫu, xuất, biểu đồ giống từng điểm ảnh; thùng rác giống bằng mắt |

## Bước 5: dữ liệu thật

| ID | Tiêu chí | Lớp | Kết quả |
|---|---|---|---|
| K32 | Sao lưu mới, khôi phục khớp số dòng và mã băm tệp, chủ sản phẩm đã đọc cách quay lại và đồng ý | L2 | đạt 2026-12-25: 28 bảng và 18 tệp khớp; chủ sản phẩm đồng ý trong trò chuyện cho đúng lần chạy đó |
| K33 | Báo cáo đối chiếu khớp toàn bộ | L2 | đạt 2026-12-25: 20 dự án, 2 biểu đồ, 7 không gian làm việc |
| K34 | Số dòng các bảng khác không đổi | L2 | đạt 2026-12-25: 27 bảng khác giữ nguyên số dòng và mã băm, so trước khi mở lại máy chủ |
| K35 | Mở mọi không gian làm việc, lưu một thay đổi, tải lại vẫn còn; dữ liệu `zz-test-` đã xóa | L3 | đạt 2026-12-25, do Claude làm: mã mới đọc 7 trên 7 không gian làm việc giống bản gốc (đọc thẳng cơ sở dữ liệu, không đăng nhập tài khoản thật); tài khoản thử sửa, lưu, tải lại trong trình duyệt vẫn còn; đã xóa tài khoản thử và so lại khớp |

## Bước 6: dọn

| ID | Tiêu chí | Lớp | Kết quả |
|---|---|---|---|
| K36 | Không mã nào còn đọc `project_state` hoặc `workspaces_before_split`; máy chủ khởi động lại không tạo lại chúng | L1, L2 | chưa kiểm |
| K37 | Ghép ngược và mở bằng bản cũ vẫn chạy khi hai bảng đó đã xóa | L2 | một phần 2026-12-24: ghép ngược chạy khi hai bảng đã xóa (`split-projects.mjs`); chưa mở bằng bản cũ |

## Điều kiện chuyển sang dữ liệu thật

Đủ cả ba: K1 đến K31 đạt; khôi phục đã chứng minh (K32); chủ sản phẩm đồng ý cho đúng lần chạy đó.
