# Dán từ Excel vào bảng mẫu: ghép cột

Trạng thái: đã duyệt (ghép cột, Q1 đến Q10) và đã code 2026-12-12, chưa commit. Nguồn: chủ dự án hỏi trong chat 2026-12-12, đưa ảnh bảng thực tế của phòng thí nghiệm và yêu cầu hỗ trợ nhiều kiểu bảng ("ghép cột"). Thay bản nháp 1 (cột cố định). Mở rộng: bảng mẫu của dự án (`src/workspace/project.ts`), dán mẫu (`sample-clip.ts`), dán Excel của Biểu đồ (`chart.ts`). Chưa có code.

## Tóm tắt

Người dùng copy một vùng trong Excel hoặc Google Sheets rồi dán vào bảng mẫu. App hiện hộp xem trước với một danh sách chọn trên đầu mỗi cột ("cột này là Hóa chất, Định lượng, pH, ..."), tự đoán theo tiêu đề và kiểu dữ liệu, người dùng sửa được. Sau khi bấm Dán, dữ liệu vào đúng ô, một lần Hoàn tác khôi phục tất cả. Cách ghép lưu được để lần sau chỉ cần xác nhận.

## Câu hỏi mở

| # | Câu hỏi | Đề xuất | Quyết định của chủ dự án |
|---|---|---|---|
| Q1 | Cột nhận dán | Cả bảy nhóm trường ở mục "Trường đích", gồm Điều kiện và Kết quả | Theo yêu cầu 2026-12-12 |
| Q2 | Dòng thừa so với số mẫu hiện có (chế độ mỗi dòng một mẫu) | Hỏi rồi tạo mẫu mới | Đã chọn (nháp 1) |
| Q3 | Ô đích đã có dữ liệu, bước đã Xong | Ghi đè ô thường, bỏ qua bước đã Xong | Đã chọn (nháp 1) |
| Q4 | Lưu cách ghép ở đâu | Theo từng người dùng, trong trình duyệt. Không đổi schema. Mất khi đổi máy | Đã chọn: đề xuất (2026-12-12) |
| Q5 | Bố cục giai đoạn 1 | Hai kiểu: một dòng một mẫu; một lần thử gồm nhiều dòng hóa chất. Bảng có dòng ngăn nhiều lần thử để giai đoạn 2 | Đã chọn: đề xuất (2026-12-12) |
| Q6 | Cột có nhiều giá trị khác nhau trong cùng một lần thử (ví dụ nhiệt độ 60 độ rồi 4 độ) | Lấy giá trị đầu và báo. Riêng Ghi chú nối các giá trị bằng "; " | Đã chọn: đề xuất (2026-12-12) |
| Q7 | Ô trống khi dán | Không bao giờ xóa dữ liệu. Chế độ một lần thử: trống ở dòng dưới của cột nhiều dòng gộp được hiểu là giá trị của cả khối | Đã chọn: đề xuất (2026-12-12) |
| Q8 | Luôn hiện hộp xem trước | Có, kể cả khi đã lưu cách ghép (người dùng nhấn Enter xác nhận) | Đã chọn: đề xuất (2026-12-12) |
| Q9 | Giá trị không đọc được (ví dụ thời gian "Qua đêm") | Bỏ qua ô và báo, không tự đưa sang Ghi chú | Đã chọn: đề xuất (2026-12-12) |
| Q10 | Hiệu suất | Dán đúng như cột có; không tự tính. Làm tròn 2 chữ số thập phân | Đã chọn: đề xuất (2026-12-12) |

## Phạm vi

Trong phạm vi:
- Dán vùng nhiều ô vào nhóm bước đang mở, chế độ xem đầy đủ.
- Hộp xem trước với ghép cột, tự đoán, lưu và dùng lại cách ghép.
- Hai bố cục: "Mỗi dòng một mẫu" và "Một lần thử, mỗi dòng một hóa chất".
- Báo cáo bỏ qua và Hoàn tác một lần.

Ngoài phạm vi:
- Tự tách nhiều lần thử từ dòng ngăn có ngày (giai đoạn 2). Giai đoạn 1 dán từng khối.
- Cột Quy trình mẫu, Hình ảnh, tích Xong, ghim.
- Chế độ xem tóm tắt.
- Màu, công thức, định dạng ô. App chỉ nhận chữ.
- Dán một ô đơn: vẫn là dán chữ thường.
- Chia sẻ cách ghép giữa nhiều người dùng.

