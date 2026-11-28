# Tiêu chí nghiệm thu: flowchart quy trình thí nghiệm

Trạng thái: viết trước khi code (Gate 3). Tầng A (kiểm tra phía máy chủ), tầng B (xem và xuất) và tầng C (vẽ, sửa, hoàn tác, lưu) và tầng D (hoàn thiện, F21) xong 2026-11-28; chưa còn mục `[chưa]`, các mục "Một phần" ghi rõ phần chưa kiểm. Nguồn hành vi: `PRODUCT.md` cùng thư mục, cột "Mục" trỏ tới số mục ở đó.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Lưu flowchart vào dữ liệu mẫu, kiểm tra phía máy chủ, xung đột revision | R1 | Mất dữ liệu mẫu, dữ liệu hostile |
| Quyền xem và sửa, workspace bị khóa | R1 | Rò rỉ giữa business |
| Vẽ, sửa, hoàn tác, xuất PNG và PDF | R2 | Luồng chính của tính năng |
| Chế độ xem điện thoại, nhãn, giao diện | R3 | Hiển thị |

## Tiêu chí nghiệm thu

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F1 | 1, 36 | Mẫu cũ không có flowchart vẫn mở, lưu, có lịch sử như trước; mẫu mới có canvas trống | `tests/integration.mjs`, `tests/sample-history.mjs` chạy lại không đổi | Đạt (tầng A, 2026-11-28): `tests/integration.mjs`, `tests/sample-history.mjs` chạy lại, 26 của 26 qua 3 lần liên tiếp; mẫu mới có canvas trống thuộc giao diện, chưa làm |
| F2 | 2 | Sửa step của mẫu không đổi flowchart và ngược lại | Test API: lưu step rồi lưu flowchart, so từng phần | [chưa] |
| F3 | 3 | Xóa mẫu xóa luôn flowchart | Test API | Đạt (tầng A): `tests/integration.mjs`, lưu lại không có mẫu thì không còn `flow` |
| F4 | 4, 5, 7 | Người ngoài workspace bị từ chối với cùng câu trả lời như mẫu không tồn tại; người chỉ xem không ghi được; admin hệ thống không đọc được | `tests/business-access.mjs` mở rộng | Một phần: đường ghi chung đã có test người xem, người ngoài, admin hệ thống (`tests/business-access.mjs`); chưa có ca riêng gửi `flow` |
| F5 | 6 | Business bị khóa: đọc và xuất được, ghi bị từ chối, giao diện nêu lý do | Test API và kiểm tay | Một phần: khóa business đã có test ghi bị từ chối trên đường lưu chung; giao diện nêu lý do chưa làm |
| F6 | 8, 9 | Nút quyết định có tối đa hai đường ra; nút sản phẩm không có đường ra; gộp luồng và vòng lặp được chấp nhận | Test đơn vị trên hàm kiểm tra sơ đồ | Đạt phần máy chủ (tầng A): `tests/flowchart-units.mjs`; giao diện chưa làm |
| F7 | 14, 15 | Từ chối nối nút với chính nó, mũi tên trùng, đường ra thứ ba của quyết định, nhãn trùng | Test đơn vị | Đạt phần máy chủ (tầng A): `tests/flowchart-units.mjs`; chặn khi kéo nối trong giao diện chưa làm |
| F8 | 12, 13, 16, 17 | Thêm, kéo, nối, xóa, sửa chữ chạy đúng; xóa nút xóa mũi tên liên quan; mũi tên luôn dính vào nút khi kéo | Kiểm tay trên trình duyệt, một ca cho mỗi thao tác | Đạt (tầng C, 2026-11-28): kiểm tay trong trình duyệt tích hợp trên DB tạm: thêm ô, kéo ô, nối bằng chấm xanh và bằng form, xóa ô kèm mũi tên, sửa chữ; mỗi thay đổi lưu thành công. Chưa thử Safari |
| F9 | 18 | Hoàn tác và làm lại nhiều bước cho đủ năm loại thao tác; đóng trang mất lịch sử | Test đơn vị trên ngăn xếp hoàn tác, kiểm tay | Đạt: `tests/flowchart-model.mjs` (30 bước, redo xóa khi có thay đổi mới) và kiểm tay Ctrl+Z, Ctrl+Shift+Z, nút Hoàn tác sau khi xóa ô |
| F10 | 19, 20 | Thu phóng, "Vừa khung" đưa cả sơ đồ vào khung; vượt giới hạn nút không thêm được và báo lý do | Kiểm tay, test đơn vị | Đạt: kiểm tay thu phóng, "Vừa khung"; ô thứ 61 và mũi tên thứ 121 bị từ chối kèm lý do; `tests/flowchart-model.mjs` |
| F11 | 21, 22 | Lưu qua cơ chế hiện có; hai người sửa cùng mẫu, người sau gặp 409 và giữ nguyên bản đang vẽ, không ghi đè im lặng | `tests/integration.mjs` mở rộng, kiểm tay hai tab | Một phần: 409 và không ghi đè đã có test (`tests/integration.mjs`); phần giao diện thuộc tầng C |
| F12 | 23 | Mất mạng: sơ đồ còn trên màn hình, báo lỗi, thử lại khi có mạng; thoát trang khi chưa lưu có cảnh báo | Kiểm tay (tắt mạng trong trình duyệt) | Một phần: trạng thái lưu hiện trong khung, `beforeunload` có sẵn; chưa thử tắt mạng |
| F13 | 24 | Máy chủ từ chối: nút hoặc mũi tên sai định dạng, tọa độ không phải số, mũi tên trỏ nút không tồn tại, chữ quá dài, số nút vượt giới hạn | Test API, mỗi trường hợp một ca | Đạt (tầng A): `tests/flowchart-units.mjs` và `tests/integration.mjs` (400 và không lưu) |
| F14 | 25 | Chữ chứa thẻ HTML hoặc mã script hiện thành chữ thuần trên canvas, trong PNG, trong PDF; không chạy mã | Test đơn vị trên hàm dựng SVG, kiểm tay với chuỗi `<img onerror>` | Đạt phần xem và xuất (tầng B, 2026-11-28): `tests/flowchart-layout.mjs` (chữ độc hại là chuỗi thuần, mã dựng SVG không dùng `innerHTML`); kiểm tay trên trình duyệt với `<img onerror>`: hiện thành chữ, không chạy mã, PNG đúng. Mục ghi từ trình chỉnh sửa thuộc tầng C |
| F15 | 26, 27, 28 | Dưới 768 px: không có công cụ sửa, kéo và chụm hoạt động, dòng "Mở trên máy tính để chỉnh sửa", xuất vẫn dùng được | Kiểm tay ở 375×812 theo quy tắc Q6, đo bằng trình duyệt | Một phần (tầng B): kiểm tay ở 375×812: không tràn ngang, nút cao 44 px, dòng "Mở trên máy tính để chỉnh sửa", mẫu trống có thông báo và nút xuất tắt; kéo, lăn chuột, nút Vừa khung chạy (chụm hai ngón chưa thử trên máy thật). Chưa có công cụ sửa nên ca "không có công cụ sửa" chưa có gì để kiểm; chưa đo tay trên iOS ; tầng D: ở 375×812 nút đóng và nút −, + đã đủ 44×44 (sửa luật `pointer:coarse`), không tràn ngang, không có form hay chấm nối |
| F16 | 29, 31, 32 | PNG chứa toàn bộ sơ đồ bất kể mức thu phóng, nền trắng, tiếng Việt có dấu đúng; sơ đồ trống tắt nút xuất | Kiểm tay, mở file ảnh xuất ra | Đạt (tầng B, kiểm tay 2026-11-28): PNG 912×1336 (gấp đôi khung bao), góc trắng, tiếng Việt có dấu đúng, tên `M1-2026-11-28.png`; sơ đồ trống tắt nút xuất và nêu lý do |
| F17 | 30 | PDF một trang, đủ sơ đồ, chữ chọn và sao chép được | Kiểm tay, mở PDF, thử chọn chữ | Một phần (tầng B): đường in dựng đúng một SVG chứa chữ thật (`<text>`), `@page` khổ A4 theo tỉ lệ sơ đồ, dọn sạch sau khi in; hộp thoại in và file PDF thật chưa mở thử (khung trình duyệt không cho) |
| F18 | 33 | Chọn, di chuyển, sửa, xóa, hoàn tác bằng bàn phím; nút có tên cho trình đọc màn hình | Kiểm tay chỉ bằng bàn phím, quét cây trợ năng | Một phần: Tab tới ô và mũi tên, phím mũi tên 10 px và Shift 50 px, Enter sửa chữ, Delete xóa, Ctrl+Z hoạt động (kiểm bằng sự kiện bàn phím); ô và mũi tên có tên; chưa thử với trình đọc màn hình |
| F19 | 34 | 60 nút, 120 mũi tên kéo thả không giật rõ | Đo thời gian khung hình trên trình duyệt; ngưỡng chốt ở tech spec | Một phần: 60 ô, 120 mũi tên: vẽ lại trung bình 7 ms (JS), từ phím tới khung hình trung bình 50 ms trong khung trình duyệt tích hợp; chưa đo trên Chrome hoặc Safari thật, chưa chốt ngưỡng. 2026-11-28: video của chủ dự án cho thấy kéo ô chỉ cập nhật ~12 hình/giây (cách nhau 83 ms) dù sơ đồ chỉ 4 ô, còn kéo nền ~52 hình/giây; nguyên nhân nghi do dựng lại toàn bộ SVG mỗi lần chuột nhúc nhích. Đã sửa: khi kéo chỉ dịch ô bằng transform và đổi đầu mũi tên, tối đa một lần cập nhật mỗi khung hình, dựng lại đầy đủ một lần khi thả (kiểm tay: mũi tên bám ô, hoàn tác và làm lại đúng; chủ dự án thử lại trên trình duyệt của họ ngày 2026-11-28: mượt, chưa đo số hình) |
| F20 | 35 | Dữ liệu flowchart hỏng không làm hỏng trang mẫu và không bị ghi đè khi lưu mẫu | Test API với dữ liệu hỏng đặt sẵn | Một phần: dữ liệu `flow` hỏng bị từ chối khi lưu; chưa kiểm dữ liệu hỏng đã nằm sẵn trong DB khi tải (giao diện) |
| F21 | giao diện | Trang flowchart không dùng `alert`, `prompt`, `confirm` | `tests/business-units.mjs` mở rộng (quét nguồn) | Đạt (tầng D, 2026-11-28): `tests/flowchart-layout.mjs` quét `src/flowchart/*.ts`: không `alert/prompt/confirm`, không trình xử lý nội tuyến; kiểm tay: không vi phạm CSP khi mở khung |
| F22 | phản hồi 2026-11-28 | Đổi độ rộng ô bằng nút hoặc phím `[` `]`, trong giới hạn; dữ liệu `w` ngoài 100 đến 600 bị từ chối | `tests/flowchart-model.mjs`, kiểm tay | Đạt (kiểm tay trên desktop); chưa có thao tác kéo mép ô |
| F23 | phản hồi 2026-11-28 | Cuộn chuột hoặc touchpad thu phóng theo quãng cuộn, một nhịp nhỏ chỉ đổi dưới 1% | Kiểm tay | Đạt (một nhịp 4 đơn vị đổi khoảng 0,6%); chưa thử touchpad thật |
| F24 | phản hồi 2026-11-28 | Chọn ô trong "Nối tới" là nối ngay, không có nút Nối; Cmd/Ctrl+R tạo bước mới nối sẵn, Cmd/Ctrl+Shift+R tạo quyết định mới nối sẵn, hoàn tác một lần | Kiểm tay | Đạt (kiểm bằng phím thật và sự kiện); chưa thử Windows hay Firefox |

## Điều kiện trước khi chạy trên DB thật

- Nếu lưu flowchart đổi schema: backup mới và chứng minh khôi phục (Gate 6) trước, chủ dự án duyệt.
- Nếu lưu thêm vào cột jsonb sẵn có mà không đổi schema: vẫn cần backup, vì khối dữ liệu mẫu lớn lên và ghi sai là mất dữ liệu R1.
- Test chạy trên DB tạm `memory-test-pg`, không chạy trên DB thật.
