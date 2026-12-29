# Tiêu chí nghiệm thu: tự chỉnh bố cục bảng Thí nghiệm

Trạng thái: chủ dự án đã duyệt, gồm L1 đến L55 và C1 đến C12 (chat 2026-12-27: "Duyệt"). L56 đến L59 là phần bổ sung, đã duyệt sau đó cùng ngày (chat 2026-12-27: "Ghi duyệt L56 đến L59"). Viết trước khi viết mã. Sau bước 3: L8, L12, L16, L17 đạt (L16 so HTML với `39964f6`); sau bước 4: thêm L26, L27, L28 đạt (L28: số mới hiện sau khi tải lại, như hiện nay); L18–L25, L29, L31 mới kiểm một phần; các ca còn lại `[chưa]`. `[đạt]` nghĩa là đạt đủ mọi cách kiểm đã ghi, trên bản dựng sạch và cơ sở dữ liệu thử. Hành vi: `PRODUCT.md`. Kế hoạch: `TECH.md`. Quyết định: D-81.

Cột "Mục" trỏ tới quy tắc R, câu hỏi Q hoặc trường hợp biên trong `PRODUCT.md`, hoặc mối nguy M ở dưới. Cột "Bước" là bước trong `TECH.md`.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Gửi, mở, trả lời một lần gửi; lược đồ; danh sách thông báo (bước 6, 7) | R1 | Đổi lược đồ cơ sở dữ liệu và thêm chỗ kiểm quyền |
| Mã bố cục, vẽ bảng, thanh chỉnh, hộp thoại (bước 2 đến 5) | R3 | Chỉ đổi cách một người nhìn bảng |

Đề xuất: mọi ca phải đạt trước khi bật cấu hình, kể cả phần R3, vì bước 3 đụng đường vẽ bảng của mọi người. Chỉ dùng dữ liệu thử; test không dùng `DATABASE_URL`. Chủ dự án kiểm tay các ca R1.

## Mối nguy

| ID | Ai và bằng cách nào | Hậu quả |
|---|---|---|
| M1 | Người không xem được dự án gửi yêu cầu ngoài giao diện, hoặc đoán mã của một lần gửi | Lộ tên trường, tạo thông báo cho người lạ |
| M2 | Người nhận đã mất quyền xem dự án nhưng còn thông báo | Lộ mã bố cục |
| M3 | Người gửi hoặc người dán mã đặt mã HTML hay CSS vào tên, tên trường, màu | Mã chạy trên máy người khác, hoặc che mất nút và số liệu |
| M4 | Một người gửi liên tục | Làm đầy chuông thông báo của người khác |
| M5 | Mã hoặc yêu cầu sai dạng, quá lớn | Bảng không mở được, máy chủ chậm |
| M6 | Tên cột trùng tên có sẵn của JavaScript | Bảng lỗi, cột bị mất |
| M7 | Người dùng dán mã ra AI bên ngoài | Lộ mã mẫu, số liệu, tên người |
| M8 | Bố cục làm lệch tiêu đề và ô, hoặc ô bị sửa khi đang chỉnh | Người dùng đọc sai hoặc sửa nhầm số liệu |

