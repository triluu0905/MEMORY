# Cách kiểm thử: mời người vào từng dự án

Trạng thái: viết trước khi code (cổng 3), 2027-01-02, **chủ sản phẩm duyệt 2027-01-02** (người mời kiểu cũ chưa được cấp sửa thì thành chỉ xem). Đợt 2 (máy chủ) chạy ngày 2027-01-02: `tests/project-invite.mjs` ở nhánh `feature/project-invite`, cơ sở dữ liệu thử, chưa bấm tay trên trình duyệt. Đợt 3 (lời mời, link, gỡ, rời) chạy cùng ngày, cùng tệp kiểm, ca M1–M9. Các ca khác chưa chạy. Bản mô tả: [PRODUCT.md](PRODUCT.md). Quyết định: D-95.

Cột `Đã chạy`: `[chưa]`, `Đạt` (ghi cách kiểm), `Hỏng`.

## Mức rủi ro và cách chạy

| Phần | Mức |
|---|---|
| Lọc dữ liệu tải về, lưu một phần, tệp, lịch sử mẫu; mời, nhận, gỡ; chuyển quyền người cũ | R1 |
| Danh sách `Được chia sẻ với tôi`, khung mời dùng chung | R2 |
| Chữ, bố cục, màn hình nhỏ | R3 |

- Kiểm tự động qua giao diện máy chủ trên cơ sở dữ liệu thử dùng một lần (`scripts/test-pg14.sh`), tệp mới `tests/project-invite.mjs`.
- Mọi ca R1 còn được bấm tay trên trình duyệt bằng dữ liệu thử.
- Dữ liệu thử: chủ An có dự án `A` (có dự án con `A1`) và `B`, mỗi dự án có mẫu, tệp, biểu đồ; một biểu đồ không gắn dự án. Bình được mời sửa `A`, Chi được mời xem `A`, Dũng là người ngoài, Em là thành viên phòng lab khác.
- Mọi ca "bị từ chối" phải kiểm thêm: dữ liệu đã lưu không đổi.

## Mối đe dọa

| Mã | Ai làm gì | Hậu quả nếu không chặn | Ca |
|---|---|---|---|
| T1 | Người được mời tải dữ liệu, tệp, lịch sử bằng mã của thứ ngoài phạm vi | lộ dự án khác | A1 đến A7 |
| T2 | Người được mời lưu một phần dữ liệu | dự án họ không thấy bị xóa hoặc ghi đè | S1 đến S6 |
| T3 | Người được mời mời tiếp, tự nâng quyền | leo thang quyền | M5, S4 |
| T4 | Link bị chuyển tiếp, hết hạn, đã thu hồi | người lạ vào | M2 đến M4 |
| T5 | Người bị gỡ còn trang đang mở | tiếp tục đọc hoặc ghi | M7 |
| T6 | Chuyển quyền chạy sai hoặc nửa chừng | mất quyền hoặc mất dữ liệu | C1 đến C8 |
| T7 | Người được mời ghi mã tệp, mã mẫu của dự án khác vào dự án mình | đọc được dự án khác | S9, S10 |

## Xem (R1)

| Ca | Làm | Kết quả đúng | Đã chạy |
|---|---|---|---|
| A1 | Bình, Chi tải dữ liệu | chỉ có `A`, `A1` và biểu đồ của chúng; không có `B`, biểu đồ rời, nhật ký, máy tính của An | Đạt (tự động) |
| A2 | Bình gọi thẳng tệp của `B` | "không tìm thấy" | Đạt (tự động) |
| A3 | Bình gọi lịch sử một mẫu của `B` | "không tìm thấy" hoặc rỗng, giống mã không tồn tại | Đạt (tự động): rỗng, giống mã không tồn tại |
| A4 | Bình xem danh sách người, thông báo, yêu cầu quyền | không có tên người hay tên dự án ngoài `A` | Đạt (tự động): người, quyền, yêu cầu, thông báo |
| A5 | Bình xuất dữ liệu | chỉ có phần được thấy | [chưa]: xuất chạy trên trình duyệt từ dữ liệu đã tải (A1 đạt) |
| A6 | Dũng, Em gọi `A` bằng địa chỉ và bằng giao diện máy chủ | "không tìm thấy" | Đạt (tự động) ở máy chủ: trả "bị từ chối" (403), giống khi không tồn tại; địa chỉ trang chưa thử |
| A7 | An chuyển `A1` ra khỏi `A` | lần tải sau Bình không còn thấy `A1`, tệp của nó cũng bị từ chối | Đạt (tự động) |

## Lưu (R1)

| Ca | Làm | Kết quả đúng | Đã chạy |
|---|---|---|---|
| S1 | Bình sửa một mẫu trong `A` rồi lưu | lưu được; `B`, biểu đồ rời, nhật ký, máy tính của An giống hệt trước | Đạt (tự động) |
| S2 | Bình gửi dữ liệu rỗng hoặc thiếu `A1` | dự án ngoài phạm vi không đổi; thiếu dự án con chỉ được xóa nếu Bình có quyền xóa nó | Đạt (tự động): người sửa không xóa được dự án con của chủ |
| S3 | Bình gửi kèm dự án `B` đã sửa, hoặc dùng mã của `B` cho dự án mới | cả lần lưu bị từ chối | Đạt (tự động) |
| S4 | Bình xóa hoặc chuyển `A`, đổi mục đích, đổi người phụ trách | bị từ chối | Đạt (tự động) |
| S5 | Chi (chỉ xem) lưu, tải tệp lên, xóa tệp | bị từ chối | Đạt (tự động) |
| S6 | An sửa `B` và Bình sửa `A` cùng lúc; rồi cả hai cùng sửa `A` | lần đầu cả hai lưu được; lần sau người lưu sau nhận báo xung đột | Đạt (tự động) |
| S7 | Bình tạo dự án con trong `A` | lưu được, Bình là chủ dự án con, An thấy và sửa được, Chi thấy | Đạt (tự động) |
| S8 | Bình tải tệp lên trong `A` | tính vào dung lượng của An; đầy thì báo rõ | Đạt (tự động) |

