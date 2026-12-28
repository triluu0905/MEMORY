# Danh mục dùng chung của lab

Trạng thái: chủ dự án đã duyệt Q1 đến Q7 theo đề xuất (chat 2026-12-28: "Duyệt cả bảy"); R4 sửa cùng ngày theo T1 ("Duyệt theo đề xuất"). Chưa viết mã. Nguồn: chủ dự án (chat 2026-12-28). Mở rộng: `step-fields`, `analysis-results`, `chemical-master`, trang lab trong `business-workspaces`.

## Tóm tắt

Quản trị lab khai báo một lần ba thứ cả lab dùng chung: trường của bước, loại phân tích, thông tin đầu báo cáo. Người trong lab chọn từ danh mục thay vì tự gõ, nên tên và đơn vị không lệch nhau giữa các dự án.

## Câu hỏi đã chốt

| # | Câu hỏi | Đề xuất | Chủ dự án |
|---|---|---|---|
| Q1 | Đặt ở đâu | Một mục "Danh mục của lab" trên trang lab, cạnh danh sách hóa chất | Đồng ý |
| Q2 | Ai sửa | Chỉ quản trị lab. Thành viên xem | Đồng ý |
| Q3 | Có còn được tự gõ trường ngoài danh mục không | Còn. Danh mục chỉ gợi ý | Đồng ý |
| Q4 | Sửa hoặc xóa trong danh mục có đổi dự án đang có không | Không. Dự án giữ bản đã chép | Đồng ý |
| Q5 | Loại phân tích có sẵn | Lab thêm loại riêng và ẩn được loại có sẵn, trừ "Khác" | Đồng ý |
| Q6 | Có biểu trưng lab trong bản đầu không | Chưa. Tải ảnh lên cần thêm phần kiểm tệp (S8, còn mở) | Đồng ý |
| Q7 | Không gian cá nhân | Không có danh mục, dùng như hiện nay | Đồng ý |

## Phạm vi

Trong phạm vi:
- Danh sách trường của lab: tên và đơn vị. Thêm, sửa, xóa.
- Gợi ý trường của lab trong hộp thoại "Trường" của bước.
- Loại phân tích riêng của lab, và ẩn loại có sẵn.
- Tên lab, đơn vị chủ quản, địa chỉ ở đầu báo cáo.
- Tiếng Việt và tiếng Anh.

Ngoài phạm vi:
- Biểu trưng, người ký mặc định, mẫu báo cáo mặc định.
- Quy trình mẫu, quy tắc mã mẫu, hóa chất chi tiết, đơn vị và điều kiện thí nghiệm.
- Nhập danh mục từ Excel; đưa trường của dự án ngược lên danh mục.
- Tự đổi tên trường đã có trong dự án theo danh mục.

## Thay đổi dữ liệu

Hai phần mới trong PostgreSQL, đều thuộc một lab. Dữ liệu dự án không đổi hình dạng.

```mermaid
erDiagram
  ORGANIZATION ||--o{ LAB_CATALOG_ITEM : "có (bảng mới)"
  ORGANIZATION {
    string report_name "mới, có thể trống"
    string report_parent "mới, đơn vị chủ quản"
    string report_address "mới"
  }
  LAB_CATALOG_ITEM {
    string kind "field hoặc analysis_type"
    string name
    string unit "chỉ dùng cho field"
    bool hidden "chỉ dùng cho loại có sẵn bị ẩn"
  }
```

## Vai trò và quyền

| Hành động | Quản trị lab | Thành viên lab | Chủ không gian cá nhân | Lab bị tạm khóa |
|---|---|---|---|---|
| Xem danh mục | có | có | không có danh mục | có |
| Thêm, sửa, xóa mục | có | không | không | không |
| Ẩn, hiện loại có sẵn | có | không | không | không |
| Sửa thông tin đầu báo cáo | có | không | không | không |

Quyền thêm trường vào bước giữ như `step-fields`: ai sửa được dự án.

## Trạng thái

Chỉ loại phân tích có sẵn có trạng thái, được lưu.

```mermaid
stateDiagram-v2
  [*] --> Hiện
  Hiện --> Ẩn : quản trị lab ẩn
  Ẩn --> Hiện : quản trị lab hiện lại
```

| Chuyển | Điều kiện |
|---|---|
| Hiện sang Ẩn | Quản trị lab, lab đang hoạt động, loại đó không phải "Khác" |
| Ẩn sang Hiện | Quản trị lab, lab đang hoạt động |

## Màn hình

Trang lab, quản trị thấy. Thành viên thấy cùng bảng, không có nút.