## Mã bố cục

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L1 | R13 | Ví dụ ở màn hình 2 đọc được; ghi lại rồi đọc lại ra cùng một bố cục và cùng một mã | Test đơn vị | 2 | [đạt] |
| L2 | R18 | Mục vắng mặt không được ghi ra mã và giữ kiểu mặc định | Test đơn vị | 2 | [đạt] |
| L3 | Giới hạn | Lề trong 0 và 32, cỡ chữ 10 và 22, độ rộng 60 và 400, tên 1 và 60 ký tự, mã đúng 10.000 ký tự: nhận. Ngoài mỗi mốc một đơn vị, số lẻ, số âm: từ chối | Test đơn vị | 2 | [đạt] |
| L4 | Lỗi | Mã sai báo số dòng và lý do; bố cục trước đó giữ nguyên. Ô mã trống thì khóa "Dùng mã này" | Test đơn vị, Kiểm tay | 2, 5 | [chưa] |
| L5 | R13, M5 | Mục lạ, khóa lạ, thiếu ngoặc, cột lặp lại, chuỗi không đóng: từ chối, không áp dụng một phần | Test đơn vị | 2 | [đạt] |
| L6 | M3 | Màu khác dạng sáu chữ số (`red`, `#fff`, `url(...)`, `#ffffff;position:fixed`) và đường kẻ ngoài ba giá trị: từ chối | Test đơn vị | 2 | [đạt] |
| L7 | M6 | Trường tên `constructor`, `__proto__`, `toString` được xếp, ẩn, đổi độ rộng đúng như trường khác | Test đơn vị | 2 | [đạt] |
| L8 | R3 | Mã ẩn "Mã mẫu" hoặc đặt nó sau cột khác: "Mã mẫu" vẫn hiện và đứng đầu | Test đơn vị | 2, 3 | [đạt] |
| L9 | R4 | Cột không có trong `row` lẫn `hide`, kể cả trường tạo sau, hiện ở cuối | Test đơn vị, Kiểm tay | 2, 3 | [chưa] |
| L10 | R5 | Mã nhắc trường dự án không có: bỏ qua cột đó và báo tên. Trường ở bước đang thu gọn và trường đang ẩn không bị báo là không có. Trường bị xóa sau này: cột biến mất, mở bảng không báo lỗi | Test đơn vị, Kiểm tay | 2, 3, 5 | [chưa] |
| L11 | R6 | Đổi tên chỉ đổi trên bảng của người đó; rê chuột hoặc chọn cột thấy tên gốc; tên tự đặt không bị dịch; trường riêng không đổi tên được | Test đơn vị, Kiểm tay | 3, 4 | [chưa] |
| L12 | R20 | Hai trường có tên hiện ra giống hệt: một dòng mã áp dụng cho cả hai, hai cột đứng cạnh nhau | Test đơn vị | 2, 3 | [đạt] |
| L13 | R12, M7 | "Sao chép mã" và "Sao chép cho AI" chỉ có tên cột, cách trình bày và bảng hướng dẫn. Dự án thử có mã mẫu, số liệu, tên người dễ nhận ra: không chuỗi nào xuất hiện | Test đơn vị | 2, 5 | [chưa] |
| L14 | R13, M3 | Tên và tên trường là `<img src=x onerror=alert(1)>` hoặc có dấu nháy: hiện thành chữ ở bảng, hộp thoại mã, "Mẫu của tôi", thông báo và xem thử, không chạy mã | Test đơn vị, Kiểm tay | 3, 5, 7 | [chưa] |
| L15 | Q5 | Đưa mã và bảng hướng dẫn cho một AI thật, dán mã trả về: dùng được, hoặc báo đúng dòng sai | Kiểm tay | 5 | [chưa] |

