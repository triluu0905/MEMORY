# Tiêu chí nghiệm thu: quyền theo dự án và trang Workspace

Trạng thái: viết trước khi code (Gate 3), 2026-11-29, chủ sản phẩm duyệt cùng ngày. Đã code và chạy trên DB thử (xem cột Trạng thái; chạy lại toàn bộ 2026-12-07). Thiết kế: `TECH.md`. Nguồn yêu cầu: FR-PA-01 đến FR-PA-14 trong `Memory Functional Requirements.md`, quyết định D-27 trong `Memory Decision Log.md`. FR-PA-13 (giao bước) làm ở `app/specs/project-tasks/` (D-51, D-54), không có ca ở đây.

Quy tắc đọc cột Trạng thái: `[chưa]` chưa chạy, `Đạt` kèm cách kiểm, `Hỏng`, `Chưa kiểm`. Mỗi ca ghi rõ kiểm bằng gì (Q5).

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Chặn ghi theo dự án trên `PUT /api/workspace`, bảng `project_members`, cấp và thu hồi quyền, tiếp quản dự án mồ côi, gán chủ cho dự án có sẵn | R1 | Đổi ai được sửa gì, mất hoặc ghi đè dữ liệu, thay đổi schema |
| Lưu gộp theo dự án (ba chiều theo mã băm từng dự án), xung đột theo dự án | R1 | Có thể ghi đè hoặc làm mất thay đổi của người khác |
| Xin quyền sửa, duyệt, thông báo cho chủ | R1 cho kiểm tra ai được duyệt; R2 cho phần còn lại | Duyệt sai là cấp quyền sai |
| Mục "Workspace", "Theo dõi", mục "Dự án" chỉ của tôi, số liệu tổng quan | R2 | Luồng chính của tính năng |
| Chữ, bố cục, màn hình nhỏ | R3 | Hiển thị |

Phần lẫn nhiều mức lấy mức cao nhất. Tách phần giao diện ra khi có thể phát hành riêng.

## Danh sách mối đe dọa (Q7)

Viết trước code. Mỗi dòng có ít nhất một ca phủ định bên dưới.

| Mã | Ai gửi gì | Hậu quả nếu không chặn | Ca phủ |
|---|---|---|---|
| T1 | Thành viên gửi blob sửa dự án của người khác | Ghi đè dữ liệu người khác | P4, P5, P6, P7 |
| T2 | Client gửi trường chủ hoặc danh sách thành viên trong blob để tự nhận quyền | Tự cấp quyền | P2 |
| T3 | Dùng id dự án của người khác khi tạo dự án mới | Chiếm dự án | P11 |
| T4 | Người được cấp cấp tiếp, hoặc người không phải chủ duyệt yêu cầu | Leo thang quyền | P8, P15 |
| T5 | Tài khoản business khác đoán id dự án, id yêu cầu, id thông báo | Rò chéo business | P3, P15, P25 |
| T6 | Viewer, thành viên bị xóa, business bị khóa vẫn ghi được | Ghi sai quyền | P1, P9 |
| T7 | Tên dự án hoặc tên người chứa mã HTML | Chạy mã trên trang người khác | P23 |
| T8 | Gửi dồn yêu cầu xin quyền hoặc cấp quyền | Làm tràn thông báo | P24 |
| T9 | Chủ cuối rời đi, dự án không còn chủ | Dự án không ai quản | P13 |
| T10 | Migration gán chủ làm đổi hoặc mất dữ liệu | Mất dữ liệu thật | P14 |

## Tiêu chí nghiệm thu

