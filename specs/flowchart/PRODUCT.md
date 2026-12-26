# Flowchart quy trình thí nghiệm

Trạng thái: bản nháp chờ chủ dự án duyệt. Chưa có code. Gate 1 chưa có bản audit riêng, quyết định build đến từ yêu cầu trực tiếp của chủ dự án (xem `Memory Decision Log` D-16).

## Summary

Mỗi mẫu có một flowchart do người dùng tự vẽ trên canvas để mô tả quy trình thí nghiệm, ví dụ quy trình tách oleosome từ hạt điều: các hộp bước nối nhau, thông số ghi bên trái, thiết bị ghi bên phải, kết thúc ở hình thoi sản phẩm. Chỉnh sửa trên máy tính. Trên điện thoại chỉ xem. Xuất được PNG và PDF.

Figma: none provided

## Goals / Non-goals

Goals: vẽ, sửa, lưu, xem và xuất flowchart cho từng mẫu, dùng quyền workspace hiện có.

Non-goals (bản này):
- Tạo sơ đồ tự động từ form hoặc từ danh sách step của mẫu. Sau MVP.
- Thông số có cấu trúc (tên, giá trị, đơn vị). Bản này là chữ tự do.
- Mẫu quy trình dùng lại, lịch sử phiên bản, tìm kiếm quy trình giữa nhiều mẫu.
- Chỉnh sửa trên điện thoại.
- Gói trả phí hoặc giới hạn theo gói.
- Sửa cùng lúc theo thời gian thực. Dùng cơ chế báo xung đột hiện có.

## Behavior

### Gắn với mẫu

1. Mỗi mẫu có đúng một flowchart. Mẫu chưa từng vẽ thì hiện canvas trống, không có nút nào được tạo sẵn.
2. Flowchart độc lập với danh sách step của mẫu. Sửa, thêm, xóa step không đổi flowchart, và sửa flowchart không đổi step.
3. Xóa mẫu thì xóa flowchart của mẫu đó. Flowchart không tồn tại ngoài mẫu.
4. Flowchart của mẫu chỉ được xem trong phạm vi workspace chứa mẫu. Người không có quyền vào workspace không xem được, không đoán được là mẫu có flowchart hay không.

### Quyền

5. Ai sửa được mẫu trong workspace thì sửa được flowchart của mẫu đó. Ai chỉ xem được mẫu thì chỉ xem được flowchart, không thấy công cụ sửa.
6. Workspace của business bị khóa (suspended) cho đọc nhưng không cho ghi: flowchart xem và xuất được, không sửa được, và người dùng thấy lý do.
7. Admin hệ thống không xem được flowchart, giống mọi nội dung workspace khác.

### Loại nút

8. Có ba loại nút:
   - **Bước:** hình chữ nhật. Có tên bước, ô thông số hiện bên trái hộp, ô thiết bị hiện bên phải hộp. Thông số và thiết bị là chữ tự do, nhiều dòng, có thể để trống.
   - **Quyết định:** hình thoi, có một câu hỏi. Có đúng hai đường ra, nhãn "Có" và "Không".
   - **Sản phẩm:** hình thoi kết thúc, có tên sản phẩm, không có đường ra. **Open question:** sản phẩm và quyết định cùng là hình thoi; ban đầu phân biệt bằng viền đôi cho sản phẩm. Chủ dự án có muốn hình khác không?
