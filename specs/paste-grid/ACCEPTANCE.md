# Tiêu chí nghiệm thu: dán Excel ghép cột

Trạng thái: chưa code (nháp 2). Nguồn hành vi: `PRODUCT.md`, cột "Quy tắc" trỏ tới mã R.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Áp dụng thay đổi, tạo mẫu, Hoàn tác | R1 | Ghi đè nhiều mẫu cùng lúc, đi qua lưu và gộp workspace |
| Tách lưới, tách số và đơn vị, đoán cột, mã trùng | R2 | Sai một ô là sai số liệu thí nghiệm |
| Hộp xem trước, báo cáo bỏ qua | R2 | Người dùng quyết định dựa trên đó |
| Lưu cách ghép, chữ, bố cục, bản tiếng Anh | R3 | Tiện ích và hiển thị |

## Tiêu chí

| ID | Quy tắc | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| P1 | R1, R2 | Dán một ô đơn không bị chặn; có tab hoặc nhiều dòng thì mở hộp xem trước | Test đơn vị, kiểm tay | [chưa] |
| P2 | R3, R4 | Tự đoán đúng với tiêu đề tiếng Việt, tiếng Anh, có và không có dấu; không có tiêu đề thì đoán theo kiểu giá trị; không chắc thì Bỏ qua | Test đơn vị với bảng của chủ dự án | [chưa] |
| P3 | R5 | Cách ghép đã lưu được chọn sẵn khi khóa tiêu đề khớp, vẫn sửa được | Kiểm tay | [chưa] |
| P4 | R6 | Chế độ một dòng một mẫu: dòng k vào mẫu thứ k đúng thứ tự hiển thị | Test đơn vị, kiểm tay | [chưa] |
| P5 | R7, R8 | Chế độ một lần thử: nhiều dòng thành nhiều hóa chất; cột theo cả lần thử lấy giá trị đầu không trống; nhiều giá trị khác nhau thì báo; Ghi chú nối bằng "; " | Test đơn vị | [chưa] |
| P6 | R9 | Ô trống không xóa dữ liệu | Test đơn vị | [chưa] |
| P7 | R10, R11 | `10ml`, `2,5 g`, `28.5ML`, `0.1M`, `60 độ`, `30p` tách đúng; `abc`, `qua đêm` bỏ qua và báo; đơn vị lạ giữ giá trị cũ | Test đơn vị | [chưa] |
| P8 | R12 | Tên khớp danh mục thì gắn liên kết; không khớp là chữ tự do và báo; danh mục không đổi | Test đơn vị, kiểm tay | [chưa] |
| P9 | R13 | Hoàn tác trả mọi ô về cũ và xóa mẫu mới, một lần bấm | Test đơn vị, kiểm tay | [chưa] |
| P10 | R14 | Mã trùng mẫu khác hoặc trùng trong lần dán bị bỏ qua và báo | Test đơn vị | [chưa] |
| P11 | R15 | Bước đã Xong bị bỏ qua và báo; ô thường bị ghi đè | Test đơn vị, kiểm tay | [chưa] |
| P12 | R16 | Dòng thừa: hộp hỏi đúng số mẫu mới và mã dự kiến; ba nút hoạt động đúng | Kiểm tay | [chưa] |
| P13 | R17 | Dự án lưu trữ hỏi khôi phục; từ chối thì không dán | Kiểm tay | [chưa] |
| P14 | R18 | Nhật ký hoạt động có đúng một dòng cho cả lần dán | Kiểm tay | [chưa] |
| P15 | R20 | Hiệu suất dán như có, làm tròn 2 chữ số, không tự tính | Test đơn vị | [chưa] |
| P16 | R21 | Lưu, dùng lại, ghi đè và xóa cách ghép; dữ liệu hỏng thì tự đoán lại không lỗi | Test đơn vị, kiểm tay | [chưa] |
| P17 | Biên | Người chỉ xem không mở được hộp | Kiểm tay | [chưa] |
| P18 | Biên | Vượt 200 dòng, 20 cột, 20 hóa chất, 100 mẫu mới: báo giới hạn, nút Dán tắt | Test đơn vị | [chưa] |
| P19 | Biên | Hai người cùng dán: lưu và gộp không mất dữ liệu ngoài ô trùng | Test gộp dự án, kiểm tay | [chưa] |
| P20 | Biên | Dán Excel không kích hoạt dán mẫu; Ctrl+C trên hàng rồi Ctrl+V dán mẫu vẫn như cũ | Kiểm tay | [chưa] |
| P21 | Biên | Dán Biểu đồ không đổi hành vi sau khi tách phần dùng chung | Test hiện có, kiểm tay | [chưa] |
| P22 | Biên | Bố cục hộp xem trước ở desktop và 860 px, bảng cuộn ngang, nút không bị cắt | Chụp màn hình hai độ rộng | [chưa] |
| P23 | Biên | Tìm kiếm, xuất dữ liệu, đếm mẫu và tác vụ thấy ngay giá trị dán và mẫu mới | Kiểm tay | [chưa] |
| P24 | Ví dụ | Khối "24/03 - 25/03 - Mẫu 1" trong ảnh của chủ dự án dán ra đúng như phần Ví dụ trong `PRODUCT.md` | Kiểm tay bằng dữ liệu thật | [chưa] |

## Test cần có

- `tests/paste-grid.mjs`: tách lưới (CRLF, ngoặc kép chứa tab và xuống dòng, dòng trống cuối), đoán cột, tách số và đơn vị, bí danh đơn vị, khớp danh mục, mã trùng, giới hạn, kế hoạch với dòng thừa, hai bố cục, giá trị khác nhau trong một lần thử, ô trống.
- Thêm vào `test:unit` trong `package.json`. Không cần test API vì máy chủ không đổi.

## Cổng

Giai đoạn: thiết kế. Q4 đến Q10 đã chọn đề xuất (2026-12-12). Còn duyệt cuối `PRODUCT.md` trước khi code. Sau khi code: `npm run typecheck`, `npm run test:unit`, các test DB hiện có trên container thử, kiểm tay P9, P12, P17, P19, P20, P22, P24.
