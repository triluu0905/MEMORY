# Tiêu chí nghiệm thu: kết quả phân tích

Trạng thái: viết trước khi code (Gate 3), ngày 2026-12-02. Chủ dự án đã chốt các quyết định ở mục "Quyết định" trong cuộc trao đổi cùng ngày. Tính năng không đổi schema DB.

## Quyết định

- Kết quả phân tích là kết quả bên thứ ba (hoặc máy đo) trả về sau khi đo mẫu: PDF, tệp gốc của máy đo, ảnh SEM, tệp dữ liệu phổ.
- Chỉ lưu tệp gốc (qua `/api/files`) và thông tin phép đo trong `project.analyses`. Không lưu điểm phổ, đỉnh, chồng phổ trong dữ liệu workspace. Phổ được đọc lại từ tệp khi mở.
- Giữ danh sách toàn cục, lọc, tìm kiếm, xem phổ, chồng phổ, xuất PNG và CSV đỉnh.
- Không đổi cách upload chung (kiểm tra upload S8 là việc riêng, R1, hỏi chủ dự án trước).

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Kiểm tra `analyses` phía máy chủ, liên kết mẫu và bước, gộp theo dự án | R1 | Dữ liệu hostile, mất dữ liệu khi gộp |
| Tệp đính kèm, xóa có hoàn tác, dọn tệp | R1 | Mất dữ liệu, đầy hạn mức |
| Danh sách, chi tiết, liên kết, quyền xem | R2 | Luồng chính |
| Xem phổ, so sánh, xuất PNG và CSV | R2 | Luồng chính, không ghi dữ liệu |
| Chữ, bố cục, điện thoại | R3 | Hiển thị |

## Trường hợp

| Mã | Tầng | Điều kiện | Kết quả đúng |
|---|---|---|---|
| A1 | server | `analyses` hợp lệ (loại, ngày, chữ, tệp, liên kết) | Lưu được |
| A2 | server | Khóa lạ như `data`, `peaks`, `ov` trong một kết quả | Máy chủ từ chối |
| A3 | server | Chữ quá dài, quá nhiều kết quả, tệp, liên kết | Từ chối |
| A4 | server | Id chứa ký tự lạ; `src` không thuộc `/api/files/...` | Từ chối |
| A5 | server | Liên kết trỏ mẫu không có trong dự án này, hoặc bước không thuộc mẫu đó | Từ chối |
| A6 | server | Hai người sửa hai kết quả khác dự án | Gộp, không mất dữ liệu (cơ chế gộp theo dự án có sẵn) |
| A7 | giao diện | Mở `#/analysis` | Thấy danh sách mới nhất trước, chip loại có số đếm, lọc dự án, tìm kiếm theo tên, mẫu, thiết bị, người đo |
| A8 | giao diện | Tải tệp kết quả lên, chọn dự án, mẫu, bước | Kết quả mới được tạo, mở được từ danh sách và từ nút ⚛ ở bước đó |
| A9 | giao diện | Mở kết quả có tệp .csv, .txt, .xy, .jdx hoặc .xrdml | Vẽ phổ từ tệp; đỉnh được tính khi mở và không được lưu |
| A10 | giao diện | Tệp sai định dạng hoặc quá nhiều điểm | Báo lỗi rõ, tệp vẫn tải xuống được, trang không treo |
| A11 | giao diện | Chồng phổ cùng loại, tải PNG, tải CSV đỉnh | Đúng với phổ đang hiển thị |
| A12 | giao diện | Xóa kết quả hoặc gỡ tệp | Có hoàn tác; tệp chỉ bị xóa thật khi hết khả năng hoàn tác |
| A13 | giao diện | Người xem (viewer) hoặc không có quyền sửa dự án | Chỉ xem và tải xuống, không sửa, không xóa |
| A14 | giao diện | Xóa mẫu đang có liên kết | Liên kết tới mẫu đó bị gỡ khỏi kết quả, kết quả vẫn còn |
| A15 | ngôn ngữ | Chuyển sang tiếng Anh | Mọi chữ mới có bản tiếng Anh (`tests/i18n-coverage.mjs`) |
| A16 | giao diện | Mở ở 375 px và 270 px | Không tràn ngang; nút chạm đủ 44 px |
| A17 | cấu trúc | `npm run test:unit` | Không tệp nào quá 600 dòng, không `<style>` inline, không `:root` thứ hai |

## Chưa làm trong phạm vi này

- Xem PDF ngay trong trang (PDF vẫn tải xuống).
- Kiểm tra loại tệp khi upload (S8) và sao lưu thư mục `uploads/`: việc riêng, cần chủ dự án duyệt.

## Liên kết

Nguồn hành vi: tệp clone `MEMORY-clone.html` mục "Kết quả phân tích". Hồ sơ: [[Memory Project Profile]]
