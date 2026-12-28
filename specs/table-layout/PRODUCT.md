# Tự chỉnh bố cục bảng Thí nghiệm

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27), chưa có mã. Kế hoạch: `TECH.md`. Nguồn: ý của chủ dự án (chat 2026-12-27), chưa có phòng thí nghiệm nào yêu cầu. Mở rộng: tab Thí nghiệm, `sample-view`, `step-fields`. Mở lại phần "tự thiết kế bố cục" đã loại ở D-72 và D-74. Bản bấm thử (đã xóa 2026-12-28): `ui-compare/prototype-table-layout.html`, phương án A.

## Tóm tắt

Người dùng chỉnh ngay trên bảng "Đầy đủ": thứ tự cột, cột ẩn, độ rộng, lề trong, cỡ chữ và màu nền. Bố cục chỉ đổi cách người đó nhìn bảng, không đổi số liệu. Bố cục có dạng mã để đưa cho AI sửa, và gửi được cho một người dùng khác trong MEMORY.

## Câu hỏi

Chủ dự án đã chọn ngày 2026-12-27:

| # | Câu hỏi | Quyết định |
|---|---|---|
| D1 | Chỉnh ở đâu | Ngay trên bảng; mã chỉ là dạng lưu và đưa cho AI |
| D2 | Ai thấy bố cục | Chỉ người chỉnh, lưu trong trình duyệt của họ |
| D3 | Chia sẻ | Người chỉnh gửi được cho một người dùng khác. Vẫn sao chép được mã |
| D4 | Phát hành | Một cấu hình bật hoặc tắt, mặc định tắt. Chủ dự án quyết định lúc đưa lên nhánh chính |

Chủ dự án duyệt cả năm đề xuất ngày 2026-12-27:

| # | Câu hỏi | Đề xuất | Quyết định |
|---|---|---|---|
| Q1 | Người nhận được một bản sao, hay bảng của họ đổi theo mỗi khi người gửi sửa? | Bản sao. Người nhận xem thử rồi mới chọn dùng; bảng của họ không tự đổi | Đồng ý |
| Q2 | Gửi được cho ai? | Chỉ người đang xem được chính dự án đó, vì mã có tên trường riêng của dự án. Mỗi lần gửi một người | Đồng ý |
| Q3 | Bố cục áp dụng cho một dự án hay mọi dự án? | Một dự án. Muốn dùng ở dự án khác thì lưu vào "Mẫu của tôi" rồi chọn lại | Đồng ý |
| Q4 | Người chỉ xem có được chỉnh và gửi không? | Có, vì không đụng tới số liệu | Đồng ý |
| Q5 | Ba đầu vào ở bản đầu gồm gì? | Mã bố cục của bảng đang mở, và bảng hướng dẫn mã để sao chép kèm. Ảnh thì người dùng tự đưa cho AI của họ; MEMORY không nhận ảnh và không gửi gì ra ngoài | Đồng ý |

## Phạm vi

Trong phạm vi:
- Kiểu "Đầy đủ" của tab Thí nghiệm.
- Từng cột: thứ tự, ẩn, độ rộng, căn lề, tên hiển thị.
- Cả bảng: lề trong, cỡ chữ, màu nền, màu tiêu đề, đường kẻ.
- "Mẫu của tôi", sao chép mã cho AI, dán mã, gửi cho một người.
- Tiếng Việt và tiếng Anh.

Ngoài phạm vi:
- "Tóm tắt", "Theo mẫu", Output, tệp xuất và báo cáo.
- Màu hoặc lề riêng cho từng ô, công thức, thêm cột dữ liệu mới.
- Bố cục chung cho cả lab, gửi cho nhiều người một lần, gửi ra ngoài MEMORY.
- Gọi AI từ trong MEMORY.

## Thay đổi dữ liệu

| Nơi lưu | Thay đổi | Nội dung |
|---|---|---|
| Trình duyệt, theo người dùng và dự án | Thêm bố cục đang dùng | Mã bố cục |
| Trình duyệt, theo người dùng | Thêm "Mẫu của tôi" | Danh sách tên và mã bố cục |
| PostgreSQL, `notifications.kind` | Thêm giá trị `layout_share` | Một lần gửi là một thông báo của người nhận |
| PostgreSQL, `notifications.payload` | Dạng mới cho `layout_share` | Người gửi, dự án, tên bố cục, mã, trạng thái |

