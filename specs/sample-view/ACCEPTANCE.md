# Tiêu chí nghiệm thu: kiểu bảng "Theo mẫu" (chỉ đọc)

Trạng thái: chưa code. Nguồn hành vi: `PRODUCT.md`.

Mức rủi ro: R2 cho phần dựng bảng và trung bình (sai một số là sai kết quả đọc được); R3 cho nhớ chế độ, chữ, bố cục. Không có đường ghi dữ liệu dự án.

| ID | Quy tắc | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| S1 | R9 | Đổi qua ba chế độ: dữ liệu dự án không đổi, không sinh bước hoàn tác, không lưu lên máy chủ khi chọn "Theo mẫu" | Test đơn vị, kiểm tay | [chưa] |
| S2 | R1 | Mẫu chỉ hiện bước có làm; mẫu đem sang giữ một nhóm; tiến độ đúng | Test đơn vị | [chưa] |
| S3 | R2, R3, R6 | Cột đúng thứ tự; cùng tên chất chung cột; hai chất thành hai cột | Test đơn vị | [chưa] |
| S4 | R4, R5 | `g` và `mg` trong một cột: ô hiện đơn vị, không quy đổi, không trung bình | Test đơn vị | [chưa] |
| S5 | R7 | Ví dụ aspirin: dòng tổng S1 có dung môi 4 mL (không cộng 20), ngày 13/10 | Test đơn vị | [chưa] |
| S6 | R8 | Ví dụ aspirin: trung bình hiệu suất 74,74, ghi "S3 chưa tính" | Test đơn vị | [chưa] |
| S7 | Phạm vi | Không ô nào sửa được; dán Excel, chép mẫu bằng phím không tác động | Kiểm tay | [chưa] |
| S8 | Ngôn ngữ | Mọi chữ mới có bản tiếng Anh | `npm run check:i18n` | [chưa] |
| S9 | Bố cục | Dùng được ở máy tính và 375px; 30 mẫu 5 bước cuộn mượt | Kiểm tay, chụp màn hình | [chưa] |
