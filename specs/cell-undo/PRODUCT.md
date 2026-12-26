# Hoàn tác khi sửa ô trong bảng mẫu

Đã thay thế 2026-12-24 bởi D-71 (hoàn tác và làm lại chung cho mọi thay đổi, 30 bước, `src/lib/undo-history.ts`). Nội dung dưới đây chỉ còn là lịch sử.

Trạng thái: đã duyệt và đã làm 2026-12-19. Nguồn: chủ dự án xác nhận ngày 2026-12-19 là đã gặp lỗi này: sửa một ô, bấm ra ngoài, bấm `Ctrl/⌘+Z` nhưng không lấy lại được giá trị cũ. Ngày: 2026-12-19. Mở rộng tính năng hoàn tác hiện có (tối đa 20 thao tác) và lịch sử mẫu (FR-SM-07). Tham khảo: [[Spreadsheet Fast Entry Grist Lab Samples]].

## Tóm tắt

Mỗi lần sửa một ô trong bảng mẫu thành một bước hoàn tác. Lúc đang gõ trong ô, `Ctrl/⌘+Z` vẫn xoá chữ như bình thường. Sau khi rời ô, `Ctrl/⌘+Z` trả ô về giá trị trước khi sửa. Nếu không trả lại được một cách an toàn thì app không làm gì và nói rõ lý do.

## Câu hỏi mở

| # | Câu hỏi | Đề xuất | Quyết định của chủ dự án |
|---|---|---|---|
| Q1 | Những ô nào được hoàn tác | Mọi ô trong bảng mẫu: mã mẫu, hóa chất, định lượng, nồng độ, điều kiện, kết quả, ghi chú | Đã chọn đề xuất (2026-12-19) |
| Q2 | Lần thử đã Xong, hoặc dự án đã lưu trữ | Không hoàn tác, báo lý do, không tự mở khóa | Đã chọn đề xuất (2026-12-19) |
| Q3 | Hóa chất chọn từ danh sách gợi ý | Một lần hoàn tác trả lại cả tên lẫn mã danh mục | Đã chọn đề xuất (2026-12-19) |

## Phạm vi

Trong phạm vi:
- Mỗi lần rời một ô mà giá trị đã đổi thì thêm một bước vào danh sách hoàn tác chung.
- Trước khi hoàn tác, kiểm tra ô vẫn đang giữ giá trị người dùng đã gõ.
- Thông báo kết quả hoàn tác, dùng đúng mẫu thông báo đang có.

Ngoài phạm vi:
- Làm lại (`Ctrl/⌘+Shift+Z`).
- Giữ danh sách hoàn tác sau khi tải lại trang.
- Gộp nhiều lần sửa liên tiếp thành một bước.
- Tên quy trình, tên sơ đồ, ghi chú quy trình, các ô trong hộp thoại.
- Tích "Xong" (D-31 giữ nguyên: bật tắt, không có hoàn tác).

## Thay đổi dữ liệu

Không đổi dữ liệu được lưu, không đổi ERD. Danh sách hoàn tác chỉ nằm trong bộ nhớ của trang. Mỗi lần hoàn tác là một lần sửa bình thường, nên `sample_history` sẽ ghi thêm một dòng mới. Dòng lịch sử cũ không bị xoá hay viết lại.

## Vai trò và quyền

| Vai trò | Thêm bước hoàn tác khi sửa ô | Hoàn tác |
|---|---|---|
| Người được sửa dự án | Có | Có, chỉ những ô do chính mình sửa trong trang đang mở |
| Người chỉ xem | Không (không sửa được ô) | Không |

## Trạng thái của một bước hoàn tác

Trạng thái này không được lưu. App tính ra lúc người dùng bấm hoàn tác.

```mermaid
stateDiagram-v2
  [*] --> ChoHoanTac: rời ô, giá trị đã đổi
  ChoHoanTac --> DaHoanTac: Ctrl/⌘+Z, kiểm tra đạt
  ChoHoanTac --> BiTuChoi: Ctrl/⌘+Z, kiểm tra không đạt
  ChoHoanTac --> BiDayRa: đã có thêm 20 bước mới hơn
  DaHoanTac --> [*]
  BiTuChoi --> [*]
  BiDayRa --> [*]
```

| Chuyển trạng thái | Điều kiện |
|---|---|
| Chờ hoàn tác sang Đã hoàn tác | Ô, lần thử và mẫu vẫn còn; ô vẫn giữ giá trị người dùng đã gõ; lần thử chưa Xong; dự án chưa lưu trữ |
| Chờ hoàn tác sang Bị từ chối | Không thỏa một trong các điều kiện trên (xem R4 đến R6) |
| Chờ hoàn tác sang Bị đẩy ra | Đã có thêm 20 bước hoàn tác mới hơn (R7) |