## Bảng và thanh chỉnh

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L16 | Biên, M8 | Chưa chỉnh lần nào: HTML bảng giống hệt trước khi tách ô, với dự án có trường riêng, bước đã khóa, "Tóm tắt" và nhiều quy trình | So HTML trước và sau | 3 | [đạt] |
| L17 | M8 | Đổi thứ tự và ẩn cột: mỗi ô đứng dưới đúng tiêu đề; nhập ở ô đã đổi chỗ thì ghi đúng trường, đúng mẫu; nhãn ô nhập giữ đúng tên trường | Test đơn vị, Kiểm tay | 3 | [đạt] |
| L18 | R2, M8 | Đang chỉnh: gõ, dán từ Excel, dán mẫu, menu chuột phải và phím hoàn tác đều không đổi số liệu | Kiểm tay | 4 | [chưa] |
| L19 | R7 | Có cột ẩn thì "Tùy chỉnh" ghi đúng số cột ẩn | Kiểm tay | 3, 4 | [chưa] |
| L20 | R8 | Lần chỉnh đầu bắt đầu từ cột đang ẩn và mật độ hàng hiện tại; mật độ "Gọn" ghi `padding: 3` | Test đơn vị, Kiểm tay | 4 | [chưa] |
| L21 | R9 | Đang dùng bố cục riêng: nút chọn cột và mật độ hàng được thay; thu phóng và vị trí quy trình như cũ. "Tóm tắt" và "Theo mẫu" không đổi | Kiểm tay | 4 | [chưa] |
| L22 | R10 | Nền tối, nền sáng, ở cả hai giao diện: chữ đọc được; màu bước, ô khóa, ô xám giữ nguyên | Ảnh chụp | 3, 4 | [chưa] |
| L23 | R11 | Hoàn tác và làm lại khi đang chỉnh chỉ đổi bố cục; mất sau Xong hoặc Hủy; danh sách hoàn tác chung không thêm dòng | Test đơn vị, Kiểm tay | 4 | [chưa] |
| L24 | R18, Trạng thái | Xong khi chưa đổi gì: bảng không đổi. Hủy trả về đúng bố cục trước. "Về mặc định" giữ nguyên "Mẫu của tôi" | Test đơn vị, Kiểm tay | 4 | [chưa] |
| L25 | R21 | Cột 60 px và cỡ chữ 22: nội dung cuộn ngang trong ô, mọi nút và ô nhập còn dùng được | Ảnh chụp, `npm run check:clipped` | 3, 4 | [chưa] |
| L26 | Biên | 375 px và 320 px: đổi thứ tự bằng nút mũi tên; nút từ 44 px; thanh chỉnh không tràn ngang; cột "Mã mẫu" đứng yên | Đo và ảnh chụp | 4 | [đạt] |
| L27 | Q4, Biên | Người chỉ xem chỉnh được bố cục, ô số liệu vẫn không sửa được. Dự án lưu trữ: chỉnh được, không hỏi khôi phục | Kiểm tay | 4 | [đạt] |
| L28 | Biên | Người khác lưu số liệu khi đang chỉnh: số mới hiện, bố cục đang chỉnh không mất | Kiểm tay, hai trình duyệt | 4 | [đạt] |
| L29 | D2 | Chỉnh bố cục không tạo lần lưu dự án, không vào lịch sử. Người khác mở cùng dự án vẫn thấy bảng của họ | Test đơn vị, Kiểm tay | 3, 4 | [chưa] |
| L30 | Biên | Hai thẻ: lần Xong sau cùng được giữ. Hai người dùng trên một trình duyệt không thấy bố cục của nhau | Test đơn vị, Kiểm tay | 3 | [chưa] |
| L31 | Lỗi, Biên | Trình duyệt không lưu được: có thông báo, bố cục còn đến khi tải lại. Mã đã lưu bị hỏng: bảng mặc định, báo một lần, vẫn nhập được số liệu | Test đơn vị, Kiểm tay | 3, 4 | [chưa] |
| L32 | Giới hạn, Q3 | "Mẫu của tôi" nhận đúng 20 mẫu, mẫu thứ 21 bị từ chối; lưu ở dự án này, chọn được ở dự án khác | Test đơn vị, Kiểm tay | 5 | [chưa] |
| L33 | Tốc độ | 30 mẫu, 5 bước, 20 trường: thời gian vẽ sau khi tách ô và khi dùng bố cục riêng không chậm hơn trước quá 10% (đề xuất) | Đo trước và sau, cùng máy | 3 | [chưa] |

## Cấu hình

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L34 | R1 | Vắng `TABLE_LAYOUT` hoặc giá trị khác `true`: `features.tableLayout` là `false`; không có nút, hộp thoại, thông báo; bảng mặc định | Test đơn vị, Kiểm tay | 2, 4 | [chưa] |
| L35 | R1, M1 | Tắt: cả ba đường dẫn trả 404; `layout_share` không có trong danh sách và số chưa đọc | Test máy chủ | 6 | [chưa] |
| L36 | R1 | Tắt rồi bật: bố cục và lần gửi đã lưu trở lại | Test máy chủ, Kiểm tay | 6, 7 | [chưa] |

