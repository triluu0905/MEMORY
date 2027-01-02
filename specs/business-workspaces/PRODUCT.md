# Business workspaces

## Summary

MEMORY hỗ trợ "business": một phòng lab có tên và địa chỉ riêng, nhiều thành viên, nhiều workspace và ít nhất một admin. Người dùng cá nhân vẫn dùng MEMORY như hiện nay. Business có thể mua gói để mở các tính năng chuyên gói. Thanh toán giai đoạn đầu là bản thử, sau đó chuyển sang VNPay và MoMo.

Figma: none provided

## Goals / Non-goals

Goals: tạo và quản lý business, vai trò admin, nhiều workspace mỗi business, luồng tạo business kèm thanh toán, khóa tính năng chuyên gói khi chưa có hoặc hết hạn gói.

Non-goals (bản này):
- Trích xuất dữ liệu từ tài khoản cũ sang tài khoản mới.
- SSO, username đăng nhập riêng theo business, subdomain.
- Công cụ quản trị hệ thống đầy đủ. Bản này chỉ cần vai trò admin hệ thống ở mức đã nêu trong mục 3 và 19.
- Giá, danh sách gói, hạn mức file, danh sách tính năng chuyên gói. Các mục này sẽ được chốt sau.
- Tính năng riêng theo yêu cầu của từng business.

## Behavior

### Danh tính business

1. Mỗi business có tên hiển thị và một slug. Slug là duy nhất trong toàn hệ thống, không phân biệt hoa thường.
2. Slug gồm chữ thường a-z, số và dấu gạch ngang, dài 3 đến 40 ký tự, không bắt đầu hoặc kết thúc bằng dấu gạch ngang. Slug trùng từ cấm (ví dụ `api`, `app`, `login`, `signup`, `members`, `assets`, `admin`) bị từ chối với thông báo rõ.
3. Địa chỉ của business là `/<slug>`.
   - Admin của business gửi yêu cầu đổi slug. Trước khi gửi, hệ thống kiểm tra slug mới theo các quy tắc ở mục 2 và 4 (đúng định dạng, không bị cấm, chưa có business nào dùng). Slug không hợp lệ hoặc đã bị dùng thì không gửi được yêu cầu và người dùng thấy lý do.
   - Thành viên thường không gửi được yêu cầu đổi slug.
   - Mỗi business chỉ có một yêu cầu đổi slug đang chờ. Admin xem được trạng thái yêu cầu và hủy được khi còn chờ.
   - Khi yêu cầu được xử lý, slug cũ và slug mới không bao giờ cùng trỏ tới hai business khác nhau. Nếu slug mới bị người khác lấy trong lúc yêu cầu đang chờ, yêu cầu thất bại và admin được báo.
   - Yêu cầu không có hiệu lực ngay. Admin hệ thống duyệt hoặc từ chối, xem mục 44 đến 47.
4. Khi nhập slug lúc tạo, người dùng thấy ngay slug đó còn trống hay đã bị dùng.

### Tài khoản và chế độ cá nhân

5. Một tài khoản (một email) dùng chung cho chế độ cá nhân và mọi business. Đăng nhập, quên mật khẩu, ngôn ngữ giữ nguyên như hiện nay.
6. Sau khi đăng nhập, người dùng thấy bộ chuyển giữa "Cá nhân" và từng business họ thuộc về. Người dùng chưa thuộc business nào vẫn thấy giao diện cá nhân như hiện nay, không có phần business bắt buộc.
7. Workspace cá nhân không thay đổi khi người dùng tạo hoặc tham gia business. Dữ liệu cá nhân không tự chia sẻ với business.
8. Người dùng tạo tài khoản mới để dùng cho business không tự nhận dữ liệu của tài khoản cũ.

### Vai trò và thành viên

9. Mỗi business luôn có ít nhất một admin. Người tạo business là admin đầu tiên. "Admin" ở đây là admin của một business (một slug), không phải admin của cả hệ thống. Quyền của admin chỉ có hiệu lực trong business đó.
10. Admin có thể nâng thành viên thành admin và hạ admin thành thành viên. Business có thể có nhiều admin.
11. Hệ thống không cho hạ, xóa hoặc cho rời khỏi business khi người đó là admin cuối cùng. Người dùng thấy thông báo yêu cầu chỉ định admin khác trước.
12. Admin mời thành viên bằng email. Lời mời hết hạn sau 7 ngày, chỉ chấp nhận được bởi tài khoản đúng email được mời, và admin có thể thu hồi. Người chưa có tài khoản đăng ký trước rồi chấp nhận lời mời.
13. Thành viên thường không mời, xóa hoặc đổi vai trò người khác.
14. Admin xóa một thành viên: người đó mất quyền vào business và mọi workspace của business ngay lập tức. Dữ liệu cá nhân của họ không bị ảnh hưởng. Nội dung họ đã tạo trong workspace của business vẫn ở lại, và lịch sử mẫu vẫn ghi tên họ.
15. Thành viên có thể tự rời business, trừ khi họ là admin cuối cùng.
16. Business có nhật ký hoạt động thành viên (tham gia, rời, bị xóa, đổi vai trò) mà admin xem được.