## Trường đích

| Nhóm | Trường |
|---|---|
| Mẫu | Mã mẫu |
| Hóa chất (theo từng hóa chất) | Tên, Lượng, Đơn vị, Lượng kèm đơn vị (`10ml`), Nồng độ kèm đơn vị (`0.1M`) |
| Điều kiện (theo cả lần thử) | pH, Nhiệt độ, Thời gian, Tốc độ khuấy, Độ ẩm, Áp suất |
| Kết quả (theo cả lần thử) | Khối lượng ban đầu, Khối lượng sau, Hiệu suất |
| Ghi chú | Ghi chú |
| Trường riêng (theo cả lần thử) | Các trường đang dùng của bước đích (R18 của `step-fields`). Đoán khi tiêu đề trùng tên, và trùng đơn vị nếu tiêu đề có ghi đơn vị. Chữ dài hơn 40 ký tự bị bỏ qua và báo |
| Không dán | Bỏ qua |

## Thay đổi dữ liệu

Không đổi dữ liệu workspace và máy chủ. Dán ghi vào cùng trường như nhập tay (`sample.code`, `step.chems[k]`, `step.cond`, `step.res`, `step.note`). Cách ghép đã lưu nằm trong bộ nhớ trình duyệt của người dùng (Q4), không vào workspace.

```mermaid
erDiagram
  PASTE_TEMPLATE {
    string name
    string layout
    string headerKey
    string[] columns
    bool skipHeader
  }
```

`PASTE_TEMPLATE` chỉ ở trình duyệt, không có trong ERD của workspace.

## Vai trò và quyền

| Hành động | Chủ / sửa | Chỉ xem | Dự án lưu trữ |
|---|---|---|---|
| Dán vào ô có sẵn | Có | Không | Hỏi khôi phục dự án rồi dán |
| Tạo mẫu mới qua dán | Có | Không | Hỏi khôi phục dự án rồi dán |
| Hoàn tác lần dán | Có | Không | Như quy tắc hoàn tác hiện có |
| Lưu, xóa cách ghép | Có | Có (chỉ trên máy mình) | Có |

## Trạng thái

Hộp xem trước không lưu. Cách ghép đã lưu có tên và dùng lại, không có trạng thái.

```mermaid
stateDiagram-v2
  [*] --> Xem_truoc: dán nhiều ô
  Xem_truoc --> Xem_truoc: đổi bố cục hoặc cột
  Xem_truoc --> Da_dan: bấm Dán
  Xem_truoc --> [*]: Hủy
  Da_dan --> [*]: Hoàn tác
```

| Chuyển | Điều kiện |
|---|---|
| Vào Xem_truoc | Clipboard có tab hoặc xuống dòng và ô đang chọn thuộc nhóm bước mở (R1) |
| Xem_truoc sang Da_dan | Có ít nhất một cột được ghép vào trường thật |
| Da_dan về trước | Hoàn tác khôi phục ô cũ và xóa mẫu mới (R13) |

## Màn hình

Hộp xem trước (một hộp thoại). Hàng trên cùng là danh sách chọn cho từng cột Excel:

```
Dán từ Excel                                              [x]
Bố cục: (•) Một lần thử, mỗi dòng một hóa chất  ( ) Mỗi dòng một mẫu
Cách ghép: [Phòng thí nghiệm A ▾]   [ ] Dòng đầu là tiêu đề
 ┌────────────┬────────────┬───────────┬──────────┬──────────┐
 │ [Hóa chất▾]│[Lượng+ĐV ▾]│[Nồng độ ▾]│ [pH ▾]   │[Bỏ qua ▾]│
 ├────────────┼────────────┼───────────┼──────────┼──────────┤
 │ Nước       │ 28.5ml     │           │ 10       │          │
 │ HCl        │ 150ml      │ 0.1M      │          │          │
 │ ...        │            │           │          │          │
 └────────────┴────────────┴───────────┴──────────┴──────────┘
 Ghi vào: Mẫu A2 · Bước 2     Bỏ qua 2 ô (xem lý do)
 [ ] Lưu cách ghép này với tên [____________]
                                   [Hủy]  [Dán]
```

