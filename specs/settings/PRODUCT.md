# Cài đặt

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27). [Kế hoạch](TECH.md) và [nghiệm thu](ACCEPTANCE.md) đã duyệt cùng ngày.
Nguồn: chủ dự án yêu cầu trong chat 2026-12-27, chọn "Bản gọn" (ba nhóm, chưa làm xóa tài khoản). Ngày: 2026-12-27.
Mở rộng: FR-AC-04, FR-AC-05, FR-AC-08 trong `Memory Functional Requirements`.

## Tóm tắt

Hộp thoại "Cài đặt" và "Hồ sơ" được gộp thành một trang Cài đặt nằm trong khung chung của ứng dụng. Trang có ba mục, chọn ở menu bên trái: Tài khoản (gồm xuất dữ liệu cá nhân), Bảo mật, Giao diện (chủ dự án chọn trong chat 2027-01-02). Chức năng mới là đổi mật khẩu khi đang đăng nhập.

## Câu hỏi đã chốt

Xem `Memory Decision Log` D-82.

| # | Câu hỏi | Đề xuất | Chủ dự án quyết |
|---|---|---|---|
| 1 | Đổi mật khẩu có đăng xuất các thiết bị khác không? | Có. Giữ thiết bị đang dùng. | Theo đề xuất |
| 2 | Có gửi thư báo "mật khẩu vừa được đổi" không? | Có, để chủ tài khoản biết nếu người khác đổi. | Theo đề xuất |
| 3 | "Xuất dữ liệu" trên trang này xuất không gian nào? | Chỉ không gian cá nhân, ghi rõ trên nút. | Theo đề xuất |
| 4 | Ba số đếm ở "Hồ sơ" (dự án, mẫu, bước) có giữ không? | Bỏ. Không dẫn đến việc gì. | Theo đề xuất |
| 5 | Có thêm lựa chọn "Theo máy" cho sáng hoặc tối không? | Có. Đây đang là mặc định nhưng không chọn lại được. | Theo đề xuất |

## Phạm vi

Trong phạm vi:
- Trang Cài đặt thay cho hai hộp thoại "Cài đặt" và "Hồ sơ".
- Xem thư điện tử, trạng thái xác thực, gửi lại thư xác thực.
- Đổi mật khẩu.
- Chọn sáng hoặc tối ngay trên trang. Nút trên thanh trên vẫn giữ.
- Chọn nền trang: Kẻ ô (mặc định), Chấm hoặc Trơn (thêm 2026-12-28, chủ dự án yêu cầu trong chat). Lưu trong trình duyệt, áp dụng ngay, chỉ đổi vùng nội dung.
- Nền tự đặt (chủ dự án yêu cầu trong chat 2026-12-28): lựa chọn thứ tư "Tự đặt" dùng mã nền. Xem mục "Mã nền" bên dưới.
- Chọn kiểu tiêu đề thẻ (chủ dự án duyệt trong chat 2027-01-01): Dải nền (mặc định), Vạch màu, Chữ in hoa. Lưu trong trình duyệt, áp dụng ngay, cho mọi thẻ có tiêu đề. Không đổi nhãn nhóm trong hộp thoại, khung công thức ở Tính toán và báo cáo.
- Chọn cỡ chữ (chủ dự án duyệt trong chat 2027-01-01): Nhỏ 90%, Vừa 100% (mặc định), Lớn 112%, Rất lớn 125%. Xem mục "Cỡ chữ" bên dưới.

Ngoài phạm vi: xóa tài khoản, đổi thư điện tử, tùy chọn thông báo, ảnh đại diện, xác thực hai bước, thành viên và quyền, bố cục bảng, mẫu dán.

## Thay đổi dữ liệu

Từ 2027-01-02, bảng `sessions` thêm bốn trường cho danh sách thiết bị: mã phiên, tên thiết bị, lúc đăng nhập, lúc dùng gần nhất. Không bảng hay trường nào khác đổi so với `Memory ERD`. Không lưu địa chỉ IP hay vị trí.

