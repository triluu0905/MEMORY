# Trường tự tạo theo bước

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27). Đã có hộp thoại trường, ô nhập trong bảng, "Theo mẫu", Output, tệp xuất, dán từ Excel, dán mẫu, lịch sử mẫu và bản tiếng Anh. Kế hoạch: `TECH.md`. Nguồn: chủ dự án (chat 2026-12-27). Mở rộng: tab Thí nghiệm, tab Quy trình, `sample-view`, `paste-grid`, `trash`.

## Tóm tắt

Người dùng tự thêm trường số kèm đơn vị vào quy trình, ví dụ "Điện áp (V)". Tạo một lần, mọi bước và mọi mẫu đều có ô để điền (D-88; trước đó mỗi bước có trường riêng). Mỗi trường là một cột trong bảng Thí nghiệm.

## Câu hỏi

Chủ dự án đã chọn ngày 2026-12-27:

| # | Câu hỏi | Quyết định |
|---|---|---|
| D1 | Trường hiện ở đâu | Mỗi trường một cột |
| D2 | Ai thêm, sửa, ẩn | Ai sửa được dự án |
| D3 | Dùng lại thế nào | Chép từ quy trình khác trong dự án (D-88); nhân bản quy trình mang trường theo |
| D4 | Kiểu trường bản đầu | Chỉ số kèm đơn vị |

Chủ dự án duyệt cả bốn đề xuất ngày 2026-12-27:

| # | Câu hỏi | Đề xuất | Quyết định |
|---|---|---|---|
| Q1 | Bảng dùng chung một hàng tiêu đề cho mọi bước, còn mỗi bước có trường khác nhau. Hiện cột nào? | Hiện cột của mọi bước đang mở. Bước không có trường đó thì ô nền xám, không nhập được. Thu gọn bước thì cột chỉ của bước đó biến mất | Đồng ý |
| Q2 | Hai bước có trường cùng tên và cùng đơn vị | Chung một cột | Đồng ý |
| Q3 | Người dùng gõ chữ vào ô số, ví dụ `<0,5` hoặc `không đo` | Giữ nguyên chữ đã gõ, báo "Không phải số", không tính vào trung bình | Đồng ý |
| Q4 | Đổi đơn vị khi trường đã có số | Không cho đổi, vì 12 V sẽ thành 12 kV. Người dùng tạo trường mới | Đồng ý |

## Phạm vi

Trong phạm vi:
- Thêm, đổi tên, ẩn, hiện lại, xóa trường cho mọi bước của quy trình cùng lúc.
- Kéo thả để đổi thứ tự trường.
- Chép trường từ quy trình khác trong cùng dự án.
- Nhập giá trị ở kiểu "Đầy đủ"; xem ở "Tóm tắt", "Theo mẫu" và tab Output.
- Xuất CSV, XLSX, báo cáo; dán từ Excel; lịch sử mẫu.
- Tiếng Việt và tiếng Anh.

Ngoài phạm vi:
- Gõ nhanh bằng mã, ví dụ `[mã mẫu] pd: 08`.
- Trường chữ, danh sách chọn, có/không, ngày.
- Công thức tính, giá trị bắt buộc, khoảng cho phép.
- Danh sách trường chung của lab; chép trường giữa hai dự án.
- Kéo cột ngay trên bảng; tự thiết kế bố cục.
- Chuyển mục "Tùy chỉnh" cũ trong Kết quả thành trường. Mục đó giữ nguyên.

## Thay đổi dữ liệu

Lớp JSON, trong `projects.data`. Không thêm bảng PostgreSQL.

```mermaid
erDiagram
  PROCESS_STEP ||--o{ STEP_FIELD : "fields, có thứ tự (mới)"
  PROCESS_STEP ||--o{ TRIAL_STEP : "cùng vị trí"
  TRIAL_STEP ||--o{ FIELD_VALUE : "values (mới)"
  STEP_FIELD ||--o{ FIELD_VALUE : "fieldId"

  STEP_FIELD {
    string id "không đổi khi đổi tên"
    string name
    string unit "có thể trống"
    bool hidden "thiếu nghĩa là đang dùng"
  }
  FIELD_VALUE {
    string fieldId
    string v "đúng chữ người dùng gõ"
  }
```

Dữ liệu cũ không cần chuyển đổi: bước không có `fields` là bước không có trường tự tạo.

## Vai trò và quyền

| Hành động | Chủ dự án, quản trị lab | Người được cấp quyền sửa | Chỉ xem |
|---|---|---|---|
| Xem trường và giá trị | Có | Có | Có |
| Nhập giá trị | Có | Có | Không |
| Thêm, đổi tên, đổi thứ tự, chép trường | Có | Có | Không |
| Ẩn, hiện lại, xóa trường | Có | Có | Không |
| Xuất tệp có trường | Có | Có | Như quyền xuất hiện nay |

## Trạng thái của trường

```mermaid
stateDiagram-v2
  [*] --> Dang_dung: thêm hoặc chép
  Dang_dung --> Da_an: Ẩn
  Da_an --> Dang_dung: Hiện lại
  Dang_dung --> [*]: Xóa
  Da_an --> [*]: Xóa
```