### Workspace trong business

Giao diện gọi workspace của business là "Team" (D-93). Tài liệu này giữ tên kỹ thuật.

17. Business có nhiều workspace. Admin tạo, đổi tên và xóa workspace. Xóa yêu cầu xác nhận bằng cách nhập tên workspace và không hoàn tác được.
18. Mỗi workspace có danh sách thành viên với vai trò `editor` hoặc `viewer`. Admin của business quản lý danh sách này ở trang lab. Khi business có đúng một workspace, người mới tham gia vào đó ngay với vai trò `editor`; có nhiều workspace thì admin xếp từng người.
19. Admin của business truy cập được mọi workspace của chính business đó, và không truy cập được workspace của business khác. Thành viên thường chỉ thấy workspace được thêm vào.
    - Admin của business xem và sửa được nội dung mọi workspace của business đó (ví dụ giáo viên, trưởng phòng lab). Mọi thay đổi vẫn ghi vào lịch sử mẫu với tên người sửa.
    - Admin của cả hệ thống (người vận hành MEMORY) không xem và không sửa được nội dung workspace của business nào. Admin hệ thống chỉ quản lý ở mức business, xem mục 48 đến 55.
20. Trong workspace của business, mọi hành vi hiện có giữ nguyên: lưu tự động, cảnh báo xung đột khi hai người sửa cùng lúc, lịch sử mẫu, file đính kèm, máy tính, biểu đồ, xuất file.

### Cô lập

21. Người không thuộc business không đọc được workspace, danh sách thành viên hay file của business, kể cả khi đoán slug hoặc id.
22. Truy cập `/<slug>` khi không phải thành viên hoặc slug không tồn tại cho cùng một thông báo ("Không tìm thấy hoặc bạn không có quyền"), để không lộ việc business có tồn tại.
23. Người chưa đăng nhập mở `/<slug>` được chuyển tới đăng nhập, rồi quay lại địa chỉ đó nếu đủ quyền.

### Tạo business

24. Người đã đăng nhập chọn "Tạo business", nhập tên và slug, rồi tạo. Người chưa có tài khoản đăng ký trước, rồi tiếp tục luồng này.
25. Tạo xong, business có một workspace mặc định trống và người tạo là admin. Business dùng được ngay các tính năng chính (miễn phí).
    - Thanh toán không bắt buộc để tạo business. Thanh toán chỉ để mở tính năng chuyên gói.
26. Nếu tạo thất bại giữa chừng (mất mạng, lỗi server), không có business hoặc slug nào bị giữ nửa chừng. Người dùng thấy lỗi và thử lại được.
27. Hai người cùng tạo slug giống nhau cùng lúc: một người thành công, người kia nhận thông báo slug đã bị dùng.

### Thanh toán và gói

28. Admin chọn gói và phương thức: VNPay hoặc MoMo. Danh sách gói và giá do cấu hình, chưa cố định trong spec này.
29. Thanh toán chuyển người dùng sang trang của nhà cung cấp, rồi quay lại MEMORY và thấy trạng thái đơn.
30. Giai đoạn đầu dùng trang thanh toán thử. Trang này ghi rõ "Thanh toán thử, không trừ tiền" và có hai nút: thành công và thất bại. Trang thử chỉ có ở môi trường không phải production.
31. Đơn thanh toán có các trạng thái: chờ, thành công, thất bại, hết hạn, đã hủy. Trạng thái chỉ do server cập nhật từ kết quả của nhà cung cấp. Người dùng không tự đặt được "thành công" từ trình duyệt.
32. Tải lại trang, đóng tab giữa chừng hay mở lại sau đó không làm mất kết quả. Quay lại, người dùng thấy trạng thái đúng của đơn.
33. Thành công: gói chuyển sang đang hoạt động, kèm ngày hết hạn. Thất bại hoặc hủy: gói không đổi và admin thử lại được.
34. Một giao dịch được báo thành công nhiều lần chỉ tính một lần.
35. Admin thấy gói hiện tại, ngày hết hạn và lịch sử thanh toán của business. Thành viên thường chỉ thấy trạng thái gói.
36. Admin nhận cảnh báo trong ứng dụng 7 ngày trước khi gói hết hạn, và khi đã hết hạn.

### Tính năng chuyên gói

