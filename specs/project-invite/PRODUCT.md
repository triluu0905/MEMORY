# Mời người vào từng dự án

Trạng thái: **bản nháp, chưa duyệt, chưa code** · Yêu cầu: chủ sản phẩm, 2027-01-02 · Mức rủi ro: cao nhất (đổi quyền truy cập, liên quan "không được lộ dữ liệu") · Mở rộng `FR-PA-01` đến `14`, D-27, D-56 · Mô hình dữ liệu: [[Memory ERD]].

## Tóm tắt

Dự án cá nhân (không thuộc phòng lab) mời được người khác vào sửa. Người được mời **chỉ thấy dự án đó và dự án con**. Dự án của phòng lab không mời ở đây, phòng lab tự quản thành viên. Mục `Thành viên` ở thanh bên được bỏ.

Đã chốt 2027-01-02: thành viên thuộc dự án; người được mời chỉ thấy dự án được mời.

![Trước và sau](mockup.png)

## Câu trả lời của chủ sản phẩm (2027-01-02)

| # | Câu hỏi | Trả lời |
|---|---|---|
| Q1 | Người đã được mời vào cả không gian thì sao? | Bỏ khái niệm "không gian", chỉ còn phòng lab và `team`. Đổi cả tài liệu và mã |
| Q2 | Mời bằng gì? | Giống mời vào phòng lab hiện nay |
| Q3 | Có quyền chỉ xem không? | Có cả xem và sửa; dùng lại tính năng có sẵn, tách nhỏ nếu cần |
| Q4 | Người được mời tạo dự án con? | Được |
| Q5 | Người được mời tự rời? | Được |
| Q6 | Người được mời kiểu cũ giữ gì? | Chuyển thành quyền trên từng dự án đang có, giữ đúng việc họ đang làm được; dự án tạo sau không tự thêm |
| Q7 | Đổi tên trong mã và cơ sở dữ liệu khi nào? | Đợt riêng, sau khi mời theo dự án chạy ổn |

Cách kiểm thử: [ACCEPTANCE.md](ACCEPTANCE.md).

## Phạm vi

**Trong:** bỏ khái niệm "không gian" (Q1, Q7); mời, nhận lời, xem hoặc sửa, gỡ, tự rời; danh sách `Được chia sẻ với tôi`; lọc dữ liệu theo dự án ở máy chủ; bỏ mục `Thành viên` ở thanh bên.

**Ngoài:** đổi cách phòng lab quản thành viên; hộp `Quyền sửa` của dự án phòng lab (vẫn cấp quyền cho người đã ở trong lab); chuyển dự án cá nhân vào phòng lab; tính phí theo số người.

## Thay đổi dữ liệu

| Thực thể | Thay đổi | Lớp |
|---|---|---|
| `project_members` | cho phép người **không** có trong `workspace_members`; thêm vai trò `viewer` (chỉ xem) | bảng, đổi ràng buộc vai trò |
| `project_invitations` | mới: dự án, vai trò xem hoặc sửa, email, người mời, hạn | bảng |
| `project_share_links` | mới: dự án, vai trò, người tạo, hạn; mỗi dự án một link còn hiệu lực | bảng |
| tài liệu không gian (JSON) | không đổi | |

Bảng mới tách khỏi lời mời cũ để khi quay lại bản cũ, lời mời theo dự án không bị hiểu thành mời vào cả không gian. Bản cũ cũng không cho người chỉ có dòng `project_members` vào.

## Vai trò và quyền (dự án cá nhân)

| Việc | Chủ dự án | Được mời sửa | Được mời xem | Người ngoài |
|---|---|---|---|---|
| Xem dự án được mời và dự án con | có | có | có | không |
| Xem dự án khác của chủ, nhật ký, máy tính | có | không | không | không |
| Sửa mẫu, quy trình, kết quả, tệp | có | có | không | không |
| Tạo dự án con | có | có | không | không |
| Đổi mục đích, phụ trách bước | có | không (trừ dự án con do họ tạo) | không | không |
| Xóa hoặc chuyển dự án được mời | có | không | không | không |
| Mời, gỡ người | có | không | không | không |
| Thấy tên người khác | người cùng dự án | người cùng dự án | người cùng dự án | không |
| Tự rời | không | có | có | không |

## Dùng lại cách mời vào phòng lab

Mời bằng email hoặc link chung, chọn mức `Chỉ xem` hoặc `Có thể sửa`, có danh sách lời mời đang chờ, gửi lại, thu hồi. Khung mời được tách thành một phần dùng chung cho phòng lab và dự án; chỉ khác danh sách mức quyền.

## Trạng thái lời mời

Trạng thái được tính từ các mốc thời gian đã lưu.

