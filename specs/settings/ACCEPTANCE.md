# Tiêu chí nghiệm thu: trang Cài đặt

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27). Viết trước khi viết mã. Cột "Mục" trỏ tới quy tắc R hoặc câu hỏi Q trong [PRODUCT.md](PRODUCT.md), hoặc mối nguy M.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Đổi mật khẩu, phiên, thư báo, xuất dữ liệu | R1 | Mất quyền truy cập, lộ dữ liệu, thư đã gửi không thu hồi được |
| Trang, lưu tài khoản, liên kết | R2 | Luồng chính |
| Chữ, bố cục, giao diện sáng tối | R3 | Hiển thị |

Mọi ca R1 phải đạt. Chỉ dùng cơ sở dữ liệu thử.

## Mối nguy

| ID | Ai và bằng cách nào | Hậu quả |
|---|---|---|
| M1 | Người lạ mượn máy đang đăng nhập | Đổi mật khẩu, chiếm tài khoản |
| M2 | Người lấy được phiên thử đoán mật khẩu hiện tại | Biết mật khẩu |
| M3 | Trang khác gửi yêu cầu thay người dùng | Đổi mật khẩu ngoài ý muốn |
| M4 | Gửi mã tài khoản của người khác trong yêu cầu | Đổi mật khẩu người khác |
| M5 | Đặt mã HTML vào mã phòng lab | Mã chạy trên trang |
| M6 | Yêu cầu sai dạng hoặc quá lớn | Máy chủ lỗi hoặc chậm |

## Máy chủ (kiểm tự động)

| ID | Mục | Tiêu chí | Trạng thái |
|---|---|---|---|
| A1 | R4 | Đổi đúng: mật khẩu mới đăng nhập được, mật khẩu cũ bị từ chối | đạt 2026-12-27 |
| A2 | R4, M1 | Phiên đang dùng còn hiệu lực; phiên thứ hai nhận 401 | đạt 2026-12-27 |
| A3 | R4 | Liên kết đặt lại mật khẩu cấp trước đó không còn dùng được | đạt 2026-12-27 |
| A4 | Q2 | Đúng một thư báo, đúng ngôn ngữ, không chứa mật khẩu hay mã dùng một lần | đạt 2026-12-27 |
| A5 | R2, M1 | Mật khẩu hiện tại sai: 400, không đổi gì, không có thư, vẫn đăng nhập | đạt 2026-12-27 |
| A6 | R3 | Mật khẩu mới 11 ký tự, 257 ký tự, trùng mật khẩu cũ: bị từ chối; 12 và 256 được nhận | đạt 2026-12-27 |
| A7 | R5, M2 | Lần thứ 9 trong 15 phút nhận 429 | đạt 2026-12-27 |
| A8 | M3 | Chưa đăng nhập hoặc nguồn không tin cậy: bị từ chối, không đổi gì | đạt 2026-12-27 |
| A9 | M4 | Mã tài khoản hay thư điện tử gửi kèm bị bỏ qua; chỉ tài khoản của phiên đổi | đạt 2026-12-27 |
| A10 | M6 | Thiếu trường, sai kiểu, thân quá lớn: trả lỗi 4xx, máy chủ còn chạy | đạt 2026-12-27 |
| A11 | R4 | Lỗi khi xếp thư thì mật khẩu và phiên giữ nguyên | đạt 2026-12-27 |
| A12 | R4 | Hai yêu cầu đổi cùng lúc: chỉ một thành công | đạt 2026-12-27 |
| A13 | R6, R7 | Đặt tên đăng nhập đổi tên hiển thị; xóa trống giữ tên; trùng tên trả 409 | đạt 2026-12-27 |
| A14 | R13 | Người thuộc lab xuất dữ liệu chỉ nhận dự án cá nhân | đạt 2026-12-27 |
| A15 | R16 | Chỉ liệt kê phiên còn hạn của mình, phiên đang dùng đứng đầu; phiên cũ không có tên; không lộ mã phiên bí mật | đạt 2027-01-02 |
| A16 | R17 | Đăng xuất một thiết bị: thiết bị đó mất phiên, thiết bị đang dùng giữ nguyên | đạt 2027-01-02 |
| A17 | R17 | Tài khoản khác, nguồn lạ, phiên đang dùng hoặc phiên đã hết đều bị từ chối (404, 403, 400, 404) | đạt 2027-01-02 |
| A18 | R16 | Lúc dùng gần nhất ghi tối đa 10 phút một lần | đạt 2027-01-02 |

## Trang (kiểm trên trình duyệt)