| Việc | Dữ liệu bị tác động | Nơi lưu |
|---|---|---|
| Đổi mật khẩu | Mật khẩu của tài khoản đổi. Phiên khác và liên kết đặt lại mật khẩu còn hạn bị hủy. | Máy chủ |
| Lưu thông tin tài khoản | Tên đăng nhập, tên hiển thị, mã phòng lab, ngôn ngữ | Máy chủ |
| Chọn sáng hoặc tối | Lựa chọn giao diện | Trình duyệt, không theo tài khoản |
| Chọn nền trang | Lựa chọn nền và mã nền | Trình duyệt, không theo tài khoản |
| Chọn kiểu tiêu đề thẻ | Một trong ba kiểu | Trình duyệt, không theo tài khoản |
| Chọn cỡ chữ | Một trong bốn mức | Trình duyệt, không theo tài khoản |

## Cỡ chữ

- Áp dụng ngay, không cần Lưu, cho mọi trang sau khi đăng nhập. Mức Vừa giống hệt giao diện trước khi có lựa chọn này.
- Chỉ chữ đổi cỡ. Nút, ô và hàng tự giãn theo chữ; cột bảng giữ bề rộng, chữ dài thì xuống dòng.
- Mức Nhỏ không thu chữ xuống dưới 9.6 px; chữ vốn đã nhỏ hơn thì giữ nguyên.
- Không đổi: báo cáo (xem trước, PDF, PNG), chữ trong sơ đồ và biểu đồ, trang đăng nhập và trang chính sách, ô nhập 16 px trên điện thoại (nhỏ hơn thì điện thoại tự phóng to trang).
- Nút phóng to bảng Thí nghiệm vẫn có, nhân thêm với cỡ chữ.

## Mã nền

```text
[page color: #f8fafc, pattern: dots, line: #94a3b8, gap: 20, weight: 1, angle: 0, opacity: 100]

[page color: #f8fafc
  [tile: 24 24
    [circle: 12 12 3, color #94a3b8]
    [line: 0 0 24 24, color #cbd5e1, weight 1]
  ]
]
```

- `pattern`: `plain`, `grid`, `dots`, `lines`, `columns`, `diagonal`, `cross`, `graph`, `checker`, `triangle`, `hexagon`, `wave`, `zigzag`.
- `gap` 8 đến 64, `weight` 0.5 đến 8, `angle` 0 đến 360, `opacity` 5 đến 100. Màu viết `#rrggbb`.
- `tile`: cạnh 4 đến 200, tối đa 50 hình. `line: x1 y1 x2 y2`, `curve: x1 y1 cx cy x2 y2`, `circle: x y r`, `rect: x y rộng cao`. Hình tròn và chữ nhật được tô đặc, ghi thêm `weight` thì chỉ vẽ viền. Có `tile` thì không ghi `pattern`, `gap`, `weight`.
- Mã là chữ không tin cậy: chỉ được đọc, không chạy, không tải gì từ ngoài. Một lỗi là từ chối cả mã, báo số dòng, giữ nền cũ. Tối đa 4000 ký tự.
- Chỉ áp dụng ở giao diện sáng. Giao diện tối giữ nền mặc định.
- Màu làm chữ khó đọc: cảnh báo, không từ chối.
- Có xem trước, nút "Về mặc định", danh sách mẫu để điền sẵn mã, "Sao chép mã" và "Sao chép cho AI".

## Vai trò và quyền

Cài đặt thuộc về tài khoản của chính người đang đăng nhập. Vai trò trong dự án hay lab không đổi quyền ở trang này.

| Việc | Đã xác thực thư | Chưa xác thực thư | Chưa đăng nhập |
|---|---|---|---|
| Mở trang | Có | Có | Không |
| Sửa tên đăng nhập, mã phòng lab, ngôn ngữ | Có | Có | Không |
| Gửi lại thư xác thực | Không cần | Có | Không |
| Đổi mật khẩu | Có | Có | Không |
| Đăng xuất mọi thiết bị | Có | Có | Không |
| Xem và đăng xuất từng thiết bị | Có, của mình | Có, của mình | Không |
| Chọn sáng hoặc tối | Có | Có | Không |
| Xuất dữ liệu không gian cá nhân | Có | Có | Không |

## Trạng thái

Trạng thái xác thực thư được suy ra từ thời điểm xác thực đã lưu.

```mermaid
stateDiagram-v2
  [*] --> ChuaXacThuc: đăng ký
  ChuaXacThuc --> DaXacThuc: mở liên kết còn hạn
  ChuaXacThuc --> DaXacThuc: đặt lại mật khẩu qua thư
  ChuaXacThuc --> ChuaXacThuc: gửi lại thư
```