## Gửi và nhận

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L37 | Q1, Q2 | Gửi cho một người: người đó có một thông báo, xem thử chưa đổi gì; bấm Dùng mới đổi; người gửi sửa sau đó không đổi bảng người nhận | Test máy chủ, Kiểm tay hai tài khoản | 6, 7 | [chưa] |
| L38 | R14 | Danh sách người nhận chỉ có người xem được dự án, không có chính mình; không có ai thì ghi "Chưa có ai khác xem được dự án này." | Kiểm tay | 7 | [chưa] |
| L39 | R15 | Gửi lại khi lần trước còn chờ: còn một dòng, chưa đọc, lên đầu. Hai yêu cầu cùng lúc cũng còn một dòng | Test máy chủ | 6 | [chưa] |
| L40 | R16 | Dùng khi đã có bố cục riêng: bố cục cũ vào "Mẫu của tôi" trước. "Mẫu của tôi" đã đầy: yêu cầu xóa một mẫu, bố cục cũ chưa bị thay. Máy chủ lỗi rồi bấm lại: không tạo mẫu trùng | Test đơn vị, Kiểm tay | 7 | [chưa] |
| L41 | R17 | Bỏ qua: người gửi không nhận thông báo | Test máy chủ | 6 | [chưa] |
| L42 | Lỗi | Gửi hỏng: "Chưa gửi được. Thử lại.", nội dung đã nhập còn nguyên | Kiểm tay | 7 | [chưa] |
| L43 | Biên | Dự án đã xóa: "Dự án này không còn." Người gửi đã xóa tài khoản: vẫn dùng được, tên ghi "Người dùng đã xóa" | Test máy chủ, Kiểm tay | 6, 7 | [chưa] |

## Ca phải bị từ chối ở máy chủ

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L44 | M1 | Chưa đăng nhập gọi một trong ba đường dẫn: bị từ chối, không có gì đổi | Test máy chủ | 6 | [chưa] |
| L45 | M1, R14 | Người gửi hoặc người nhận không xem được dự án, kể cả người ở không gian làm việc khác: 403, không tạo thông báo, câu trả lời không lộ tên dự án hay tên trường | Test máy chủ | 6 | [chưa] |
| L46 | M1 | Người không phải người nhận, kể cả người gửi và quản trị lab, mở hoặc trả lời một lần gửi: 404 | Test máy chủ | 6 | [chưa] |
| L47 | M2 | Người nhận mất quyền rồi mở: 403, không kèm mã, hiện "Bạn không còn quyền xem dự án này." Trả lời lần gửi đó cũng bị từ chối | Test máy chủ, Kiểm tay | 6, 7 | [chưa] |
| L48 | M2 | Danh sách thông báo không kèm mã của bất kỳ lần gửi nào | Test máy chủ | 6 | [chưa] |
| L49 | M5 | Tự gửi cho mình, tên trống hoặc quá 60, mã quá 10.000 hoặc không đọc được, sai kiểu dữ liệu, thân quá lớn: bị từ chối, không tạo dòng | Test máy chủ | 6 | [chưa] |
| L50 | R19, M4 | Lần gửi thứ 20 trong một giờ được nhận, lần 21 trả 429, kể cả khi gửi lại cho cùng người | Test máy chủ | 6 | [chưa] |
| L51 | Trạng thái | Trả lời lần gửi đã trả lời: 409; trạng thái ngoài "đã dùng" và "đã bỏ qua": 400 | Test máy chủ | 6 | [chưa] |

## Chặn mã độc: tiêu chí viết mã

Nguyên tắc: mã bố cục là dữ liệu không tin được, dù đến từ ô dán mã, trình duyệt (`localStorage`), "Mẫu của tôi" hay người khác gửi. Nó chỉ được đọc bằng bộ đọc riêng, không bao giờ được chạy, và không được ghép thẳng vào HTML hay CSS.

### Chỗ dễ thành vấn đề