```mermaid
stateDiagram-v2
  [*] --> DangCho
  DangCho --> DaNhan
  DangCho --> TuChoi
  DangCho --> HetHan
  DangCho --> DaThuHoi
  DaNhan --> [*]
```

| Chuyển sang | Điều kiện |
|---|---|
| Đang chờ | chủ gửi lời mời hoặc tạo link |
| Đã nhận | đúng người đăng nhập và bấm `Tham gia` (link chung: mỗi người một lần, link vẫn mở) |
| Từ chối | người nhận bấm `Không` |
| Hết hạn | quá 7 ngày |
| Đã thu hồi | chủ thu hồi, tạo link mới, hoặc xóa dự án |

## Màn hình

| Màn hình | Trống | Có dữ liệu | Lỗi |
|---|---|---|---|
| Hộp `Mời người` (chỉ chủ thấy nút) | "Chưa có ai. Mời bằng email hoặc link." | danh sách người, lời mời đang chờ, nút gỡ, thu hồi | email sai, gửi quá nhiều, mất mạng: chữ đỏ dưới ô, giữ nội dung đã gõ |
| Thanh bên người được mời | không hiện nhóm | nhóm `Được chia sẻ với tôi`, mỗi dòng: tên dự án, tên chủ | "Không tải được" và `Thử lại` |
| Dự án đã bị gỡ hoặc đã xóa | | | "Bạn không còn quyền vào dự án này" và về `Tổng quan` |
| Trang nhận lời mời | | tên dự án, người mời, `Tham gia`, `Không` | link hết hạn hoặc đã thu hồi |

## Ví dụ

An có ba dự án: `Vải kháng khuẩn`, `Màng lọc`, `Nháp`. An mở `Vải kháng khuẩn`, bấm `Mời người`, nhập email của Bình. Bình nhận thư, bấm `Tham gia`. Thanh bên của Bình có `Được chia sẻ với tôi` với một dòng `Vải kháng khuẩn · An`. Bình thêm mẫu `VK-07` và kết quả; An nhận một thông báo cho cả đợt sửa. Bình không thấy `Màng lọc` và `Nháp`, kể cả khi gõ địa chỉ. An gỡ Bình: lần tải hoặc lưu kế tiếp của Bình bị từ chối, dữ liệu Bình đã nhập vẫn còn.

---

## Phụ lục

### Quy tắc

| Mã | Khi | Thì |
|---|---|---|
| R1 | người được mời tải dữ liệu | máy chủ chỉ trả dự án được mời, dự án con và biểu đồ gắn với chúng |
| R2 | người được mời lưu | chỉ phần thuộc các dự án đó được thay; dự án khác, dữ liệu chung của không gian giữ nguyên, không bị xóa vì vắng mặt |
| R3 | yêu cầu tệp, lịch sử mẫu, danh sách người, thông báo, xuất dữ liệu | cùng giới hạn như R1 |
| R4 | yêu cầu thứ ngoài phạm vi | trả "không tìm thấy", không lộ là có tồn tại |
| R5 | dự án thuộc phòng lab | không có nút mời, máy chủ từ chối lời mời theo dự án |
| R6 | gỡ hoặc tự rời | mất quyền ngay, bị gỡ khỏi phụ trách bước, dữ liệu đã nhập giữ nguyên |
| R7 | tệp người được mời tải lên | tính vào dung lượng của chủ |

### Trường hợp biên

| Cho | Khi | Thì |
|---|---|---|
| Chủ và người được mời cùng sửa hai mẫu khác dự án | cùng lưu | cả hai lưu được |
| Cùng sửa một dự án | người sau lưu | báo xung đột như hiện nay (`FR-PA-14`) |
| Người được mời đang mở trang | chủ gỡ họ | lần lưu kế tiếp bị từ chối, báo rõ, không mất nội dung đang gõ trên màn hình |
| Chủ xóa dự án | người được mời mở lại | "Bạn không còn quyền vào dự án này" |
| Dự án con bị chuyển ra khỏi dự án được mời | người được mời tải lại | không còn thấy |
| Người ngoài có địa chỉ dự án | mở | "không tìm thấy" |
| Người được mời kiểu cũ | chuyển đổi (Q6) | giữ đúng quyền trên các dự án đang có |
| Người được mời xem | gửi yêu cầu lưu | bị từ chối |
| Email chưa có tài khoản | nhận thư | đăng ký rồi mới tham gia |
| Điện thoại rộng 375 | mở hộp `Mời người` | một cột, không cuộn ngang |

### Giới hạn

| Mục | Giá trị |
|---|---|
| Hạn lời mời và link | 7 ngày |
| Link còn hiệu lực mỗi dự án | 1 |
| Tần suất gửi lời mời | như lời mời hiện nay |