| ID | Mục | Tiêu chí | Trạng thái |
|---|---|---|---|
| B1 | R1 | "Cài đặt" và "Hồ sơ" mở trang mới, từ không gian cá nhân và không gian lab | đạt 2026-12-28 |
| B2 | R1 | Vừa sửa một ô rồi bấm Cài đặt ngay: số mới còn nguyên khi quay lại | đạt 2026-12-28 |
| B3 | R8 | Lưu tài khoản, tải lại vẫn đúng; đổi ngôn ngữ thì cả trang đổi | đạt 2026-12-27 |
| B4 | R2, R3 | Lỗi hiện dưới đúng ô, nội dung ô khác được giữ | đạt 2026-12-27 |
| B5 | R4 | Đổi xong ba ô mật khẩu trống và hiện thông báo | đạt 2026-12-27 |
| B6 | Màn hình | Mất mạng khi đổi mật khẩu: báo lỗi, không báo thành công | đạt 2026-12-28 |
| B7 | Trạng thái | Chưa xác thực: thấy trạng thái và gửi lại được, lần hai trong 60 giây báo đợi; đã xác thực: không có nút | đạt 2026-12-28 |
| B8 | R9 | Ba lựa chọn giao diện áp dụng ngay, giữ sau khi tải lại; nút trên thanh trên và ô chọn khớp nhau | đạt 2026-12-27 |
| B9 | R10 | Đăng xuất mọi thiết bị hỏi xác nhận trước | đạt 2026-12-27 |
| B10 | R11 | Sửa chưa lưu rồi rời trang thì được cảnh báo | đạt 2026-12-28 |
| B11 | R12 | Không sót chữ tiếng Việt khi giao diện tiếng Anh; `npm run check` đạt | một phần: trang mới không sót tiếng Việt; `npm run check` còn đỏ do phần xuất báo cáo |
| B12 | R14 | Không còn hộp thoại cũ và số đếm | đạt 2026-12-27 |
| B13 | M5 | Mã phòng lab chứa thẻ HTML hiện nguyên văn | đạt 2026-12-27 |
| B14 | Bố cục | 1280 px và 375 px: đúng khung chung, một cột ở 375 px, không cuộn ngang, ô nhập chữ 16 px | đạt 2026-12-27 |
| B15 | Mã nền | Mã đúng (12 mẫu và hình tự vẽ) được vẽ; mã sai, quá dài, quá nhiều hình hoặc có nội dung lạ bị từ chối cả mã | đạt 2026-12-28 (kiểm tự động `tests/page-background.mjs`) |
| B16 | Mã nền | Xem trước đổi theo mã; bấm "Dùng mã này" thì nền trang đổi và giữ sau khi tải lại; "Về mặc định" trở lại Kẻ ô | đạt 2026-12-28 (bản chạy thử với người dùng giả) |
| B17 | Mã nền | Giao diện tối giữ nền mặc định; 1280 px và 375 px không cuộn ngang | đạt 2026-12-28 (bản chạy thử với người dùng giả) |
| B18 | Cỡ chữ | Bốn mức áp dụng ngay, giữ sau khi tải lại, chọn được bằng phím mũi tên; tiếng Anh đủ chữ | đạt 2027-01-01 (bản chạy thử với người dùng giả) |
| B19 | Cỡ chữ | Mức Vừa: vị trí và kích thước mọi phần tử giống bản cũ trên 15 màn hình, 1280 px và 375 px | đạt 2027-01-01 (so tự động) |
| B20 | Cỡ chữ | Rất lớn: không có chữ bị cắt thêm, trang không rộng thêm, 1280 px và 375 px | đạt 2027-01-01 (đo tự động và xem ảnh) |
| B21 | Cỡ chữ | Ảnh PNG của báo cáo giống từng byte ở bản cũ, mức Vừa và Rất lớn; cỡ chữ của bản xem trước không đổi ở mọi mức | đạt 2027-01-01; chưa mở hộp thoại in PDF |
| B22 | Tiêu đề thẻ | Ba kiểu đổi tiêu đề thẻ ở Tổng quan, trang chính, Tính toán, Xuất báo cáo, Biểu đồ, Cài đặt; mặc định Dải nền; tiếng Anh đủ chữ; Dải nền ở 375 px và giao diện tối | đạt 2027-01-01 (bản chạy thử với người dùng giả, xem ảnh); chưa xem Vạch màu, Chữ in hoa ở điện thoại và giao diện tối |
| B23 | R15 | Ba mục: bấm và phím mũi tên, Home, End đều chuyển mục; chữ đang gõ còn nguyên; tải lại giữ mục; đổi ngôn ngữ xong vẫn ở Tài khoản và báo đã lưu | đạt 2027-01-02 (trình duyệt, cơ sở dữ liệu thử) |
| B24 | Bố cục | 1680 px: khung rộng bằng tiêu đề trang; 1280 px và 375 px không cuộn ngang; tiếng Việt, tiếng Anh và giao diện tối | đạt 2027-01-02 (đo tự động và xem ảnh) |
| B25 | R16, R17 | Danh sách ở 1680 px và 375 px; hủy thì giữ nguyên; đăng xuất xong dòng biến mất và con trỏ về tiêu đề; lỗi tải có "Thử lại"; tiếng Anh, giao diện tối | đạt 2027-01-02 (trình duyệt, cơ sở dữ liệu thử) |

## Chủ dự án kiểm tay

A1, A2, A4 và A14, thực hiện trên hai trình duyệt khác nhau.

Chạy thử trước 2026-12-28 (trợ lý chạy, không thay cho kiểm tay): A1, A2, A4, A14 đều đạt, với Chrome chạy ẩn và khung trình duyệt của ứng dụng (cùng nhân Chromium). A4 đọc trong hàng đợi thư của cơ sở dữ liệu thử, chưa xem thư đến hộp thư thật. Chủ dự án chưa kiểm tay.