Không thêm bảng. Không đổi `projects.data`. Người chưa chỉnh thấy bảng như hiện nay.

## Vai trò và quyền

| Hành động | Chủ dự án, quản trị lab | Người được cấp quyền sửa | Chỉ xem | Không xem được dự án |
|---|---|---|---|---|
| Chỉnh bố cục của mình | Có | Có | Có | Không |
| Gửi bố cục cho một người | Có | Có | Có | Không |
| Nhận và dùng bố cục | Có | Có | Có | Không |
| Đổi bố cục của người khác | Không | Không | Không | Không |

## Trạng thái

Bố cục của một người trong một dự án. "Đang dùng" được suy ra từ việc có mã đã lưu; "Đang chỉnh" không lưu.

```mermaid
stateDiagram-v2
  [*] --> Mac_dinh
  Mac_dinh --> Dang_chinh: Chỉnh bố cục
  Dang_dung --> Dang_chinh: Chỉnh bố cục
  Dang_chinh --> Dang_dung: Xong
  Dang_chinh --> Mac_dinh: Hủy, trước đó chưa có
  Dang_chinh --> Dang_dung: Hủy, trước đó đã có
  Mac_dinh --> Dang_dung: Dùng bố cục được gửi
  Dang_dung --> Mac_dinh: Về mặc định
```

Một lần gửi. Trạng thái được lưu trên máy chủ.

```mermaid
stateDiagram-v2
  [*] --> Cho: Gửi
  Cho --> Da_dung: Dùng
  Cho --> Da_bo_qua: Bỏ qua
  Da_dung --> [*]
  Da_bo_qua --> [*]
```

| Chuyển | Điều kiện |
|---|---|
| Xong | Mã hợp lệ |
| Dùng bố cục được gửi | Người nhận bấm Dùng và vẫn xem được dự án |
| Về mặc định | Luôn được. "Mẫu của tôi" giữ nguyên |
| Gửi | Người nhận đang xem được dự án |

## Màn hình

### 1. Chỉnh trên bảng

Mở bằng nút "Chỉnh bố cục" trong "Tùy chỉnh".

```text
 Đang chỉnh bố cục   [↶][↷]  [Mẫu của tôi ▾] [Mã] [Gửi]   [Hủy] [Xong]
 Cả bảng:  Lề trong [ 8 ]  Cỡ chữ [ 12 ]  Nền [■]  Tiêu đề [■]  Kẻ [Tất cả ▾]
 | Mã mẫu | ⠿ Kết quả ◂▸ | ⠿ Điện áp (V) | ⠿ Điều kiện | …
            └ Tên [Kết quả]  Rộng [180]  Căn [trái ▾]  [Ẩn]
 Cột đang ẩn: [Hình ảnh +] [Ghi chú +]
```

| Trạng thái | Người dùng thấy |
|---|---|
| Trống | Chưa chỉnh lần nào: bảng mặc định, "Mẫu của tôi" ghi "Chưa có mẫu nào." |
| Có dữ liệu | Bảng đổi ngay khi chỉnh |
| Lỗi | Trình duyệt không lưu được: "Không lưu được bố cục trên trình duyệt này." Bố cục còn đến khi tải lại trang |

Mọi vai trò thấy màn hình giống nhau.

### 2. Mã bố cục

```text
[table padding: 8, size: 12, background: #ffffff, header: #f1f5f9, lines: rows
  [row: sample_id, result, field "Điện áp (V)", condition]
  [hide: images, note]
  [result: label "Kết quả đo", width 180, align left]
]
 [Sao chép mã]  [Sao chép cho AI]            [Dùng mã này]
```

| Trạng thái | Người dùng thấy |
|---|---|
| Trống | Ô mã bị xóa hết: nút "Dùng mã này" bị khóa |
| Có dữ liệu | Mã của bố cục đang chỉnh |
| Lỗi | Số dòng và lý do, ví dụ "Dòng 1: lề trong từ 0 đến 32". Bảng giữ bố cục trước đó |