| Trạng thái | Điều người dùng thấy |
|---|---|
| Trống | Không cột nào ghép được: "Chưa ghép cột nào. Chọn trường cho ít nhất một cột", nút Dán tắt |
| Đủ | Mọi cột đã ghép, xem trước đúng ý. Dán xong: ô nhận dữ liệu nháy nền, thanh "Đã dán vào 1 lần thử" kèm Hoàn tác |
| Có ô bỏ qua | Dòng "Bỏ qua N ô" mở danh sách lý do (bước đã Xong, mã trùng, đơn vị lạ, giá trị không đọc được, hóa chất ngoài danh mục, nhiều giá trị khác nhau) |
| Dư dòng (mỗi dòng một mẫu) | Dòng "Dán 8 dòng, nhóm có 5 mẫu. Tạo thêm 3 mẫu mới?" kèm mã dự kiến; nút Tạo và dán, Chỉ dán 5 dòng, Hủy |
| Lỗi giới hạn | Vượt giới hạn: thông báo giới hạn, nút Dán tắt |

Chế độ xem tóm tắt: dán bị bỏ qua, gợi ý "Chuyển sang xem đầy đủ để dán". Người chỉ xem: không mở hộp.

## Ví dụ

Chủ phòng thí nghiệm copy khối "24/03 - 25/03 - Mẫu 1" trong Excel của họ (cột Hóa chất, Định lượng, Nồng độ, pH, Nhiệt độ, Thời gian, Hình ảnh, Nhận xét, Khối lượng ban đầu, Khối lượng sau, Hiệu suất, Ghi chú). Họ bấm vào ô hóa chất đầu của mẫu A2 ở bước 2 rồi dán. Hộp xem trước tự đoán theo tiêu đề: Hình ảnh thành Bỏ qua, Nhận xét thành Ghi chú, Định lượng thành Lượng kèm đơn vị. Cột Nhiệt độ có hai giá trị khác nhau (60 độ và 4 độ), nên app lấy 60 và báo (Q6). Thời gian "Qua đêm" ở dòng dưới không đọc được nên bị bỏ qua và báo (Q9). Họ tích Lưu với tên "Bảng của tôi", bấm Dán. A2 có 8 hóa chất và pH 10, thời gian, khối lượng, hiệu suất. Lần sau dán khối khác có tiêu đề giống, hộp tự chọn "Bảng của tôi", họ chỉ nhấn Enter.