37. Tính năng chia hai nhóm: tính năng chính (luôn dùng được) và tính năng chuyên gói. Danh sách từng nhóm sẽ được chốt sau.
38. Khi business chưa có gói hoặc gói hết hạn, tính năng chuyên gói bị khóa. Người dùng thấy lý do và, nếu là admin, nút mua hoặc gia hạn. Thành viên thường thấy yêu cầu liên hệ admin.
39. Khi gói hết hạn, tính năng chính vẫn dùng bình thường. Dữ liệu không bị xóa hay ẩn, và xuất dữ liệu vẫn dùng được.
40. Gia hạn thành công mở lại tính năng chuyên gói ngay, không cần đăng nhập lại.

### Chung

41. Giao diện tiếng Việt và tiếng Anh đều có đủ nhãn, thông báo và email cho các luồng trên.
42. Các biểu mẫu thao tác được bằng bàn phím, lỗi gắn với đúng trường và đọc được bằng trình đọc màn hình.
43. Người dùng cá nhân không bị ảnh hưởng: không thêm bước bắt buộc, không đổi địa chỉ hay dữ liệu hiện có.

### Xử lý yêu cầu đổi slug

44. Khi admin gửi yêu cầu đổi slug, mọi admin hệ thống nhận email thông báo và thấy yêu cầu trong hàng đợi duyệt, kèm tên business, slug cũ, slug mới và người gửi.
45. Admin hệ thống duyệt hoặc từ chối yêu cầu. Từ chối cần ghi lý do. Admin của business nhận email kết quả, kèm lý do nếu bị từ chối. Trước khi duyệt, hệ thống kiểm tra lại slug mới còn trống. Nếu đã bị dùng, không duyệt được.
46. Sau khi duyệt, địa chỉ của business được cập nhật sang slug mới trong vòng 1 giờ. Trước thời điểm đó, địa chỉ cũ vẫn dùng bình thường. Sau thời điểm đó, địa chỉ mới hoạt động.
47. Khi yêu cầu được duyệt, hệ thống gửi email tới tất cả thành viên của business, nêu địa chỉ mới và thời điểm áp dụng. Thành viên không phải làm gì thêm. Phiên đăng nhập và dữ liệu không bị ảnh hưởng.
    - Sau khi slug mới có hiệu lực, địa chỉ cũ tự động chuyển hướng sang địa chỉ mới trong 30 ngày. Người dùng vào địa chỉ cũ vẫn tới đúng trang tương ứng sau khi đăng nhập và đủ quyền.
    - Trong 30 ngày đó, slug cũ bị giữ: business khác không đăng ký được slug này. Hết 30 ngày, slug cũ được nhả và có thể được dùng lại. Địa chỉ cũ khi đó trả "Không tìm thấy hoặc bạn không có quyền".
    - Nếu business đổi slug lần nữa trong 30 ngày, các slug cũ trước đó vẫn chuyển hướng tới slug hiện tại cho tới hết hạn riêng của chúng.

### Admin hệ thống

48. Admin hệ thống là tài khoản do người vận hành cấp thủ công. Không ai tự đăng ký hoặc tự nâng mình thành admin hệ thống.
49. Admin hệ thống chỉ thấy thông tin ở mức business: tên, slug, ngày tạo, trạng thái, gói và ngày hết hạn, số thành viên, dung lượng đã dùng, danh sách admin của business. Không thấy nội dung dự án, mẫu, file hay biểu đồ.
50. Admin hệ thống có danh sách business, tìm kiếm theo tên, slug hoặc email admin, và lọc theo trạng thái gói.
51. Admin hệ thống xem được lịch sử đơn thanh toán của từng business, gồm trạng thái và mã giao dịch. Khi một thanh toán đã thành công ở nhà cung cấp nhưng gói chưa được mở, admin hệ thống kích hoạt hoặc gia hạn thủ công và ghi lý do.
52. Admin hệ thống tạm khóa hoặc mở khóa một business, kèm lý do. Business bị khóa không vào được, thành viên thấy thông báo liên hệ hỗ trợ. Dữ liệu được giữ nguyên.
53. Khi một business không còn admin dùng được (mất tài khoản), admin hệ thống gán lại một admin sau khi đã xác minh ngoài hệ thống. Thao tác này không cho phép xem nội dung workspace.
54. Mọi hành động của admin hệ thống (duyệt, từ chối, khóa, kích hoạt gói, gán admin) được ghi vào nhật ký kiểm toán gồm ai, làm gì, với business nào, lúc nào, lý do. Nhật ký không sửa hoặc xóa được từ giao diện.
55. Admin hệ thống không có thao tác nào để đăng nhập thay cho người dùng hoặc đổi mật khẩu của họ.
