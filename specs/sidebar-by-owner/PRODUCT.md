# Thanh bên nhóm dự án theo nơi sở hữu

Trạng thái: **đã duyệt 2027-01-02** (chủ sản phẩm, trong chat) · Mức rủi ro: đọc tên dự án qua nhiều nơi (liên quan "không lộ dữ liệu").

## Mục đích

Nhìn thanh bên là biết dự án nào của ai, và mở được ngay.

## Nhóm dưới mục `Dự án`

| Nhóm | Gồm | Tên nhóm và dòng |
|---|---|---|
| Cá nhân | Dự án của riêng bạn | `Cá nhân` |
| Lab | Dự án lab | Mỗi team một nhóm: `Tên lab / Tên team`. Lab chỉ có một team thì ghi tên lab |
| Được chia sẻ | Dự án người khác mời bạn | `Được chia sẻ với tôi`, mỗi dòng `Tên dự án · Tên chủ` |

## Cách dùng

- Bấm dự án thì mở thẳng. Thay đổi đang chờ được lưu trước khi rời nơi hiện tại.
- Mỗi nhóm thu gọn được; trình duyệt nhớ lựa chọn.
- Nhóm Lab và Được chia sẻ chỉ hiện khi có dự án, hoặc khi đang mở nơi đó.
- Mỗi nhóm dùng luật hiện danh sách như trước: dự án bạn làm chủ hoặc được sửa, dự án bạn theo dõi, và dự án cha của chúng.
- Đổi tên, menu, kéo thả chỉ có ở nhóm đang mở.
- Biểu đồ, Xuất dữ liệu, Lưu trữ, Thùng rác tính theo nơi đang mở.

## Không đổi

Quyền xem và sửa, địa chỉ dự án, trang `Team` trong lab.

## Xong khi

- Người có dự án ở cả ba nơi thấy đủ trong một danh sách.
- Không hiện tên dự án của nơi mình không thuộc về.
- Dùng được trên điện thoại, có tiếng Việt và tiếng Anh.

## Liên quan

[Mời theo dự án](../project-invite/PRODUCT.md) dùng cùng tên nhóm `Được chia sẻ với tôi`. Khi nhánh đó được gộp, `GET /api/sidebar-projects` phải lấy thêm các dự án được mời riêng.
