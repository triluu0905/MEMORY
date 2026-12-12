# Thùng rác

Trạng thái: phạm vi giai đoạn 1 chủ dự án đã chọn trong chat 2026-12-07 (xem `Memory Decision Log` D-60). Chi tiết dưới đây chờ chủ dự án duyệt. Chưa có code. Vùng R1: lưu workspace và xung đột phiên bản.

## Summary

Xóa mẫu, quy trình, sơ đồ hoặc bước của quy trình không còn là mất hẳn. Mục bị xóa chuyển vào **Thùng rác**, giữ 30 ngày, và người có quyền sửa dự án khôi phục được bằng một cú bấm, kể cả sau khi tải lại trang. Hoàn tác (Ctrl+Z) vẫn giữ, nhưng chỉ sống trong phiên đang mở.

Figma: none provided

## Goals / Non-goals

Goals: không ai mất dữ liệu thí nghiệm chỉ vì bấm nhầm Xóa.

Giai đoạn 1 gồm bốn loại:
- Mẫu
- Quy trình (kèm sơ đồ của quy trình)
- Sơ đồ tự do của dự án
- Bước của quy trình (xóa bước cũng xóa ô số liệu của bước đó trong mọi mẫu)

Non-goals (giai đoạn 1):
- Dự án. Xóa cả cây dự án để giai đoạn 2.
- Biểu đồ. Biểu đồ nằm ở cấp workspace, băm riêng, cần thiết kế riêng. Giai đoạn 2.
- Hóa chất trong một bước. Chỉ dùng Hoàn tác.
- **Danh mục hóa chất (master data) không bao giờ bị thùng rác xóa hay sửa.** Mục trong thùng rác chỉ giữ liên kết `masterId`. Danh mục hóa chất nằm ngoài tính năng này.
- Thêm loại "khôi phục" vào lịch sử mẫu (cần đổi schema, vùng R1).
- Xem lịch sử phiên bản, khôi phục về bản cũ của mục chưa xóa.

## Behavior

### Xóa

1. Xóa mẫu, quy trình, sơ đồ hoặc bước thì mục đó biến khỏi nơi cũ và vào thùng rác của **dự án chứa nó**. Thanh thông báo hiện "Đã chuyển vào thùng rác" kèm nút Hoàn tác như hiện nay.
2. Mục trong thùng rác không hiện ở tìm kiếm, báo cáo, xuất dữ liệu, đếm mẫu, tác vụ và hạn. Với các nơi đó, mục đã xóa coi như không còn.
3. Quy trình còn mẫu thì vẫn không xóa được (luật hiện có). Phải xóa hoặc chuyển các mẫu trước.
4. Tệp đính kèm của mục (ảnh, tệp quy trình) được giữ nguyên khi mục vào thùng rác. Chỉ xóa khỏi máy chủ khi mục bị xóa vĩnh viễn.
5. Mỗi dự án chứa tối đa 200 mục trong thùng rác (đề xuất). Đầy thì không xóa thêm được và hiện lý do kèm đường dẫn mở Thùng rác để dọn bớt. Hệ thống không tự bỏ mục cũ để nhường chỗ.

### Xem Thùng rác

6. Menu bên có mục **Thùng rác**, đặt cạnh Lưu trữ. Đó là một trang chung cho mọi dự án người dùng có quyền sửa, có bộ lọc theo dự án và theo loại (Tất cả, Mẫu, Quy trình, Sơ đồ, Bước).
7. Mỗi mục hiện: loại, tên (mã mẫu hoặc tên quy trình), đường dẫn dự án, người xóa, ngày xóa, và "còn N ngày". Mục sắp hết hạn (dưới 3 ngày) được đánh dấu.
8. Mục mới xóa nằm trên cùng.
9. Trang trống hiện câu "Thùng rác trống. Mục bạn xóa sẽ nằm ở đây 30 ngày."
10. Người chỉ xem dự án không thấy mục của dự án đó.

### Khôi phục

11. Nút **Khôi phục** đưa mục về đúng dự án và đúng vị trí cũ (nếu vị trí không còn thì xếp cuối danh sách). Mục biến khỏi thùng rác.
12. Khôi phục cần quyền sửa dự án. Không đủ quyền thì không thấy nút.
13. Không khôi phục được khi:
    - dự án đã vào Lưu trữ (hiện lý do, cần khôi phục dự án trước);
    - mẫu thuộc quy trình đã nằm trong thùng rác (hiện "Khôi phục quy trình trước");
    - bước thuộc quy trình không còn (hiện "Khôi phục quy trình trước").
14. Mã mẫu trùng với mẫu đang có thì hỏi người dùng đổi mã trước khi khôi phục. Không tự ghi đè, không tự đổi im lặng.
15. Khôi phục bước: bước trở lại quy trình ở vị trí cũ, và ô số liệu của bước đó trở lại trong từng mẫu còn tồn tại. Mẫu tạo sau thời điểm xóa nhận một bước trống.
16. Nếu mục khôi phục từng gán người phụ trách mà người đó đã mất quyền sửa dự án, người phụ trách bị gỡ khỏi mục (luật R10 của project-permissions).
17. Hoàn tác ngay sau khi xóa và nút Khôi phục dùng chung một đường xử lý. Hoàn tác thành công thì mục cũng rời khỏi thùng rác.

### Xóa vĩnh viễn

18. **Xóa vĩnh viễn** từng mục cần hộp xác nhận nêu rõ tên mục và "không hoàn tác được". Chỉ chủ dự án (quyền quản trị dự án theo FR-PA) có nút này.
19. **Dọn sạch** (xóa vĩnh viễn mọi mục đang lọc) cũng chỉ dành cho chủ dự án, xác nhận bằng hộp ghi số mục.
20. Mục quá 30 ngày tự bị dọn khi workspace được mở. Thời gian tính theo **giờ máy chủ**, không theo đồng hồ máy người dùng, để máy lệch giờ không xóa sớm.
21. Dọn xong thì tệp đính kèm của mục cũng bị xóa khỏi máy chủ, sau khi workspace lưu thành công.

### Quyền và nhiều người dùng

22. Hai người sửa cùng dự án: xóa hoặc khôi phục đi qua cơ chế gộp theo dự án hiện có. Xung đột thì báo như mọi sửa đổi khác, không ghi đè im lặng.
23. Workspace business bị khóa (suspended): xem được thùng rác, không khôi phục, không xóa vĩnh viễn, và thấy lý do.
24. Admin hệ thống không xem được thùng rác, giống mọi nội dung workspace.

### Ngôn ngữ

25. Mọi chữ có bản tiếng Việt và tiếng Anh theo [[Memory English Glossary]] (Procedure, Trash, Restore, Delete forever).

## Open questions

- Giới hạn 200 mục mỗi dự án và 30 ngày có hợp lý không.
- Bản sao lưu cơ sở dữ liệu vẫn giữ dữ liệu "đã xóa vĩnh viễn" tới khi bản sao lưu cũ bị bỏ. Cần ghi vào [[Memory Release And Recovery]] và, nếu bán cho lab khác, vào điều khoản.