| S9 | Bình ghi mã tệp của `B`, hoặc mã mẫu của `B` (kể cả mẫu đã xóa), vào `A` rồi lưu | cả lần lưu bị từ chối; sau đó tệp và lịch sử của `B` vẫn không đọc được | Đạt (tự động) |
| S10 | Bình tạo mẫu trùng mã với mẫu trong `B` | báo "mã đã dùng", không lưu | Đạt (tự động) |

S9, S10 thêm sau khi duyệt (khi lập [TECH.md](TECH.md)), duyệt cùng kế hoạch (`Làm đợt 1`).

## Mời, nhận, gỡ (R1)

| Ca | Làm | Kết quả đúng | Đã chạy |
|---|---|---|---|
| M1 | An mời Bình bằng email, mức sửa; Chi bằng link, mức xem | vào đúng dự án, đúng mức | Đạt (tự động): thư vào hàng chờ gửi, chưa gửi thật |
| M2 | Người khác email mở lời mời qua email | bị từ chối | Đạt (tự động) |
| M3 | Mở lời mời, link quá 7 ngày, đã thu hồi, hoặc đã bị link mới thay | "hết hạn hoặc không hợp lệ" | Đạt (tự động): thêm cả gửi lại (liên kết cũ hết dùng) |
| M4 | Người đang có mức sửa mở link mức xem, và ngược lại | mức đang có không đổi | Đạt (tự động) |
| M5 | Bình gửi lời mời cho `A`, cho dự án con do Bình tạo | bị từ chối | Đạt (tự động) |
| M6 | Mời theo dự án vào dự án của phòng lab | bị từ chối, giao diện không có nút | Đạt (tự động) ở máy chủ; phần "không có nút" chờ đợt 4 |
| M7 | An gỡ Bình khi Bình đang mở trang | lần tải, lưu, tải tệp kế tiếp bị từ chối; Bình rời phụ trách bước; dữ liệu đã nhập còn | Đạt (tự động) ở máy chủ; thêm: lời mời đang chờ của người đó bị thu hồi; link chung còn mở thì họ vào lại được |
| M8 | Chi bấm `Rời dự án` | như M7; An mời lại được | Đạt (tự động) ở máy chủ; nút `Rời dự án` chờ đợt 4 |
| M9 | An xóa `A` | lời mời, link, quyền mất hiệu lực | Đạt (tự động): hoàn tác xóa dự án không làm lời mời, link sống lại |
| M10 | Mời vào phòng lab sau khi tách khung mời | `tests/business-share-link.mjs` và `tests/business-access.mjs` vẫn đạt | [chưa] |

## Chuyển quyền người được mời kiểu cũ (R1)

Nguyên tắc: **giữ đúng việc người đó đang làm được trên từng dự án đang có, không thêm quyền.**

| Ca | Trước | Sau | Đã chạy |
|---|---|---|---|
| C1 | Người chỉ xem cả không gian | chỉ xem từng dự án gốc đang có | [chưa] |
| C2 | Người "có thể sửa" nhưng chưa được cấp ở dự án nào đó | chỉ xem dự án đó | [chưa] |
| C3 | Người đã được cấp sửa, hoặc là chủ một dự án | giữ nguyên | [chưa] |
| C4 | Dự án tạo sau khi chuyển | người cũ không thấy | [chưa] |
| C5 | Lời mời và link cả không gian đang chờ | bị thu hồi | [chưa] |
| C6 | Chạy chuyển quyền hai lần | lần hai không đổi gì | [chưa] |
| C7 | Lỗi giữa chừng | không có gì thay đổi | [chưa] |
| C8 | Chạy bước đảo lại, rồi mở bằng bản cũ | mọi người có lại đúng quyền cũ; dữ liệu dự án không đổi | [chưa] |
| C9 | So từng cặp người và dự án trước, sau | xem và sửa khớp 100% với dự án đang có | [chưa] |

Những thứ người cũ **mất** khi chuyển, cần chủ sản phẩm biết: tạo dự án gốc mới trong chỗ của chủ, thấy dự án tạo sau, biểu đồ không gắn dự án, nhật ký và máy tính chung.

## Giao diện (R2, R3)

| Ca | Kết quả đúng | Đã chạy |
|---|---|---|
| U1 | Không còn mục `Thành viên` ở thanh bên và chữ "không gian", "workspace" trên mọi màn hình, cả bản tiếng Anh (`npm run check:i18n`) | [chưa] |
| U2 | Hộp `Mời người`: trống, có người, đang chờ, lỗi (giữ chữ đã gõ); chỉ chủ thấy | [chưa] |
| U3 | Rộng 375 và 1280: không cuộn ngang, email dài không vỡ dòng nút | [chưa] |
| U4 | Tên dự án, tên người chứa mã trang web hiện thành chữ thường | [chưa] |

## Trước khi đụng dữ liệu thật

- [ ] Toàn bộ ca R1 đạt trên dữ liệu thử.
- [ ] Sao lưu và **phục hồi thử được** trên bản sao.
- [ ] Chạy chuyển quyền trên bản sao dữ liệu thật, đạt C9.
- [ ] Rà soát bảo mật phần quyền truy cập.
- [ ] Chủ sản phẩm đồng ý cho chạy (ghi tài khoản nào bị đổi).