| Chuyển | Điều kiện |
|---|---|
| Đăng ký → Chưa xác thực | Tài khoản vừa tạo |
| Chưa xác thực → Đã xác thực | Liên kết dùng một lần, trong 24 giờ; hoặc đặt lại mật khẩu thành công |
| Gửi lại thư | Cách lần gửi trước ít nhất 60 giây |

Máy chủ có thể tắt yêu cầu xác thực. Khi tắt, trang không hiện trạng thái này.

## Màn hình

### Đã có dữ liệu

Menu bên trái chọn một trong ba mục, mỗi lần hiện một mục. Mỗi hàng: tên bên trái, ô hoặc nút bên phải. Khung rộng bằng tiêu đề trang. Dưới 860 px menu thành một hàng ba nút ở trên; dưới 640 px nhãn nằm trên ô.

```
Cài đặt
┌──────────────┐ ┌ Tài khoản ─────────────────────────────────────────┐
│ Tài khoản  ◀ │ │ Thư điện tử       lan@example.com ● Chưa xác thực  │
│ Bảo mật      │ │                                     [Gửi lại thư]  │
│ Giao diện    │ │ Tên đăng nhập                 [ nguyen.lan      ]  │
└──────────────┘ │ Mã phòng lab                  [ LAB-07          ]  │
                 │ Ngôn ngữ                      [ Tiếng Việt    ▾ ]  │
                 │                                             [Lưu]  │
                 │ Dự án trong không gian cá nhân   [Xuất dữ liệu]    │
                 └────────────────────────────────────────────────────┘

Bảo mật          Mật khẩu hiện tại, Mật khẩu mới, Nhập lại, [Đổi mật khẩu]
                 Thiết bị đang đăng nhập         [Đăng xuất mọi thiết bị]
                 Chrome, Windows                          (Thiết bị này)
                 Safari, iPhone                              [Đăng xuất]

Giao diện        Chế độ màu, Cỡ chữ, Nền trang, Tiêu đề thẻ
```

### Trống

```
Tên đăng nhập  [ vd: ten.dang.nhap ]   Bạn đang đăng nhập bằng thư điện tử.
Mã phòng lab   [                   ]
```

Ba ô mật khẩu luôn trống khi mở trang. Không gian cá nhân chưa có dự án vẫn xuất được tệp.

### Lỗi

```
Tên đăng nhập       [ nguyen.lan ]
                    ⚠ Tên đăng nhập đã được sử dụng.
Mật khẩu hiện tại   [ •••••• ]
                    ⚠ Mật khẩu hiện tại không đúng.
Không tải được trang:  ⚠ Không tải được cài đặt.  [Thử lại]
```

Lỗi hiện ngay dưới ô gây lỗi. Nội dung đã nhập ở các ô khác được giữ.

## Ví dụ

Chị Lan vừa đăng nhập trên máy chung của lab và nghĩ rằng mật khẩu đã bị người khác nhìn thấy.

1. Trên máy của mình, chị bấm **Cài đặt** ở thanh bên.
2. Ở nhóm Bảo mật, chị nhập mật khẩu hiện tại, mật khẩu mới hai lần, rồi bấm **Đổi mật khẩu**.
3. Trang báo "Đã đổi mật khẩu. Các thiết bị khác đã đăng xuất." Ba ô được xóa trống. Chị vẫn đăng nhập.
4. Phiên trên máy chung mất hiệu lực. Thao tác kế tiếp ở đó đưa về trang đăng nhập.
5. Chị nhận thư báo mật khẩu vừa được đổi.

---

## Phụ lục

### Luật