9. Một nút bước có thể có nhiều đường vào (gộp luồng) và nhiều đường ra. Nút quyết định có nhiều đường vào nhưng đúng hai đường ra. Nút sản phẩm có nhiều đường vào và không có đường ra.
10. Sơ đồ có thể có vòng lặp (ví dụ "chưa đạt pH, quay lại bước chỉnh pH"). Hệ thống không cấm và không treo.
11. Tên nút, câu hỏi, thông số, thiết bị dài thì hộp tự giãn chiều cao theo chữ, không cắt mất chữ. Chữ luôn hiện đủ, không tràn ra ngoài hộp.
12. Hình dáng (phản hồi 2026-12-21): chỉ còn hai hình. Bước là hình chữ nhật góc vuông. Nguyên liệu đầu vào, kết quả và quyết định cũ là hình bầu dục. Hình thoi không còn dùng; các mô tả "hình thoi" ở trên là lịch sử.
13. Cỡ ô và cỡ chữ chỉnh được (phản hồi 2026-12-21): ở khung bên phải, nút +/− đổi độ rộng ô, nút A−/A+ đổi cỡ chữ của ô đang chọn (hoặc của mọi ô đang chọn nhóm). Mỗi bước khoảng 15%. Cỡ chữ từ 8 đến 32 điểm, mặc định 11,2. Chiều cao ô vẫn theo chữ. Lưu trong trường `fs` của ô.
14. Khung sơ đồ ở màn hình Quy trình chiếm hết chiều cao màn hình, bắt đầu ngay dưới thanh trên cùng; thông tin của ô đang chọn nằm ở cột bên phải.

### Vẽ và sửa trên máy tính

12. Người có quyền sửa thấy thanh công cụ để thêm từng loại nút. Nút mới xuất hiện ở vùng đang nhìn thấy, không nằm ngoài màn hình.
13. Kéo một nút bằng chuột thì nút di chuyển, các mũi tên nối với nút đó di chuyển theo và luôn dính vào nút.
14. Nối hai nút bằng cách kéo từ điểm nối của nút nguồn tới nút đích. Mũi tên có hướng, đầu mũi tên ở nút đích.
    - Không nối một nút với chính nó.
    - Không tạo hai mũi tên giống hệt nhau (cùng nguồn, cùng đích, cùng nhãn).
    - Nút quyết định đã đủ hai đường ra thì không nối thêm; người dùng thấy lý do.
15. Với nút quyết định, hai đường ra mang nhãn "Có" và "Không" và mỗi nhãn chỉ dùng một lần. Người dùng đổi nhãn của đường giữa "Có" và "Không".
16. Chọn một nút hoặc một mũi tên, rồi nhấn Delete hoặc nút Xóa thì xóa. Xóa nút xóa luôn các mũi tên nối với nút đó.
17. Nhấp đúp vào nút để sửa chữ. Thoát bằng Esc (bỏ thay đổi) hoặc nhấp ra ngoài (giữ thay đổi). Thông số và thiết bị sửa ngay cạnh hộp.
18. Hoàn tác: Ctrl/Cmd+Z hoàn tác một thao tác gần nhất (thêm, xóa, kéo, nối, sửa chữ), và nhiều lần liên tiếp quay lui được từng bước trong phiên đang mở. Đóng trang là mất lịch sử hoàn tác. Làm lại bằng Ctrl/Cmd+Shift+Z. **Open question:** số bước hoàn tác tối đa (đề xuất 30).
19. Canvas cuộn và thu phóng được khi sơ đồ lớn hơn màn hình. Có nút "Vừa khung" đưa toàn bộ sơ đồ vào vùng nhìn.
20. Số nút tối đa mỗi flowchart: **Open question:** đề xuất 60 nút, 120 mũi tên. Vượt giới hạn thì không thêm được và người dùng thấy lý do.

### Lưu và xung đột