| Chuyển | Điều kiện |
|---|---|
| Thêm hoặc chép | Bước chưa đủ số trường tối đa và tên chưa trùng trong bước |
| Ẩn, Hiện lại | Luôn được. Giá trị giữ nguyên |
| Xóa | Chỉ khi không lần thử nào có giá trị ở trường đó. Có giá trị thì chỉ có nút Ẩn |

Trạng thái được lưu (`hidden`). "Có giá trị" được tính khi mở hộp thoại, không lưu.

## Màn hình

### 1. Bảng Thí nghiệm, kiểu "Đầy đủ"

Cột trường nằm giữa "Kết quả" và "Hình ảnh". Nút `Thêm, sửa` ở dòng "Trường của mọi bước" trong khung "Tùy chỉnh", ngay dưới phần chọn cột. Ô xám chỉ còn ở dự án cũ có trường chưa đủ mọi bước.

```text
| Mã mẫu | … | Kết quả   | Điện áp (V) | Độ nhớt (cP) | Hình ảnh | Ghi chú |
| ▾ Bước 1 · Điện phân   1/2 mẫu thử   [+]                                |
| A1     | … | m1 2,04 g | [ 12      ] | ░░░░░░░░░░░░ |          |         |
| A2     | … |           | [         ] | ░░░░░░░░░░░░ |          |         |
| ▾ Bước 2 · Đo          0/1 mẫu thử   [+]                                |
| B1     | … |           | ░░░░░░░░░░░ | [ <0,5     ] |          |         |
                                         Không phải số
```

| Trạng thái | Người dùng thấy |
|---|---|
| Trống | Không bước nào có trường: không có cột mới, bảng như hiện nay |
| Có dữ liệu | Ô nhập ngay trong bảng, không mở hộp thoại |
| Lỗi | Chữ không phải số: dòng "Không phải số" dưới ô, giá trị vẫn được lưu |
| Chỉ xem | Không có dòng "Trường của mọi bước" và nút `Trường`; ô là chữ, không nhập được |

### 2. Hộp thoại "Trường của mọi bước"

Mở từ "Tùy chỉnh" → `Thêm, sửa` ở bảng Thí nghiệm, hoặc từ nút `Trường` ở cuối danh sách bước trong tab Quy trình. Mỗi thay đổi áp dụng cho mọi bước của quy trình đang chọn.

```text
Trường của mọi bước                                   [x]
 ⠿ [Điện áp        ]  [V   ]  2 giá trị        [Ẩn]
 ⠿ [Lưu lượng      ]  [mL/min]  chưa có        [Xóa]
    Mới có ở 1/3 bước
 [+ Thêm trường]   [Đưa đủ vào mọi bước]   [Chép từ quy trình khác ▾]
 Đã ẩn (1)
    Dòng điện (A)   5 giá trị              [Hiện lại]
                                               [Xong]
```

| Trạng thái | Người dùng thấy |
|---|---|
| Trống | "Chưa có trường nào. Trường thêm ở đây có ở mọi bước." và nút Thêm; nút Chép khi quy trình khác có trường |
| Có dữ liệu | Danh sách theo thứ tự cột; đơn vị bị khóa khi trường đã có giá trị |
| Trường cũ chưa đủ mọi bước | Dòng "Mới có ở 1/3 bước" và nút "Đưa đủ vào mọi bước" |
| Lỗi | Tên trống, trùng tên hoặc quá giới hạn: báo ngay dưới dòng đó, dòng đó chưa được lưu |
| Chỉ xem | Không mở được |

## Ví dụ

Lab có quy trình "Mạ điện" gồm bước 1 Điện phân và bước 2 Đo. Lan có quyền sửa dự án. Lan mở "Tùy chỉnh", bấm `Thêm, sửa`, thêm "Điện áp", đơn vị "V". Cột "Điện áp (V)" hiện ra, mọi mẫu ở cả hai bước có ô trống. Ở bước 1, Lan gõ 12 và 15.

Lan thêm bước 3. Bước này có sẵn ô "Điện áp (V)", chưa có số.

Tuần sau lab không đo điện áp nữa. Lan bấm Ẩn. Cột biến mất ở mọi bước. Lan bấm Hiện lại thì 12 và 15 trở về.