| ID | FR | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| P1 | FR-PA-01 | Thành viên (không phải viewer) tạo dự án thì thành chủ: có dòng `project_members`. Viewer tạo dự án nhận 403 và blob không đổi | `tests/project-access.mjs` | [qua 2026-11-29, trên DB thử] |
| P2 | FR-PA-04 | Blob do client gửi có trường chủ, `members`, `ownerId` ở cấp dự án bị bỏ qua hoặc bị từ chối. Chủ chỉ đọc từ bảng `project_members` | Test API, mỗi trường một ca | [qua 2026-11-29, trên DB thử] |
| P3 | FR-PA-02 | Mọi thành viên workspace đọc đủ mọi dự án. Người ngoài workspace nhận cùng câu trả lời với "workspace không tồn tại". Admin hệ thống không đọc được nội dung | `tests/business-access.mjs` mở rộng | [qua 2026-11-29, trên DB thử] |
| P4 | FR-PA-03 | Người không phải chủ, không được cấp, không phải admin business gửi blob sửa nội dung dự án người khác: 403, blob lưu không đổi, revision không tăng | `tests/project-access.mjs` | [qua 2026-11-29, trên DB thử] |
| P5 | FR-PA-03 | Cùng người đó đổi tên, đổi thứ tự, đổi trạng thái, lưu trữ, xóa, di chuyển dự án người khác: mỗi thao tác một ca, đều 403 | Test API, mỗi thao tác một ca | [qua 2026-11-29, trên DB thử] |
| P6 | FR-PA-03 | Sửa gián tiếp bị chặn: thêm dự án con, sửa mẫu, quy trình, flowchart, ghi chú, gắn file đính kèm vào dự án người khác (việc tải tệp lên là thao tác cấp workspace, việc gắn vào dự án là sửa blob): 403 | Test API và test đường tải file | [qua phần blob 2026-11-29; phần đường tải tệp còn lại ở bước 3] |
| P7 | FR-PA-03 | Blob gồm một thay đổi hợp lệ (dự án của mình) và một thay đổi không hợp lệ (dự án người khác): từ chối toàn bộ, không lưu một phần | Test API | [qua 2026-11-29, trên DB thử] |
| P8 | FR-PA-05 | Người được cấp sửa được đúng dự án được cấp, không sửa dự án khác, không cấp tiếp (403), không xóa dự án (403) | Test API | [qua 2026-11-29, trên DB thử] |
| P9 | FR-PA-03 | Admin business sửa được mọi dự án. Thành viên bị xóa mất quyền ở lần lưu kế tiếp. Business bị khóa: không ai ghi được, kể cả chủ, mọi người vẫn đọc được | Test API | [qua 2026-11-29, trên DB thử] |
| P10 | FR-PA-06 | Dự án con thừa quyền sửa từ cha. Di chuyển dự án con giữa hai cha khác chủ cần quyền ở cả hai, thiếu một bên thì 403 | Test API và test đơn vị hàm so sánh | [qua 2026-11-29, trên DB thử] |
| P11 | FR-PA-03 | Dự án mới trong blob có id trùng id dự án đang có của người khác bị từ chối. Dự án mới hợp lệ có chủ là người lưu, không phải người nêu trong blob | Test API | [qua 2026-11-29, trên DB thử] |
| P12 | FR-PA-05 | Chủ cấp, đổi, thu hồi quyền. Thu hồi có hiệu lực ở lần lưu kế tiếp. Chỉ cấp được cho thành viên workspace; người ngoài nhận 404. Viewer workspace không được cấp quyền sửa (chủ sản phẩm chốt 2026-11-29) | Test API | [qua 2026-11-29, trên DB thử] |
| P13 | FR-PA-07 | Chủ rời business hoặc bị xóa: admin business tiếp quản, không dự án nào không có chủ. Không có admin để tiếp quản thì chặn việc xóa hoặc rời | Test API, đường rời và đường xóa thành viên | [qua 2026-11-29, trên DB thử] |
| P14 | FR-PA-07 | Gán chủ cho dự án có sẵn chạy lặp lại không đổi kết quả. Số dự án, nội dung blob, số mẫu trước và sau giống nhau. Mọi dự án có ít nhất một chủ (một hoặc nhiều, D-51) | Chạy trên bản sao DB, so băm blob trước và sau | [qua 2026-12-07: `tests/project-backfill.mjs` chạy lặp không thêm dòng, `workspaces.data` không đổi, trên DB thử. Chưa chạy trên bản sao DB thật] |
| P15 | FR-PA-10 | "Xin quyền sửa" gửi thông báo đúng chủ. Một cặp (người, dự án) chỉ có một yêu cầu đang chờ. Chủ đồng ý tạo dòng `project_members`, từ chối thì không. Người khác duyệt, hoặc tự duyệt yêu cầu của mình: 403. Id yêu cầu của business khác: cùng câu trả lời "không tìm thấy" | Test API | [qua 2026-11-29, trên DB thử] |
| P16 | FR-PA-08 | Người khác sửa dự án thì chủ nhận **một** thông báo cho cả đợt làm việc (xem P28), không phải mỗi lần lưu. Chủ tự sửa không tự nhận. Thông báo không đến người ngoài workspace | Test API, kiểm tay hai tài khoản | [qua 2026-11-29, trên DB thử] |
| P17 | FR-PA-08 | Ghi thông báo lỗi không làm mất bản lưu đã thành công, và lưu thất bại không hiện "đã lưu" (Q4) | Test API giả lỗi bảng thông báo | [qua 2026-11-29, trên DB thử] |
| P18 | FR-PA-09 | Mục "Dự án" chỉ hiện dự án của tôi. Mục "Workspace" hiện mọi dự án, tìm và lọc theo chủ, trạng thái. Mở dự án người khác ở chế độ chỉ xem. Bỏ qua giao diện và gọi API trực tiếp vẫn bị chặn | Kiểm tay trên trình duyệt, test API | [đạt 2026-11-30: kiểm tay trên trình duyệt, Bob chỉ thấy dự án của mình ở "Dự án", Workspace hiện cả bốn, dự án Alice mở chỉ xem, PUT trực tiếp sửa dự án Alice trả 403] |
| P19 | FR-PA-11 | "Theo dõi" ghim và bỏ ghim dự án người khác, không cấp quyền sửa. Dự án đang theo dõi bị xóa hoặc lưu trữ không gây lỗi trang. Danh sách theo dõi của một người không lộ cho người khác | Test API, kiểm tay | [đạt 2026-11-30: Theo dõi và Bỏ theo dõi chạy, không cấp quyền sửa; theo dõi dự án đã bị xóa không gây lỗi trang, dự án biến mất khỏi danh sách; danh sách chỉ của người đó. Chưa thử dự án lưu trữ] |
| P20 | FR-PA-12 | Số liệu tổng quan và thông báo chỉ tính dự án của tôi (không tính dự án đang theo dõi, chủ sản phẩm chốt 2026-11-29) | Kiểm tay với dữ liệu hai người | [một phần: dự án theo dõi không vào cây "Dự án" của chủ và test đơn vị isMine; số liệu trang Tổng quan chưa đối chiếu bằng mắt] |
| P21 | FR-PA-14 | Hai người sửa hai dự án khác nhau của cùng workspace cùng lúc: cả hai lần lưu thành công, blob cuối chứa cả hai thay đổi, không có 409 | `tests/integration.mjs` mở rộng, kiểm tay hai tab | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P29 | FR-PA-14 | Hai người sửa **cùng** một dự án cùng lúc: người lưu sau nhận 409 nêu đúng mã dự án xung đột, cả lần lưu bị từ chối (không lưu một phần), trang giữ bản đang làm. Dự án khác trong cùng lần lưu không bị ảnh hưởng khi lưu lại | Test API, kiểm tay hai tab | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P30 | FR-PA-14 | Bản cũ của client chứa bản sao cũ của dự án người khác nhưng client không sửa dự án đó: máy chủ giữ bản mới nhất của dự án đó, không bị ghi đè lùi | Test API với blob cũ đặt sẵn | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P31 | FR-PA-14 | Người A xóa dự án X trong khi người B (được cấp) sửa X: lần lưu đến sau bị 409 với mã X, không mất thay đổi của B và không hồi sinh X im lặng | Test API cả hai thứ tự | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P32 | FR-PA-14 | Hai người cùng tạo dự án mới hoặc đổi thứ tự: cả hai dự án mới có mặt, không trùng mã, thứ tự cuối xác định và giống nhau ở lần đọc sau | Test API | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P33 | FR-PA-14 | Gộp không vượt quyền: kết quả gộp vẫn qua kiểm tra P4 đến P7 trên **phần client thay đổi**. Client không dùng được đường gộp để sửa dự án người khác | Test API, chạy lại P4 đến P7 với blob cũ | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P34 | FR-PA-14 | Client cũ không gửi mã băm gốc: máy chủ dùng kiểm tra revision toàn workspace như trước (409 khi revision lệch), không gộp | Test API | [qua 2026-11-29, trên DB thử; chạy lại 2026-12-07] |
| P28 | FR-PA-08 | **Đợt làm việc và thông báo gộp.** Mỗi lần lưu của người khác ghi một dòng thay đổi (dự án, người sửa, thời điểm, phần đã đổi). Đợt kết thúc khi người sửa không lưu thêm trong 15 phút, hoặc đăng xuất, hoặc rời trang (tín hiệu `pagehide`, chỉ để đóng đợt sớm). Đợt dài quá 2 giờ thì đóng và mở đợt mới. Khi đóng đợt, chủ nhận đúng một thông báo: tên người sửa, dự án, số lần lưu, phần đã đổi (mẫu, quy trình, flowchart, tệp), khoảng thời gian. Các ca: (a) 10 lần lưu trong 5 phút rồi im: một thông báo sau 15 phút im; (b) rời trang: một thông báo ngay, không chờ 15 phút; (c) đóng tab đột ngột hoặc mất mạng không gửi được tín hiệu: vẫn có thông báo nhờ hết 15 phút im; (d) hai người cùng sửa một dự án: hai thông báo riêng, mỗi người một đợt; (e) một người sửa hai dự án của hai chủ: mỗi chủ nhận thông báo riêng của dự án mình; (f) sau khi đóng đợt, lưu tiếp mở đợt mới; (g) máy chủ khởi động lại giữa đợt: đợt đang mở vẫn được đóng và thông báo đúng một lần, không mất, không trùng | Test API với đồng hồ giả, test hàm đóng đợt chạy hai lần liên tiếp (không gửi trùng), kiểm tay bằng cách đóng tab | [qua 2026-11-29, trên DB thử] |
| P22 | Q6 | Trang Workspace và hộp thoại cấp quyền: không tràn ngang ở 320 và 375 px, ô nhập từ 16 px, nút từ 44 px khi cảm ứng, thử tên dự án và email dài không có chỗ ngắt | Đo trên trình duyệt, tài khoản `zz-`. Ghi `not measured` nếu chưa đo | [đạt một phần 2026-11-30: đo ở 320 và 375 px trên trang Workspace, trang dự án chỉ xem, chuông thông báo, hộp thoại cấp quyền: không tràn ngang, ô nhập 16 px, nút 44 px, tên dài tự ngắt. Nút đóng hộp thoại cũ là 34 px, đã sửa lên 44 px, chưa đo lại. Chưa thử email dài] |
| P23 | T7 | Tên dự án, tên chủ, nội dung thông báo chứa `<img onerror>` hiện thành chữ thuần ở trang Workspace, danh sách thông báo, hộp thoại cấp quyền | Test đơn vị hàm dựng giao diện, kiểm tay | [đạt 2026-11-30: test đơn vị và kiểm tay, tên dự án, tên người, thông báo, hộp thoại chứa <img onerror> hiện thành chữ, không có thẻ img và không chạy mã] |
| P24 | T8 | Xin quyền và cấp quyền có giới hạn tần suất và kích thước. Vượt giới hạn: từ chối, thông báo không tràn | Test API | [qua 2026-11-29, trên DB thử] |
| P25 | T5 | Tài khoản business B không đọc, ghi, cấp, xin quyền, theo dõi, duyệt trên dự án của business A, kể cả khi biết id | `tests/business-access.mjs` mở rộng | [qua 2026-11-29, trên DB thử] |
| P26 | hồi quy | Bộ test cũ chạy lại không đổi: `test:unit`, `test:integration`, `test:access`, `tests/sample-history.mjs`, `tests/flowchart-*.mjs`. D-26 giữ nguyên: editor đổi người phụ trách bước vẫn 403 | Chạy toàn bộ | [qua 2026-12-07: unit 107, integration, access, sample-history và flowchart (53), 8 suite phân quyền, trên DB thử] |
| P27 | hồi quy | Workspace chưa có dòng `project_members` (dữ liệu trước khi chạy migration) vẫn mở được, hiển thị đúng chủ theo FR-PA-07 và không lỗi | Test API với dữ liệu cũ đặt sẵn | [qua 2026-12-07: `tests/project-backfill.mjs`, trên DB thử] |

