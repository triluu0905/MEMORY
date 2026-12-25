# Tiêu chí nghiệm thu: kiểu bảng "Theo mẫu" (chỉ đọc)

Trạng thái: đã code, chưa commit; kiểm ngày 2026-12-25. Nguồn hành vi: `PRODUCT.md`.

Mức rủi ro: R2 cho phần dựng bảng và trung bình (sai một số là sai kết quả đọc được); R3 cho nhớ chế độ, chữ, bố cục. Không có đường ghi dữ liệu dự án.

| ID | Quy tắc | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| S1 | R9 | Đổi qua ba chế độ: dữ liệu dự án không đổi, không sinh bước hoàn tác, không lưu lên máy chủ khi chọn "Theo mẫu" | Test đơn vị, kiểm tay | [đạt: đổi ba chế độ rồi hoàn tác thì trả lại đúng thay đổi số liệu trước đó; chọn "Theo mẫu" không lưu lên máy chủ] |
| S2 | R1 | Mẫu chỉ hiện bước có làm; mẫu đem sang giữ một nhóm; tiến độ đúng | Test đơn vị | [đạt: test đơn vị] |
| S3 | R2, R3, R6 | Cột đúng thứ tự; cùng tên chất chung cột; hai chất thành hai cột | Test đơn vị | [đạt: test đơn vị] |
| S4 | R4, R5 | `g` và `mg` trong một cột: ô hiện đơn vị, không quy đổi, không trung bình | Test đơn vị | [đạt: test đơn vị] |
| S5 | R7 | Ví dụ aspirin: dòng tổng S1 có dung môi 4 mL (không cộng 20), ngày 13/10 | Test đơn vị | [một phần: xem trên bản thử, dữ liệu giả; test ngày và không cộng] |
| S6 | R8 | Ví dụ aspirin: trung bình hiệu suất 74,74, ghi "S3 chưa tính" | Test đơn vị | [đạt: test đơn vị, bản thử] |
| S7 | Phạm vi | Không ô nào sửa được; dán Excel, chép mẫu bằng phím không tác động | Kiểm tay | [đạt: không có ô sửa; đã sửa lỗi dán thêm mẫu, kiểm bằng sự kiện dán giả lập; "Đầy đủ" vẫn dán được] |
| S8 | Ngôn ngữ | Mọi chữ mới có bản tiếng Anh | `npm run check:i18n` | [đạt: `npm run check`] |
| S9 | Bố cục | Dùng được ở máy tính và 375px; 30 mẫu 5 bước cuộn mượt | Kiểm tay, chụp màn hình | [đạt một phần: 30 mẫu × 5 bước ở máy tính và 375px, dựng 40–99 ms; chưa đo độ mượt khi cuộn, chưa thử trên điện thoại thật] |