## Màn hình

Không có màn hình mới. Chỉ có thông báo nhỏ ở cuối trang (toast), giống các thao tác khác.

```
Khi rời ô (sửa xong):      [ Đã sửa Nồng độ của mẫu M-012   Hoàn tác (⌘Z)   × ]
Hoàn tác được:             [ Đã hoàn tác: sửa Nồng độ của mẫu M-012 ]
Bị từ chối:                [ Không thể hoàn tác: sửa Nồng độ của mẫu M-012. Ô đã được sửa sau đó ]
Danh sách trống:           [ Không có thao tác để hoàn tác ]
```

Người chỉ xem không bao giờ thấy các thông báo này.

## Ví dụ

1. Lan sửa nồng độ của mẫu M-012 ở bước 2 từ `0,5` thành `5`, rồi bấm Tab sang ô bên cạnh. App hiện "Đã sửa Nồng độ của mẫu M-012".
2. Lan nhận ra mình gõ sai. Con trỏ không còn ở trong ô nào, Lan bấm `⌘Z`.
3. Ô vẫn đang là `5`, lần thử chưa Xong. App trả ô về `0,5`, lưu lại, và hiện "Đã hoàn tác: sửa Nồng độ của mẫu M-012".
4. Lịch sử của mẫu M-012 có 2 dòng: Lan sửa `0,5` thành `5`, rồi Lan sửa `5` thành `0,5`.

---

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Người dùng rời một ô trong bảng mẫu và giá trị đã khác lúc bấm vào ô | Thêm một bước hoàn tác, nhãn "Đã sửa <tên trường> của mẫu <mã>" |
| R2 | Rời ô mà giá trị không đổi | Không thêm bước nào |
| R3 | Con trỏ đang ở trong một ô và người dùng bấm `Ctrl/⌘+Z` | Trình duyệt xoá chữ trong ô như hiện nay. Không đụng tới danh sách hoàn tác |
| R4 | Lúc bấm hoàn tác, ô đã có giá trị khác với giá trị người dùng đã gõ | Từ chối, báo "Ô đã được sửa sau đó" |
| R5 | Lần thử đã Xong, hoặc dự án (kể cả dự án cha) đã lưu trữ | Từ chối, báo lý do. Không mở khóa, không hỏi khôi phục |
| R6 | Mẫu, bước hoặc hóa chất đã bị xoá | Từ chối, báo "Mẫu không còn" |
| R7 | Danh sách đã có 20 bước | Bỏ bước cũ nhất, dùng chung giới hạn với các thao tác khác |
| R8 | Ô hóa chất được điền bằng một gợi ý từ danh mục | Hoàn tác trả lại cả tên cũ lẫn mã danh mục cũ |
| R9 | Hoàn tác thành công | Lưu như một lần sửa thường, `sample_history` ghi thêm một dòng |

### Tình huống biên

| Cho trước | Khi | Thì |
|---|---|---|
| Người chỉ xem mở dự án | Bấm `Ctrl/⌘+Z` | Không có gì xảy ra, vì không có bước nào của họ |
| Người khác sửa cùng ô sau Lan (sửa cùng lúc) | Lan hoàn tác | Từ chối theo R4, giữ giá trị của người kia |
| Lan bấm Xong cho lần thử sau khi sửa | Lan hoàn tác | Từ chối theo R5 |
| Dự án được lưu trữ sau khi sửa | Hoàn tác | Từ chối theo R5 |
| Mẫu đã bị xoá | Hoàn tác bước sửa ô | Từ chối theo R6. Bước "Đã xóa mẫu" vẫn nằm trong danh sách để hoàn tác riêng |
| Lan tải lại trang | Bấm `Ctrl/⌘+Z` | "Không có thao tác để hoàn tác" (danh sách đã mất) |
| Đang mở một hộp thoại | Bấm `Ctrl/⌘+Z` | Không hoàn tác, giống hiện nay |
| Màn hình điện thoại | Sửa ô rồi bấm nút Hoàn tác trên thông báo | Hoạt động như trên máy tính |
| Dữ liệu cũ trước khi có tính năng | Mở app | Không cần chuyển đổi dữ liệu |

### Giới hạn

| Mục | Giới hạn |
|---|---|
| Số bước hoàn tác | 20, dùng chung với các thao tác khác |
| Giá trị cũ giữ cho mỗi bước | Giá trị của một ô, hoặc tên và mã danh mục của ô hóa chất |
| Thời gian thông báo hiện | 5 giây, như hiện nay |
| Thời gian làm | Nửa ngày. Quá một ngày thì dừng và báo chủ dự án |