## Ngoài phạm vi

- FR-PA-13 và đổi FR-PC-07: chủ sản phẩm làm sau.
- Mức "chỉ đọc toàn business": không cần, trưởng lab dùng admin business.
- Quyền đọc theo dự án: không có, mọi thành viên workspace đọc hết.

## Cách lưu gộp theo dự án (chốt 2026-11-29)

- Máy chủ giữ mã băm nội dung từng dự án trong bảng `project_state(workspace, project_id, hash, rev)`.
- Client gửi kèm mã băm gốc của từng dự án lúc nó tải về.
- Với mỗi dự án trong blob gửi lên: nếu client không đổi (khớp mã băm gốc) thì giữ bản của máy chủ. Nếu client đổi và mã băm gốc khớp bản máy chủ thì nhận thay đổi. Nếu client đổi nhưng mã băm gốc lệch bản máy chủ thì dự án đó xung đột.
- Có xung đột ở bất kỳ dự án nào: từ chối cả lần lưu bằng 409, nêu các mã dự án xung đột. Không lưu một phần.
- Dự án mới được thêm theo mã. Thứ tự cây do máy chủ gộp, không tính là xung đột.
- Kiểm tra quyền (P4 đến P7) áp lên phần client thay đổi, trước khi gộp.
- Chi tiết thuật toán thuộc `TECH.md`, viết sau khi duyệt tiêu chí này.