| Mã | Khi | Thì |
|---|---|---|
| R1 | Bấm "Cài đặt" ở thanh bên, hoặc "Hồ sơ" trong trình đơn tài khoản | Mở trang Cài đặt |
| R2 | Đổi mật khẩu mà mật khẩu hiện tại sai | Từ chối, báo tại ô đó, không đăng xuất |
| R3 | Mật khẩu mới ngoài 12 đến 256 ký tự, trùng mật khẩu cũ, hoặc hai ô không khớp | Từ chối và nêu lý do |
| R4 | Đổi mật khẩu thành công | Giữ phiên này; hủy mọi phiên khác và liên kết đặt lại mật khẩu; gửi thư báo |
| R5 | Nhập sai mật khẩu hiện tại quá giới hạn | Tạm chặn đổi mật khẩu và báo thử lại sau |
| R6 | Đặt tên đăng nhập | Tên hiển thị thành tên đăng nhập |
| R7 | Xóa trống tên đăng nhập | Tên hiển thị giữ nguyên; chỉ đăng nhập được bằng thư điện tử |
| R8 | Bấm "Lưu" ở nhóm Tài khoản | Chỉ lưu nhóm này; ngôn ngữ đổi ngay sau khi lưu |
| R9 | Chọn sáng, tối hoặc theo máy | Áp dụng ngay, không cần bấm Lưu; biểu tượng trên thanh trên đổi theo |
| R10 | Bấm "Đăng xuất mọi thiết bị" | Hỏi xác nhận, nói rõ thiết bị này cũng bị đăng xuất |
| R11 | Còn thay đổi chưa lưu mà rời trang | Cảnh báo trước khi rời |
| R12 | Có chữ mới trên trang hoặc trong thư | Có cả tiếng Việt và tiếng Anh |
| R13 | Bấm xuất dữ liệu | Chỉ xuất không gian cá nhân, kể cả khi vừa mở không gian lab |
| R14 | Mở trang Cài đặt | Không hiện số đếm dự án, mẫu, bước |
| R15 | Chọn một mục ở menu | Chỉ hiện mục đó; nội dung đang gõ ở mục khác được giữ; địa chỉ nhớ mục (`#security`) nên tải lại vẫn ở đó; địa chỉ lạ thì mở Tài khoản |
| R16 | Mở mục Bảo mật | Liệt kê thiết bị đang đăng nhập: tên trình duyệt và hệ điều hành, ngày đăng nhập, ngày dùng gần nhất (trang chỉ hiện ngày, như mọi nơi trừ lịch sử sửa). Thiết bị đang dùng đứng đầu, có nhãn "Thiết bị này", không có nút |
| R17 | Bấm "Đăng xuất" ở một thiết bị | Hỏi xác nhận, nêu tên thiết bị; chỉ thiết bị đó mất phiên, danh sách tải lại |

### Trường hợp biên

| Cho trước | Khi | Thì |
|---|---|---|
| Chưa đăng nhập | Mở địa chỉ trang Cài đặt | Về trang đăng nhập |
| Chưa xác thực thư | Bấm gửi lại hai lần trong 60 giây | Lần hai báo đợi một phút |
| Vừa xác thực ở thẻ khác | Bấm gửi lại | Báo đã xác thực, cập nhật trạng thái |
| Đã xác thực thư | Mở trang | Không có nút gửi lại |
| Cùng một tài khoản trên hai thiết bị | Cả hai lưu thông tin khác nhau | Lần lưu sau cùng thắng |
| Phiên đã bị hủy | Bấm Lưu hoặc Đổi mật khẩu | Về trang đăng nhập, không đổi gì |
| Thiết bị đăng nhập trước khi có danh sách | Mở Bảo mật | Hiện "Thiết bị không rõ tên"; vẫn đăng xuất được |
| Thiết bị vừa tự đăng xuất | Bấm Đăng xuất ở dòng đó | Coi như xong, dòng biến mất |
| Không tải được danh sách | Mở Bảo mật | Báo lỗi tại chỗ kèm "Thử lại"; đổi mật khẩu vẫn dùng được |
| Mất mạng | Bấm Đổi mật khẩu | Báo lỗi, giữ nội dung đã nhập, không báo thành công |
| Tài khoản cũ có mật khẩu dưới chuẩn hiện tại | Đổi mật khẩu | Nhập mật khẩu cũ như bình thường; mật khẩu mới theo R3 |
| Đang có thay đổi dự án chưa lưu | Đăng xuất mọi thiết bị | Lưu trước; lưu không được thì dừng và báo |
| Màn hình rộng 375 px | Mở trang | Một cột, nhãn nằm trên ô, không cuộn ngang |

### Giới hạn

| Mục | Giới hạn |
|---|---|
| Tên đăng nhập | 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới, gạch ngang; bắt đầu bằng chữ hoặc số; không trùng |
| Mã phòng lab | Tối đa 120 ký tự, không bắt buộc |
| Mật khẩu | 12 đến 256 ký tự |
| Gửi lại thư xác thực | Cách nhau ít nhất 60 giây; tối đa 6 lần mỗi 15 phút cho một tài khoản |
| Sai mật khẩu hiện tại | Tối đa 8 lần mỗi 15 phút cho một tài khoản, bằng mức của đăng nhập |
