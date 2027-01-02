# Cách kiểm thử: chọn nơi khi tạo dự án

Trạng thái: viết trước khi code, 2027-01-02. Yêu cầu: chủ sản phẩm, 2027-01-02 ("bấm Dự án mới thì chọn nơi").

Bấm `Dự án mới` mở danh sách nơi tạo: các `team` người đó được sửa (nhóm theo phòng lab), rồi `Cá nhân`. Nơi đang mở được đánh dấu. Dự án con không hỏi. Không đổi máy chủ và dữ liệu.

| Mã | Ca | Mong đợi | Cách kiểm | Kết quả |
|---|---|---|---|---|
| P1 | Chỉ có không gian cá nhân | tạo ngay, không hiện danh sách | `tests/place-choices.mjs` | Đạt (kiểm tự động, trình duyệt) |
| P2 | Có `team` được sửa | liệt kê theo phòng lab, `Cá nhân` ở cuối, đánh dấu nơi đang mở | tệp trên | Đạt (kiểm tự động) |
| P3 | `team` chỉ có quyền xem | không có trong danh sách | tệp trên | Đạt (kiểm tự động) |
| P4 | Đang mở thư mục người khác chia sẻ, được sửa | có `Được chia sẻ` và được đánh dấu | tệp trên | Đạt (kiểm tự động) |
| P5 | Đang ở nơi chỉ xem | không nơi nào được đánh dấu, vẫn chọn được nơi khác | tệp trên | Đạt (kiểm tự động) |
| P6 | Không tải được danh sách | báo lỗi, không tạo dự án | trình duyệt | Đạt (trình duyệt, 2027-01-02) |
| P7 | Chọn nơi khác | chuyển sang nơi đó, dự án mới nằm ở đó, đang đổi tên | trình duyệt | Đạt (trình duyệt, 2027-01-02) |
| P8 | Chọn nơi khác khi còn thay đổi chưa lưu | lưu trước rồi mới chuyển; lưu hỏng thì ở lại và báo | trình duyệt | Đạt (trình duyệt, 2027-01-02) |
| P9 | Bấm từ trang không phải màn chính (ví dụ cài đặt) | cùng danh sách, cùng kết quả | trình duyệt | Đạt ở trang cài đặt, chọn Cá nhân; chưa bấm chọn phòng lab từ đó |
| P10 | Điện thoại 375px | danh sách nằm trong màn hình | trình duyệt | Đạt (trình duyệt) |