## Câu hỏi mở

1. Hai ngưỡng của P28 (15 phút im, 2 giờ tối đa) là đề xuất, chủ sản phẩm chỉnh được.
2. Thông báo chỉ hiện trong ứng dụng ở bản đầu. Gửi thêm email dùng `email_outbox` có sẵn thì chọn sau.
3. Các bảng khác dùng revision workspace (lịch sử mẫu, tệp đính kèm) có cần mã băm theo dự án không. Kiểm khi viết `TECH.md`.

Đã chốt 2026-11-29: viewer workspace không được cấp quyền sửa; tổng quan không tính dự án theo dõi; thông báo cho chủ gộp theo đợt làm việc; xung đột revision xử lý bằng lưu gộp theo dự án.

## Điều kiện trước khi chạy trên DB thật

- Đổi schema (bảng `project_members`, `project_state`, bảng yêu cầu quyền, bảng theo dõi, bảng thay đổi cho thông báo gộp): backup mới, chứng minh khôi phục (Gate 6) trước, chủ dự án duyệt (D4 trong bảng quyết định).
- Migration gán chủ (P14) chạy thử trên bản sao DB thật trước, so băm blob trước và sau.
- Viết bước rollback bằng chữ trước khi áp dụng: gỡ bảng mới, mã cũ vẫn chạy được vì blob không đổi.
- Mọi test chạy trên DB tạm `memory-test-pg`, tài khoản `zz-`, mỗi lần một tệp (`--test-concurrency=1`). Không chạy trên DB thật.
- Chủ dự án tự kiểm tay mọi ca R1 trên trình duyệt (P1 đến P15, P25) trước khi phát hành. Cần kiểm thêm một lượt riêng (separate check pass) theo `PROJECT_WORKING_MODES`.