| Chỗ | Vấn đề | Tiêu chí |
|---|---|---|
| Vẽ tiêu đề cột, hộp thoại, thanh xem thử bằng `innerHTML` (`project.ts`, `field-cells.ts`, `dialogs/table-layout.ts`, `table-layout-bar.ts`) | Tên tự đặt chèn thẻ hoặc thuộc tính; thuộc tính `data-act` giả sẽ được bộ bắt nhấp chung ở `events-click.ts` coi là lệnh thật | C3 |
| Màu, độ rộng, lề, cỡ chữ đặt lên bảng | Chính sách bảo mật ở `server/http-headers.ts` chặn mã chạy trong trang nhưng cho phép `style` viết thẳng (`unsafe-inline`), nên không chặn được mã CSS | C4 |
| Đọc bố cục đã lưu trong trình duyệt | Nội dung có thể đã bị sửa, hoặc do bản cũ ghi | C2 |
| Máy chủ nhận một lần gửi | Gửi thẳng không qua giao diện; `jsonBody` nhận tới 5 MB | C6, C7 |
| Giới hạn 20 lần gửi (R19) | R15 thay dòng cũ, nên đếm dòng `notifications` sẽ đếm thiếu: gửi lại mãi không bị chặn | C8 |
| Dòng thông báo (`noteHtml` ở `project-access-pure.ts`) và bộ dịch `i18n.ts` | Tên bố cục, tên người gửi chèn mã hoặc bị dịch thành chữ khác | C3, C9 |
| "Sao chép cho AI" | Tên trường do người khác đặt có thể chứa câu lệnh nhắm vào AI | C5, C11 |

### Tiêu chí

| ID | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|
| C1 | Bộ đọc trong `table-layout.ts` chỉ nhận đúng các mục trong bảng hướng dẫn. Không dùng `eval`, `new Function`, `JSON.parse` rồi tin kết quả. Kiểm độ dài 10.000 ký tự trước khi đọc; thời gian đọc tăng đều theo độ dài. Sai một chỗ thì từ chối cả mã | Test đơn vị, gồm mã rác 10.000 ký tự xong dưới 50 ms (đề xuất) | 2 | [đạt] |
| C2 | Mọi nguồn (dán, `localStorage`, "Mẫu của tôi", máy chủ) đi qua cùng một hàm đọc và kiểm trước khi dùng | Test đơn vị với dữ liệu lưu bị sửa tay | 2, 3 | [chưa] |
| C3 | Mọi chữ từ người dùng ghép vào HTML, kể cả trong thuộc tính, đi qua `esc()` hoặc đặt bằng `textContent`. Không ghép tên vào tên thẻ, tên lớp, `id`, `data-*` điều khiển, bộ chọn CSS | Test đơn vị: đưa `"><img src=x onerror=alert(1)>` và `" data-act="x` vào mọi hàm vẽ mới | 3, 4, 5, 7 | [chưa] |
| C4 | Kiểu dáng chỉ đặt từ giá trị đã kiểm (số nguyên trong giới hạn, `#` và sáu chữ số, từ trong danh sách), bằng `style.setProperty`. Không ghép chuỗi CSS từ mã, không tạo thẻ `<style>` từ mã. Đối chiếu cột theo số thứ tự, không đưa tên trường vào CSS | Test đơn vị, xem lại mã | 3 | [chưa] |
| C5 | Tên hiển thị, tên bố cục, tên trường trong mã: từ chối ký tự điều khiển, xuống dòng và ký tự đảo chiều chữ; dấu nháy trong chuỗi được thoát khi ghi ra mã | Test đơn vị: đọc, ghi, đọc lại không sinh thêm mục | 2 | [đạt] |
| C6 | Máy chủ giới hạn thân yêu cầu gửi ở 64 KB, kiểm kiểu từng khóa, từ chối khóa lạ, đọc mã bằng cùng mô-đun rồi lưu mã do mô-đun ghi lại, không lưu chuỗi gốc | Test máy chủ | 6 | [chưa] |
| C7 | Máy chủ tự lấy người gửi từ phiên đăng nhập và tên dự án từ cơ sở dữ liệu, không tin giá trị do yêu cầu gửi lên. Câu SQL chỉ dùng tham số. Ba đường dẫn đi sau kiểm nguồn gốc ở `server.ts` | Test máy chủ, gồm yêu cầu khác nguồn gốc bị 403 | 6 | [chưa] |
| C8 | Đếm R19 theo người dùng bằng bộ đếm riêng, không đếm dòng thông báo | Test máy chủ: 21 lần gửi lại cùng người, lần 21 trả 429 | 6 | [chưa] |
| C9 | Chữ của người dùng trong thông báo và xem thử có `translate="no"` | Test đơn vị, kiểm tay bản tiếng Anh | 7 | [chưa] |
| C10 | Tên cột làm khóa thì dùng `Map` hoặc `Object.hasOwn` | Test đơn vị (L7) | 2 | [đạt] |
| C11 | Mã do AI trả về được xử lý như mã dán: không tin hơn | Kiểm tay (L15) | 5 | [chưa] |
| C12 | Kiểm mã độc trên bản dựng chạy bằng máy chủ, không phải `vite dev`, để có chính sách bảo mật; bảng điều khiển trình duyệt không báo vi phạm và không có yêu cầu mạng nào sinh ra từ mã bố cục | Kiểm tay | 5, 7 | [chưa] |