### 3. Gửi cho một người

```text
 Người gửi                               Người nhận (từ chuông thông báo)
 ┌ Gửi bố cục ───────────────┐           ┌ Lan gửi bạn bố cục "Bảng đo điện" ┐
 │ Tên  [Bảng đo điện      ] │           │ Dự án: Tổng hợp hạt nano          │
 │ Gửi cho [Tìm người…    ▾] │           │ [xem thử trên bảng của bạn]       │
 │              [Hủy] [Gửi]  │           │              [Bỏ qua] [Dùng]      │
 └───────────────────────────┘           └───────────────────────────────────┘
```

| Trạng thái | Người gửi | Người nhận |
|---|---|---|
| Trống | "Chưa có ai khác xem được dự án này." | Không có thông báo |
| Có dữ liệu | Danh sách người xem được dự án | Xem thử, chưa đổi gì cho đến khi bấm Dùng |
| Lỗi | "Chưa gửi được. Thử lại." Nội dung đã nhập còn nguyên | "Bạn không còn quyền xem dự án này." |

## Ví dụ đi hết một lượt

Dự án "Tổng hợp hạt nano" có trường riêng "Điện áp (V)". Lan mở "Chỉnh bố cục", kéo "Kết quả" lên sau "Mã mẫu", ẩn "Hình ảnh", đặt lề trong 8 rồi bấm Xong. Minh mở cùng dự án và vẫn thấy bảng mặc định.

Lan bấm "Sao chép cho AI" và nhờ AI của mình làm bảng gọn hơn. AI trả về mã có `padding: 80`. MEMORY báo lỗi ở dòng 1 và giữ bố cục cũ. Lan sửa thành 4 rồi dùng được.

Lan gửi bố cục cho Minh, đặt tên "Bảng đo điện". Minh thấy thông báo, xem thử và bấm Dùng. Hôm sau Lan đổi màu nền; bảng của Minh không đổi (Q1).

---

## Phụ lục

### Quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Cấu hình tắt | Không có nút, thông báo hay màn hình nào của tính năng; máy chủ từ chối yêu cầu gửi; bảng là bảng mặc định. Bố cục đã lưu không bị xóa và trở lại khi bật |
| R2 | Đang chỉnh | Ô số liệu tạm khóa để tránh sửa nhầm |
| R3 | Cột "Mã mẫu" | Luôn hiện, luôn đứng đầu |
| R4 | Cột không có trong `row` lẫn `hide` | Vẫn hiện, ở cuối bảng. Trường riêng tạo sau này không bị ẩn ngầm |
| R5 | Mã nhắc trường riêng mà dự án không có | Bỏ qua cột đó và báo tên cột đã bỏ qua |
| R6 | Đổi tên hiển thị | Chỉ đổi trên bảng của người đó. Rê chuột hoặc chọn cột thì thấy tên gốc. Tên tự đặt không được dịch. Trường riêng không đổi tên ở đây |
| R7 | Đang có cột ẩn | "Tùy chỉnh" ghi số cột ẩn như hiện nay |
| R8 | Lần chỉnh đầu | Bắt đầu từ các cột đang ẩn và mật độ hàng hiện tại |
| R9 | Đang dùng bố cục riêng | Bố cục thay cho các nút chọn cột và mật độ hàng trong "Tùy chỉnh". Thu phóng và vị trí quy trình giữ nguyên |
| R10 | Màu nền | Chữ tự đổi sang tối hoặc sáng để đọc được, ở cả giao diện sáng và tối. Màu của bước, ô khóa và ô xám giữ nguyên |
| R11 | Hoàn tác khi đang chỉnh | Lịch sử riêng, mất khi bấm Xong hoặc Hủy. Không vào danh sách hoàn tác chung (D-71) |
| R12 | Sao chép mã, sao chép cho AI | Chỉ có tên cột và cách trình bày, kèm bảng hướng dẫn khi đưa cho AI. Không có mã mẫu, số liệu hay tên người |
| R13 | Dán mã | Chỉ nhận các mục có trong bảng hướng dẫn. Chữ trong mã luôn hiện như chữ thường, không chạy như mã trang web |
| R14 | Chọn người nhận | Chỉ liệt kê người đang xem được dự án. Máy chủ kiểm lại quyền của cả hai người lúc gửi và lúc mở |
| R15 | Gửi lại cho cùng người, cùng dự án khi lần trước còn chờ | Lần mới thay lần cũ. Nếu người nhận đã Dùng hoặc Bỏ qua lần trước thì tạo lần gửi mới, lần cũ giữ nguyên |
| R16 | Người nhận bấm Dùng khi đã có bố cục riêng | Bố cục cũ được lưu vào "Mẫu của tôi" trước khi thay |
| R17 | Người nhận bỏ qua | Người gửi không nhận thông báo |
| R18 | Mục chưa chỉnh | Không ghi vào mã và giữ kiểu mặc định. Mở "Chỉnh bố cục" rồi bấm Xong mà không đổi gì thì bảng không đổi |
| R19 | Một người đã gửi 20 lần trong một giờ | Lần tiếp theo bị từ chối, nội dung đã nhập còn nguyên |
| R20 | Hai trường riêng có tên hiện ra giống hệt nhau | Một dòng trong mã áp dụng cho cả hai cột, hai cột đứng cạnh nhau |
| R21 | Nội dung không vừa cột hẹp | Cuộn ngang trong ô. Nút và ô nhập không bị cắt mất |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Người không xem được dự án | Bị chọn làm người nhận qua yêu cầu ngoài giao diện | Máy chủ trả 403, không tạo thông báo |
| Người nhận | Mất quyền xem dự án trước khi mở | Thấy "Bạn không còn quyền xem dự án này."; máy chủ không trả mã |
| Người chỉ xem | Chỉnh và gửi bố cục | Được. Số liệu vẫn không sửa được |
| Người được cấp quyền sửa | Đang chỉnh bố cục thì người khác lưu số liệu | Số liệu mới hiện như hiện nay, bố cục đang chỉnh không mất |
| Chủ dự án | Xóa một trường riêng có trong bố cục của người khác | Cột biến mất ở bảng của người đó, không báo lỗi |
| Một người | Mở cùng dự án ở hai thẻ trình duyệt | Lần bấm Xong sau cùng được giữ |
| Một người | Sang máy khác hoặc xóa dữ liệu trình duyệt | Về bảng mặc định. Cách giữ lại là sao chép mã |
| Mã đã lưu bị hỏng | Mở bảng | Hiện bảng mặc định và báo một lần; không chặn việc nhập số liệu |
| Dự án đã xóa | Mở thông báo gửi bố cục | "Dự án này không còn." |
| Dự án lưu trữ | Chỉnh bố cục | Được, không hỏi khôi phục, vì không sửa dự án |
| Tài khoản người gửi đã xóa | Mở thông báo | Vẫn dùng được; tên ghi "Người dùng đã xóa" |
| "Mẫu của tôi" đã đầy | Dùng bố cục được gửi | Yêu cầu xóa một mẫu trước; bố cục cũ chưa bị thay |
| Dự án có từ trước | Bật tính năng | Bảng không đổi cho đến khi người dùng tự chỉnh |
| Màn hình 375 px | Chỉnh bố cục | Đổi thứ tự bằng nút mũi tên, không cần kéo. Nút ít nhất 44 px, thanh chỉnh không tràn ngang, cột Mã mẫu đứng yên |

### Giới hạn

| Mục | Giá trị |
|---|---|
| Lề trong | 0 đến 32 px |
| Cỡ chữ | 10 đến 22 px |
| Độ rộng cột | 60 đến 400 px |
| Màu | Mã sáu chữ số, ví dụ `#f1f5f9` |
| Đường kẻ | Tất cả, theo hàng, không kẻ |
| Tên hiển thị, tên bố cục | 1 đến 60 ký tự |
| Mã bố cục | Tối đa 10.000 ký tự |
| "Mẫu của tôi" | 20 mẫu mỗi người, mỗi trình duyệt |
| Số lần gửi | 20 lần mỗi người trong một giờ |