```text
Danh mục của lab
  Trường của bước                                  [+ Thêm]
    Tên              Đơn vị
    Điện áp          V          [Sửa] [Xóa]
    Mật độ dòng      mA/cm²     [Sửa] [Xóa]
  Loại phân tích                                   [+ Thêm]
    XRD (có sẵn)                [Ẩn]
    HPLC                        [Xóa]
  Đầu báo cáo
    Tên lab          [______________]
    Đơn vị chủ quản  [______________]
    Địa chỉ          [______________]              [Lưu]
```

| Trạng thái | Hiển thị |
|---|---|
| Trống | "Chưa có trường nào. Thêm trường cả lab hay đo." Loại phân tích vẫn hiện 10 loại có sẵn |
| Lỗi | Trùng tên và đơn vị: "Trường này đã có." Mất mạng: giữ chữ đang gõ, báo "Chưa lưu được" |

Hộp thoại "Trường" của bước, thêm phần gợi ý:

```text
Thêm trường
  Từ danh mục của lab:  (Điện áp · V)  (Mật độ dòng · mA/cm²)
  Tên    [__________]    Đơn vị  [_____]          [Thêm]
```

Trống: không hiện dòng "Từ danh mục của lab". Lỗi tải danh mục: ẩn dòng gợi ý, vẫn tự gõ được.

Đầu báo cáo:

```text
  ĐẠI HỌC MẪU                    (đơn vị chủ quản)
  Phòng thí nghiệm Vật liệu      (tên lab)      Ngày lập 28/12/2026
  12 đường Ví Dụ                 (địa chỉ)
```

Trống: dùng "Mã phòng lab" trong hồ sơ người dùng như hiện nay. Lỗi tải: dùng cùng cách đó và báo một dòng ở cột tùy chọn.

## Ví dụ

1. Chị Lan, quản trị lab, thêm trường "Điện áp (V)" và loại phân tích "HPLC", điền tên lab.
2. Anh Minh mở bước "Điện phân", bấm "Trường", chọn "Điện áp · V". Cột hiện trong bảng Thí nghiệm.
3. Anh thêm kết quả phân tích, chọn "HPLC".
4. Anh xuất báo cáo, đầu trang ghi tên lab chị Lan đã điền.
5. Sau đó chị đổi trường trong danh mục thành "Điện thế (V)". Dự án của anh Minh vẫn ghi "Điện áp".

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Chọn trường từ danh mục | Chép tên và đơn vị thành trường mới của bước, không giữ liên kết |
| R2 | Bước đã có trường trùng tên | Không gợi ý trường đó |
| R3 | Sửa hoặc xóa mục trong danh mục | Dự án, mẫu, tệp đã xuất không đổi |
| R4 | Ghi kết quả phân tích mới hoặc đổi loại | Giao diện chỉ cho chọn loại có sẵn đang hiện, loại của lab hoặc "Khác". Máy chủ chỉ kiểm dạng chữ (sửa 2026-12-28, T1 trong [TECH.md](TECH.md)) |
| R5 | Lưu dự án có kết quả mang loại đã ẩn hoặc đã xóa từ trước | Nhận, giữ nguyên chữ |
| R6 | Lab có tên trên báo cáo | Đầu và chân báo cáo dùng tên đó, thay cho "Mã phòng lab" của người xuất |
| R7 | Dự án thuộc lab | Danh mục lấy theo lab của không gian chứa dự án, không theo lab khác của người dùng |
| R8 | So trùng tên và đơn vị | Theo đúng cách `step-fields` đang so |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Thành viên gọi thẳng máy chủ để sửa danh mục | gửi yêu cầu | Từ chối, không đổi gì |
| Người ngoài lab | xin xem danh mục | Trả lời như không tồn tại |
| Lab bị tạm khóa | quản trị mở trang lab | Xem được, không có nút sửa |
| Hai quản trị cùng thêm một trường | người sau lưu | Báo "Trường này đã có" |
| Người dùng ở hai lab | mở dự án của lab B | Chỉ thấy danh mục lab B |
| Chủ không gian cá nhân | mở hộp thoại "Trường" và ô loại phân tích | Như hiện nay |
| Dự án đã lưu trữ | xuất báo cáo | Dùng tên lab hiện tại |
| Điện thoại rộng 320px | mở mục danh mục | Bảng xếp dọc, không tràn ngang |
| Dữ liệu cũ | lab chưa khai báo gì | Không đổi gì so với trước |

### Giới hạn

| Mục | Giá trị |
|---|---|
| Trường trong danh mục mỗi lab | 100 |
| Tên trường, đơn vị | 1 đến 60 ký tự, 0 đến 20 ký tự |
| Loại phân tích riêng mỗi lab | 30 |
| Tên loại phân tích | 1 đến 30 ký tự, không trùng loại có sẵn |
| Tên lab, đơn vị chủ quản, địa chỉ | 120, 120, 200 ký tự |