## Phát hành

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L52 | Lược đồ | Chạy lược đồ hai lần không lỗi; thông báo `project_changes_batch` và `access_request` có từ trước còn nguyên và vẫn hiện | Test máy chủ | 6 | [chưa] |
| L53 | Ngôn ngữ | Mọi chữ mới có bản tiếng Anh; tên tự đặt và tên trường không bị dịch | `npm run check:i18n`, kiểm tay | 8 | [chưa] |
| L54 | Sao lưu | Sao lưu `memory` và `uploads`, khôi phục vào cơ sở dữ liệu trống, đối chiếu số dự án và số mẫu. Làm trước khi áp dụng bước 6 vào dữ liệu thật, có chủ dự án duyệt | Kiểm tay | 6 | [chưa] |
| L55 | Quay lui | Trên dữ liệu thử: tắt cấu hình thì bảng và chuông như trước. Về bản mã cũ sau khi xóa các dòng `layout_share`: chuông và số chưa đọc đúng | Kiểm tay | 8 | [chưa] |

## Bổ sung

| ID | Mục | Tiêu chí | Cách kiểm | Bước | Trạng thái |
|---|---|---|---|---|---|
| L56 | Tiếp cận | Chỉ dùng bàn phím: mở "Chỉnh bố cục", đổi thứ tự, ẩn và hiện lại cột, đổi độ rộng, dán mã, gửi, Xong và Hủy. Luôn thấy đang đứng ở nút nào; sau mỗi lần đổi, vị trí đó không nhảy về đầu trang | Kiểm tay | 4, 5, 7 | [chưa] |
| L57 | R10 | Nền trắng, đen, xám giữa (`#777777`) và một màu đậm, ở cả giao diện sáng và tối: chữ trong ô thường và chữ tiêu đề có độ tương phản ít nhất 4,5:1 với nền. Bổ sung số đo cho L22 | Test đơn vị, đo trên trang | 2, 3, 4 | [chưa] |
| L58 | Trình duyệt | Chỉnh, bấm Xong rồi tải lại, sao chép và dán mã, gửi và nhận: chạy đúng trên Chrome, Safari, Firefox bản hiện hành và trên một điện thoại thật | Kiểm tay | 5, 7, 8 | [chưa] |
| L59 | R15, Trạng thái | Gửi lại cho cùng người sau khi họ đã Dùng hoặc Bỏ qua: tạo lần gửi mới đang chờ, chưa đọc; lần cũ giữ nguyên trạng thái và nội dung | Test máy chủ | 6 | [chưa] |

## Lệnh kiểm

- `npm run check` trước mỗi commit; `npm run test:db` và `npm run test:project-access` ở bước 6 và 8, trên cơ sở dữ liệu thử.
- `npm run check:density` và `npm run check:clipped` ở bước 4, 5 và 8.
- Trước khi bật cấu hình: một lượt kiểm riêng cả tính đúng và bảo mật, do người hoặc phiên không viết mã đó thực hiện.