---

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Thêm trường | Mọi bước của quy trình có trường đó; mọi mẫu có ô trống, kể cả mẫu thêm sau. Một bước không nhận được thì không bước nào thay đổi |
| R1a | Thêm hoặc nhập bước mới | Bước mới nhận các trường đang hiện ở mọi bước |
| R1b | Trường cũ chưa đủ mọi bước | Không tự sửa. "Đưa đủ vào mọi bước" thêm vào bước còn thiếu và hiện lại ở bước đang ẩn; giá trị cũ giữ nguyên. Báo số trường không đưa được vì trùng tên hoặc bước đã đủ 20 |
| R2 | Dựng cột | Theo Q1 và Q2. Thứ tự: theo bước, rồi theo thứ tự trường trong bước. Cột chung đứng ở vị trí của bước đầu tiên có nó |
| R3 | So tên trường | Không phân biệt hoa thường, bỏ dấu cách thừa. Trong một bước không có hai trường trùng tên, kể cả trường đã ẩn |
| R4 | Nhập số | Nhận dấu phẩy hoặc dấu chấm thập phân, số âm và số 0. Lưu đúng chữ đã gõ (Q3) |
| R5 | Đổi tên | Giá trị giữ nguyên; tên mới hiện ở mọi nơi |
| R6 | Đổi đơn vị | Chỉ khi chưa có giá trị (Q4) |
| R7 | Đổi thứ tự | Kéo tay nắm trong hộp thoại, hoặc dùng phím mũi tên khi tay nắm đang được chọn. Thứ tự đổi ở mọi bước |
| R8 | Ẩn | Trường không hiện ở bảng, Output, tệp xuất và danh sách dán. Lịch sử mẫu vẫn giữ |
| R9 | Chép từ quy trình khác | Chép tên và đơn vị của mọi trường đang dùng vào mọi bước, không chép giá trị. Bỏ qua trường trùng tên và báo số trường đã bỏ qua. Sau khi chép, hai trường độc lập |
| R10 | Nhân bản quy trình | Bản sao có cùng trường, kể cả trường đã ẩn, không có giá trị |
| R11 | Dán mẫu đã sao chép | Giá trị đi theo khi bước đích có trường cùng tên và cùng đơn vị. Giá trị còn lại không dán và thông báo nêu số lượng |
| R12 | Lần thử đã Xong | Khóa ô như các ô khác. Vẫn được thêm hoặc ẩn trường của bước |
| R13 | Hoàn tác | Mỗi lần thêm, sửa, ẩn, xóa, chép, đổi thứ tự và nhập giá trị là một bước trong danh sách hoàn tác chung (D-71) |
| R14 | Thanh Tùy chỉnh | Thêm một nút "Trường riêng" bật hoặc tắt mọi cột trường cùng lúc |
| R15 | "Tóm tắt" | Giữ các cột trường, chỉ đọc |
| R16 | "Theo mẫu" | Mỗi cột trường đứng sau Kết quả, trước Ghi chú. Dòng tổng và trung bình theo quy tắc R7, R8 của `sample-view` |
| R17 | Output, CSV, XLSX, báo cáo | Có trường đang dùng, ghi tên kèm đơn vị. Trong CSV và XLSX mỗi trường một cột, đứng sau các cột có sẵn |
| R18 | Dán từ Excel | Trường đang dùng của bước đích có trong danh sách ghép cột và được đoán theo tiêu đề. Ô trống không xóa giá trị (R9 của `paste-grid`). Dán không tự tạo trường |
| R19 | Lịch sử mẫu | Ghi tên trường, giá trị cũ và mới. Thêm hoặc ẩn trường ghi một dòng ở Hoạt động của dự án |
| R20 | Ngôn ngữ | Tên trường và đơn vị là chữ của người dùng, không dịch. Mọi chữ khác có tiếng Việt và tiếng Anh |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Người chỉ xem | Gửi yêu cầu sửa trường ngoài giao diện | Máy chủ trả 403, không lưu gì |
| Người được cấp quyền sửa | Bị thu quyền khi hộp thoại đang mở | Lần lưu sau bị từ chối và có thông báo |
| Chủ dự án và một người khác | Cùng sửa một dự án | Người lưu sau nhận 409 như hiện nay (FR-PA-14); không ghi đè số của người trước |
| Mẫu không có ở bước (`skip`) | Thêm trường | Không hiện ô. Đem mẫu sang bước thì có ô |
| Mẫu bị bỏ khỏi bước | Trường có giá trị ở mẫu đó | Vẫn tính là có giá trị, nên trường không xóa được |
| Bước bị xóa | Khôi phục từ Thùng rác | Trường và giá trị trở lại đủ |
| Mẫu nằm trong Thùng rác | Có giá trị ở trường | Vẫn tính là có giá trị, nên trường không xóa được |
| Dự án lưu trữ | Mở hộp thoại hoặc nhập giá trị | Hỏi khôi phục dự án trước, như thao tác sửa khác |
| Dự án cũ chưa có trường | Mở bảng | Không có gì thay đổi và không phát sinh lần lưu |
| Trường mất định nghĩa mà giá trị còn | Mở bảng | Không hiện cột; giá trị không bị xóa |
| Đổi thứ tự bước | Lưu | Trường và giá trị đi theo bước |
| Màn hình 375 px | Mở bảng | Cuộn ngang, cột Mã mẫu đứng yên. Hộp thoại không tràn ngang, tay nắm và nút ít nhất 44 px |

### Giới hạn

| Mục | Giá trị |
|---|---|
| Trường mỗi bước, tính cả trường đã ẩn | 20 |
| Tên trường | 1 đến 60 ký tự |
| Đơn vị | 0 đến 20 ký tự |
| Giá trị | Tối đa 40 ký tự |