---

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Clipboard có tab hoặc xuống dòng (sau khi cắt dòng trống cuối) và ô đang chọn nằm trong nhóm bước mở | Chặn dán mặc định, mở hộp xem trước |
| R2 | Clipboard chỉ có một ô | Không can thiệp |
| R3 | Dòng đầu trùng một cách ghép đã lưu hoặc trùng tên trường (vi, en) | Tự bật "Dòng đầu là tiêu đề" |
| R4 | Mỗi cột chưa ghép | Đoán trường theo tiêu đề đã chuẩn hóa (bỏ dấu, hoa thường, bỏ đơn vị trong ngoặc); không có tiêu đề thì đoán theo kiểu giá trị (`10ml` là Lượng kèm đơn vị, `0.1M` là Nồng độ kèm đơn vị). Đoán không chắc thì để Bỏ qua |
| R5 | Cách ghép đã lưu khớp khóa tiêu đề | Chọn sẵn cách ghép đó. Người dùng vẫn sửa được từng cột trước khi Dán (Q8) |
| R6 | Bố cục "Mỗi dòng một mẫu" | Dòng k vào mẫu thứ k của nhóm bước, tính từ mẫu đang chọn, theo thứ tự hiển thị. Mỗi dòng có tối đa một hóa chất |
| R7 | Bố cục "Một lần thử" | Cả vùng dán thuộc một lần thử, là bước của mẫu chứa ô đang chọn. Mỗi dòng là một hóa chất của lần thử đó, thêm ô hóa chất nếu thiếu |
| R8 | Cột theo cả lần thử (Điều kiện, Kết quả, Ghi chú) trong bố cục "Một lần thử" | Lấy giá trị đầu không trống của cột. Nhiều giá trị khác nhau: dùng giá trị đầu và báo (Ghi chú nối bằng "; ") |
| R9 | Ô trống | Không bao giờ xóa dữ liệu hiện có (Q7) |
| R10 | Lượng kèm đơn vị (`10ml`, `2.5 g`) | Tách số và đơn vị. Dấu phẩy thập phân đổi thành chấm khi chỉ có một dấu phẩy. Số không đọc được: bỏ qua ô và báo |
| R11 | Đơn vị | Khớp không phân biệt hoa thường và qua bảng bí danh (`ml` là mL, `độ` là °C, `p` là phút, `h` là giờ). Không khớp: giữ giá trị cũ và báo |
| R12 | Tên hóa chất | Khớp danh mục không phân biệt hoa thường và dấu cách thừa: gắn liên kết danh mục. Không khớp: chữ tự do và báo. Không tạo hay sửa danh mục |
| R13 | Hoàn tác | Một lần khôi phục mọi thay đổi và xóa mẫu mới của lần dán |
| R14 | Mã mẫu | Bỏ qua và báo nếu trùng mã mẫu khác trong workspace hoặc trùng ở dòng khác của lần dán |
| R15 | Bước của mẫu đích đã Xong | Bỏ qua ô hóa chất, điều kiện, kết quả, ghi chú của mẫu đó, báo lý do. Mã mẫu không khóa theo bước |
| R16 | Dòng thừa (chế độ một dòng một mẫu) | Hỏi. Đồng ý: tạo mẫu mới theo quy trình hiện chọn, mã lấy từ cột Mã mẫu hoặc tự sinh. Từ chối: chỉ dán phần đủ dòng |
| R17 | Dự án lưu trữ | Như dán mẫu: hỏi khôi phục dự án trước, từ chối thì không dán |
| R18 | Nhật ký hoạt động | Một dòng cho cả lần dán |
| R19 | Giá trị không đọc được (thời gian "Qua đêm", ...) | Bỏ qua và báo (Q9) |
| R20 | Hiệu suất | Dán như có, làm tròn 2 chữ số thập phân. Không tự tính từ khối lượng (Q10) |
| R21 | Lưu cách ghép | Lưu tên, bố cục, khóa tiêu đề và danh sách trường theo cột. Tên trùng thì hỏi ghi đè |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Người chỉ xem | Dán | Không mở hộp |
| Hai người sửa cùng dự án | Cả hai dán | Gộp ba chiều theo dự án hiện có; ô trùng thì lần lưu sau thắng, như nhập tay |
| Mẫu bị xóa trong lúc hộp đang mở | Bấm Dán | Bỏ qua dòng của mẫu đó và báo |
| Cách ghép đã lưu | Cột Excel nhiều hơn hoặc ít hơn | Không chọn sẵn; để tự đoán lại |
| Nhóm bước thu gọn | Dán | Không có ô đang chọn nên không xảy ra |
| Vượt giới hạn | Dán | Hộp báo giới hạn, nút Dán tắt |
| Nhiều quy trình | Dán | Chỉ tác động quy trình đang chọn |
| Điện thoại 860 px | Hộp xem trước | Bảng xem trước cuộn ngang, nút không bị cắt |
| Dán Excel trùng mã đã sao chép (dán mẫu) | Dán | Không kích hoạt dán mẫu vì có tab hoặc nhiều dòng |
| Ô Excel có ngoặc kép chứa xuống dòng | Dán | Giữ nguyên là một ô |
| Cách ghép lưu bị xóa dữ liệu trình duyệt | Dán | Mất cách ghép; app tự đoán lại như lần đầu |
| Mẫu đã có điều kiện hoặc kết quả | Dán trống ở cột đó | Giữ nguyên (R9) |

### Giới hạn

| Mục | Giá trị |
|---|---|
| Số dòng mỗi lần dán | 200 |
| Số cột mỗi lần dán | 20 |
| Hóa chất mỗi lần thử qua dán | 20 |
| Mẫu mới tối đa mỗi lần dán | 100 |
| Cách ghép đã lưu | 20 |
| Độ dài ghi chú, mã mẫu | Bằng giới hạn nhập tay |
