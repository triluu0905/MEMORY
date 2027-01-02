# Master data hóa chất

Trạng thái: bản nháp chờ chủ dự án duyệt. Chưa có code. Quyết định build và phạm vi nằm ở `Memory Decision Log` D-36.

## Summary

Ô hóa chất trong bảng Thí nghiệm hiện là chữ tự do (`name`, `amount`, `unit`). Thêm một danh mục hóa chất (master data) để người dùng chọn nhanh, mỗi chất có công thức hóa học và tên tiếng Anh. Người dùng vẫn nhập tự do được. Danh mục có hai tầng: danh mục dùng chung do hệ thống cấp, và danh mục riêng của từng lab do admin lab thêm trong trang lab.

Figma: none provided

## Goals / Non-goals

Goals:
- Chọn hóa chất từ danh mục khi nhập lần thử, gõ để tìm theo công thức, tên hoặc từ đồng nghĩa.
- Vẫn nhập tự do khi chất không có trong danh mục.
- Admin lab thêm, sửa, ẩn chất riêng của lab trong trang lab.
- Đổi chữ "business" thành "lab" trên giao diện.

Non-goals (bản này):
- Tên tiếng Việt cho chất, cảnh báo an toàn GHS, mã vạch kho, tồn kho.
- Tự tải toàn bộ PubChem. Danh mục dùng chung chỉ khoảng 300 đến 500 chất phòng lab hay dùng.
- Đổi tên trong URL, tên bảng, tên cột, tên hàm. Chỉ đổi chữ hiển thị (xem D-36).
- Hóa chất trong workspace cá nhân tự thêm vào danh mục. Workspace cá nhân chỉ dùng danh mục chung.

## Behavior

### Dữ liệu một chất

1. Mỗi chất có: `formula` (công thức, bắt buộc), `name_en` (tên tiếng Anh, bắt buộc), `cas` (tùy chọn), `synonyms` (tùy chọn, nhiều giá trị), `source` (tùy chọn, nguồn dữ liệu).
2. Công thức lưu dạng chữ thường (`H2SO4`) và hiển thị chỉ số dưới (H₂SO₄). Tìm kiếm không phân biệt hoa thường, bỏ qua dấu cách và chỉ số dưới.
3. Một chất hiển thị là `<công thức> - <tên tiếng Anh>`, ví dụ `H₂SO₄ - Sulfuric acid`.

### Hai tầng danh mục

4. Danh mục dùng chung do hệ thống cấp và chỉ đọc với mọi người dùng. Admin hệ thống cập nhật qua migration hoặc script nạp, không có giao diện sửa trong bản này.
5. Mỗi lab có danh mục riêng. Admin lab thêm, sửa, ẩn chất trong trang lab. Thành viên thường chỉ xem và chọn.
6. Chất của lab này không hiện cho lab khác và không hiện cho workspace cá nhân. Đây là never-event "rò dữ liệu giữa các business" (profile), nên kiểm tra quyền ở server, không chỉ ở giao diện.
7. Khi chọn, gợi ý gộp hai tầng. Chất riêng của lab đứng trước nếu trùng công thức và tên với chất chung.
8. Ẩn một chất riêng của lab không làm mất tên đã ghi trong lần thử cũ (xem mục lưu trong lần thử).
9. Workspace cá nhân chỉ thấy danh mục chung.

### Chọn hoặc nhập tự do trong lần thử

10. Ô tên hóa chất trong lần thử là ô nhập có gợi ý (combobox). Gõ ít nhất 1 ký tự thì hiện tối đa 8 gợi ý. Chọn một gợi ý thì điền tên và gắn `masterId`.
11. Không chọn gợi ý mà để chữ vừa gõ thì lưu như nhập tự do, `masterId` để trống. Không có lỗi, không có bước xác nhận.
12. Lần thử lưu `name` đúng chữ đang hiển thị. Sửa hoặc xóa chất trong danh mục sau đó không đổi lần thử cũ. `masterId` chỉ dùng để gom thống kê và gợi ý, không là nguồn của tên hiển thị.
13. Dữ liệu cũ không có `masterId` vẫn hợp lệ và hiển thị như trước.
14. Xuất file (PNG, PDF, báo cáo) dùng `name` đã lưu trong lần thử.
15. Lần thử đã hoàn thành bị khóa (FR-EX-14) thì ô hóa chất cũng bị khóa, không hiện gợi ý.

### Trang lab

16. Trang lab (hiện là trang business) có mục "Hóa chất của lab" cho admin lab: danh sách chất riêng, nút thêm, sửa, ẩn. Thành viên thường thấy danh sách chỉ đọc.
17. Thêm chất yêu cầu công thức và tên tiếng Anh. Trùng công thức và tên trong cùng lab thì báo lỗi rõ ràng.
18. Lab bị khóa (suspended) cho đọc nhưng không cho thêm, sửa, ẩn. Hiện lý do như các nội dung lab khác.
19. Admin hệ thống không xem được nội dung danh mục riêng của lab, nhất quán với D-3.

### Đổi tên business thành lab

20. Mọi chữ hiển thị "business" và "doanh nghiệp" đổi thành "lab" (tiếng Anh "lab", tiếng Việt "lab" hoặc "phòng lab", chọn một và dùng nhất quán). Gồm trang lab, tạo lab, trang admin, email mời, thông báo lỗi và `language-map.json`.
21. URL `/<slug>`, tên bảng, tên cột, tên hàm, tên file và route API giữ nguyên. Đổi những thứ này là R1 (schema, đường dẫn đã gửi trong email) và nằm ngoài bản này.

### Nhập và xuất CSV (chủ dự án yêu cầu 2027-01-02)

22. Xuất CSV: ai xem được danh sách đều xuất được. File gồm các chất riêng của lab đang hiện (không gồm chất đã ẩn), cột `Formula`, `English name`, `CAS`, `Other names` (cách nhau bằng `;`), mã hóa UTF-8.
23. Nhập CSV: chỉ admin, lab không bị khóa. Dấu ngăn `,`, `;` hoặc tab. Hỏi xác nhận trước khi thêm. Chất đã có trong lab bị bỏ qua, không ghi đè. Dòng lỗi được báo kèm số dòng, các dòng khác vẫn được thêm.

## Rủi ro và cấp

| Phần | Cấp | Lý do |
|---|---|---|
| Bảng danh mục riêng của lab, quyền đọc ghi theo lab | R1 | Rò dữ liệu giữa lab |
| Trường `masterId` trong lần thử, lưu workspace | R1 | Khu vực lưu workspace |
| Combobox, trang lab | R2 | Luồng chính |
| Đổi chữ business thành lab | R3 | Chữ hiển thị |

## Language

Mọi chữ mới có tiếng Việt và tiếng Anh trong `app/src/language-map.json`. `tests/i18n-coverage.mjs` phải pass. Tên hóa chất tiếng Anh giữ nguyên ở cả hai chế độ ngôn ngữ.

## Open questions

- Danh mục dùng chung lấy từ ChEBI (CC BY 4.0, phải ghi nguồn) và đối chiếu PubChem. Giấy phép chưa kiểm tra lại trên trang chính thức. Cần kiểm tra trước khi nạp dữ liệu.
- Chữ hiển thị tiếng Việt: "lab" hay "phòng lab".
- Có cho thành viên thường đề xuất chất mới để admin lab duyệt không. Bản này: không.

## Links

Parent: [[Memory Project Profile]]
Related: [[Memory Functional Requirements]], [[Memory Decision Log]]