21. Thay đổi được lưu cùng cơ chế lưu mẫu hiện có, không có nút lưu riêng cho flowchart. Người dùng thấy trạng thái "đang lưu", "đã lưu" hoặc "lưu lỗi".
22. Hai người sửa cùng workspace: người lưu sau gặp báo xung đột như cơ chế hiện có ("Dữ liệu đã thay đổi ở nơi khác. Tải lại để xem bản mới."), việc lưu dừng lại, và không bao giờ ghi đè im lặng bản của người kia. Sơ đồ đang vẽ vẫn nằm trên màn hình cho tới khi tải lại, và vẫn xuất được PNG, PDF để không mất công vẽ. Sửa ngày 2026-11-28 theo hiện trạng code: cơ chế hiện có không có nút giữ bản của mình hay xem khác biệt, và xung đột xảy ra ở mức toàn workspace. **Open question:** có cần làm "giữ bản của tôi" cho flowchart không (ngoài phạm vi MVP, cần chủ dự án quyết).
23. Mất mạng giữa chừng: sơ đồ đang vẽ vẫn giữ trên màn hình, báo lưu lỗi, và tự thử lại khi có mạng. Thoát trang khi còn thay đổi chưa lưu thì có cảnh báo.
24. Dữ liệu flowchart lưu có kiểm tra phía máy chủ: nút và mũi tên sai định dạng, tọa độ không phải số, chữ vượt giới hạn độ dài, hoặc mũi tên trỏ tới nút không tồn tại thì bị từ chối, không lưu. **Open question:** độ dài tối đa của mỗi trường chữ (đề xuất 500 ký tự mỗi trường).
25. Chữ do người dùng nhập luôn hiện như chữ thuần, không bao giờ chạy như mã hay như định dạng web, cả trên canvas, trong PNG và trong PDF.

### Xem trên điện thoại

26. Màn hình hẹp (tối đa 860 px, khớp ngưỡng điện thoại của app; sửa ngày 2026-11-28 từ 768 px) hiện chế độ xem: vẽ đúng như trên máy tính, kéo để cuộn, chụm hai ngón để thu phóng, có nút "Vừa khung". Không có thanh công cụ sửa, không kéo được nút, không nối được mũi tên.
27. Chế độ xem hiện dòng nói rõ "Mở trên máy tính để chỉnh sửa". Mẫu chưa có flowchart thì hiện thông báo trống cùng dòng này, không hiện canvas rỗng khó hiểu.
28. Chế độ xem vẫn xuất được PNG và PDF.

### Xuất PNG và PDF

29. Xuất PNG: ảnh chứa toàn bộ sơ đồ (không phụ thuộc vùng đang nhìn hay mức thu phóng), nền trắng, chữ đọc rõ. Tên file gồm tên mẫu và ngày.
30. Xuất PDF: một trang chứa toàn bộ sơ đồ, thu nhỏ vừa trang nếu cần, hướng trang tự chọn theo hình dạng sơ đồ. Chữ trong PDF là chữ thật, chọn và sao chép được. **Open question:** làm bằng in của trình duyệt hay thư viện riêng; quyết định ở tech spec.
31. Xuất không đổi dữ liệu, không ghi gì lên máy chủ. Sơ đồ trống thì nút xuất bị tắt và nói lý do.
32. Chữ tiếng Việt có dấu hiện đúng trong PNG và PDF.

### Trạng thái, trợ năng, hiệu năng

33. Mọi thao tác chính có cách làm bằng bàn phím: chọn nút (Tab), di chuyển nút (phím mũi tên, Shift+mũi tên đi nhanh), sửa chữ (Enter), xóa (Delete), hoàn tác. Nút và mũi tên có tên đọc được cho trình đọc màn hình ("Bước 3: ly tâm, nối tới Bước 4"). Màu không phải cách duy nhất để phân biệt loại nút.
34. Canvas với số nút tối đa vẫn kéo thả mượt, không giật rõ rệt trên máy tính văn phòng thông thường. **Open question:** ngưỡng đo cụ thể ở tech spec.
35. Khi tải flowchart lỗi (mạng, dữ liệu hỏng), người dùng thấy thông báo, các phần còn lại của trang mẫu vẫn dùng được, và dữ liệu hỏng không bị ghi đè khi lưu mẫu.
36. Người dùng không dùng flowchart không thấy thay đổi nào ở các tính năng hiện có: lưu mẫu, lịch sử mẫu, tệp đính kèm, mời thành viên, khóa revision vẫn chạy như trước.

## Open questions tổng hợp

- Hình của nút sản phẩm so với quyết định (mục 8).
- Số bước hoàn tác tối đa (mục 18).
- Số nút và mũi tên tối đa (mục 20).
- Độ dài tối đa mỗi trường chữ (mục 24).
- Cách xuất PDF (mục 30).
- Ngưỡng hiệu năng cụ thể (mục 34).
