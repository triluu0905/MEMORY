# Bảng thí nghiệm: kiểu "Theo mẫu" (chỉ đọc)

Trạng thái: đã duyệt, thu phạm vi ngày 2026-12-25, chưa viết mã. Nguồn: chủ dự án gửi ảnh bảng tổng hợp aspirin để tham khảo giao diện ("chỉ giao diện, không thêm trường"). Mở rộng: tab Thí nghiệm, D-61, D-62.

## Tóm tắt

Thêm chế độ xem thứ ba cho tab Thí nghiệm: nhóm theo mã mẫu, mỗi bước là một dòng, mỗi thông số là một cột. Chỉ đọc. Lấy đúng dữ liệu đang có, không thêm trường, không đổi cấu trúc thí nghiệm.

## Câu hỏi mở

| # | Câu hỏi | Quyết định của chủ dự án (2026-12-25) |
|---|---|---|
| Q1 | Mẫu chỉ làm ở một số bước | Chỉ hiện bước mẫu có làm |
| Q2 | Lựa chọn kiểu bảng lưu cho ai | Mỗi người, từng dự án, trong trình duyệt |
| Q3 | Dòng tổng của mẫu lấy số nào | Số ghi ở bước sau cùng có ghi; không cộng dồn |
| Q4 | Hai chất cùng vai trò (H₂SO₄, H₃PO₄) | Mỗi tên chất một cột |
| Q5 | Mẫu nào vào dòng trung bình | Mẫu có ở bước cuối, bước đó đã xong và đã có hiệu suất |

## Phạm vi

Trong phạm vi:
- Nút chế độ "Theo mẫu" cạnh "Đầy đủ" và "Tóm tắt".
- Dòng tổng của mẫu, thu gọn hoặc mở.
- Dòng trung bình.
- Tiếng Việt và tiếng Anh.

Ngoài phạm vi:
- Sửa ô, thêm mẫu, đánh dấu hoàn thành trong chế độ này.
- Trường mới, công thức hiệu suất, thanh công thức. Hiệu suất hiện đúng số đã ghi.
- Dán từ Excel, xuất tệp theo bố cục này.
- Người dùng tự thiết kế kiểu bảng.

## Dữ liệu và quyền

Không đổi dữ liệu dự án. Chỉ lưu lựa chọn kiểu bảng trong trình duyệt. Ai xem được dự án thì dùng được chế độ này; không ai sửa được gì trong đó.

## Trạng thái

```mermaid
stateDiagram-v2
  [*] --> Chua_xong: mẫu có ở bước
  Chua_xong --> Xong: đánh dấu ở chế độ Đầy đủ
  Xong --> Chua_xong: bỏ đánh dấu ở chế độ Đầy đủ
```

Chế độ này chỉ hiện trạng thái. Dòng tổng hiện "số bước đã xong / số bước mẫu có", tính ra khi vẽ.

## Màn hình

Có dữ liệu:

```text
[Đầy đủ] [Tóm tắt] [Theo mẫu*]
| Mẫu / bước        | Trạng thái | Ngày  | Acid sal. (g) | … | Sau PƯ (g) | Hiệu suất (%) | Ghi chú |
| ▾ S1              | 3/3 xong   | 13/10 | 2,00          |   | 2,04       | 78,19         |         |
|   1 Acetyl hóa    | xong       | 13/10 | 2,00          |   | ·          | ·             | …       |
|   2 Kết tinh, lọc | xong       | 13/10 | ·             |   | ·          | ·             | …       |
|   3 Kết tinh lại  | xong       | 14/10 | ·             |   | 2,04       | 78,19         | …       |
| Trung bình S1, S2 |            |       | 2,00          |   | 1,95       | 74,74         | S3 chưa tính |
```

Trống: "Quy trình này chưa có mẫu." kèm gợi ý chuyển sang "Đầy đủ" để thêm mẫu.

Lỗi: chế độ này không ghi dữ liệu nên không có lỗi nhập. Giá trị không phải số hiện nguyên văn và không vào trung bình.

## Ví dụ

Người dùng ghi số của S1, S2, S3 ở "Đầy đủ" như hiện nay, gồm hiệu suất 78,19 và 71,29. Chuyển sang "Theo mẫu": thấy ba nhóm, trung bình 74,74, ghi "S3 chưa tính". Muốn sửa thì chuyển về "Đầy đủ".

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Mở chế độ | Hiện mẫu của quy trình đang chọn; dưới mỗi mẫu chỉ có bước mẫu đó làm |
| R2 | Dựng cột | Thứ tự: mẫu/bước, trạng thái, ngày, hóa chất, nồng độ, điều kiện, kết quả, ghi chú. Chỉ có cột mà ít nhất một lần thử đang hiện có giá trị |
| R3 | Cùng tên chất, không phân biệt hoa thường | Chung một cột |
| R4 | Cột cùng đơn vị | Đơn vị ở dòng đơn vị |
| R5 | Cột khác đơn vị | Mỗi ô hiện kèm đơn vị; không quy đổi; không tính trung bình |
| R6 | Lần thử không có giá trị ở cột | Hiện `·` |
| R7 | Dòng tổng | Ngày lấy của bước đầu mẫu có. Hóa chất, kết quả, ghi chú lấy số ở bước sau cùng có ghi. Điều kiện để trống |
| R8 | Trung bình | Theo Q5; cột số cùng đơn vị; làm tròn 2 chữ số; ghi rõ mẫu chưa tính |
| R9 | Đổi chế độ, mở lại dự án | Nhớ theo người dùng và dự án trên trình duyệt đó |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Người chỉ xem hoặc dự án lưu trữ | Mở chế độ | Xem được, không hỏi khôi phục |
| Mẫu được đem sang bước 2 | Mở bảng | Bước 1 và 2 chung một nhóm |
| Mẫu chỉ có ở bước 2 | Mở bảng | Nhóm một dòng, tiến độ tính trên 1 |
| Dán vùng Excel khi đang ở chế độ này | Dán | Không có gì thay đổi |
| Màn hình 375px | Cuộn ngang | Cột mẫu/bước đứng yên |

Bảng phải dùng được ở 30 mẫu, 5 bước, 20 cột.
