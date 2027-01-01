# Tiêu chí nghiệm thu: trường tự tạo theo bước

Trạng thái: chủ dự án đã duyệt (chat 2026-12-27). Viết trước khi viết mã. `[đạt]` nghĩa là đạt đủ mọi cách kiểm đã ghi, trên bản dựng sạch và cơ sở dữ liệu thử (2026-12-27: `npm run check`, `npm run test:db`, trình duyệt ở 1280px, 375px, 320px). Mọi tiêu chí đã đạt; F49 ghi lần sao lưu ngày 2026-12-27, sao lưu lại nếu phát hành sau ngày đó. Giới hạn đã biết ở bản tiếng Anh: nếu một trường trùng tên nhãn có sẵn (ví dụ "Nồng độ"), nhãn có sẵn đó trong lịch sử mẫu và tiêu đề cột tệp xuất có thể vẫn là tiếng Việt. Hành vi: `PRODUCT.md`. Kế hoạch: `TECH.md`.

Cột "Mục" trỏ tới quy tắc R, câu hỏi Q hoặc trường hợp biên trong `PRODUCT.md`, hoặc mối nguy M ở dưới.

## Mức rủi ro

| Phần | Mức | Lý do |
|---|---|---|
| Lưu, kiểm ở máy chủ, xóa trường, Thùng rác, dán, quyền | R1 | Có thể mất hoặc lộ số liệu thí nghiệm |
| Bảng, "Theo mẫu", Output, tệp xuất, lịch sử | R2 | Sai một số là người dùng đọc sai kết quả |
| Chữ, bố cục | R3 | Hiển thị |

Vì có phần R1, mọi tiêu chí phải đạt, không chấp nhận "một phần" khi phát hành. Chủ dự án kiểm tay các ca R1. Chỉ dùng dữ liệu thử; test không dùng `DATABASE_URL`.

## Mối nguy

| ID | Ai và bằng cách nào | Hậu quả |
|---|---|---|
| M1 | Người không có quyền sửa, hoặc người ở business khác, gửi yêu cầu ngoài giao diện | Sửa hoặc lộ số liệu |
| M2 | Hai người cùng sửa một dự án | Mất số của người lưu trước |
| M3 | Người có quyền sửa đặt mã HTML vào tên, đơn vị, giá trị | Mã chạy trên máy người khác |
| M4 | Người có quyền sửa đặt công thức vào tên hoặc giá trị | Công thức chạy khi người khác mở tệp xuất |
| M5 | Yêu cầu sai dạng hoặc quá lớn | Dự án không mở được, máy chủ chậm |
| M6 | Mã trường trùng tên có sẵn của JavaScript | Bảng lỗi, kiểm "có giá trị" sai |

## Dữ liệu và máy chủ

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F1 | R1 | Thêm trường ở bước có mẫu: mọi mẫu có ở bước đó có ô trống; mẫu thêm sau cũng có; mẫu không có ở bước thì không có ô, đem sang bước thì có | Test đơn vị, Kiểm tay | [đạt] |
| F2 | Biên | Mở dự án cũ chưa có trường: bảng như trước, không phát sinh lần lưu, dữ liệu gửi lên không có khóa mới | Test đơn vị, Kiểm tay | [đạt] |
| F3 | R4 | Lưu rồi tải lại: `12`, `12,5`, `12.5`, `-3`, `0`, `<0,5`, `không đo` còn đúng chữ đã gõ. `0` được tính là có giá trị | Test đơn vị, Test máy chủ | [đạt] |
| F4 | R4 | Xóa hết chữ trong ô: khóa giá trị biến mất, trường được coi là chưa có giá trị ở lần thử đó | Test đơn vị | [đạt] |
| F5 | R5 | Đổi tên trường: mọi giá trị giữ nguyên, tên mới hiện ở bảng, Output và tệp xuất | Test đơn vị, Kiểm tay | [đạt] |
| F6 | R3 | Chặn tên trống và trùng tên sau khi bỏ khác biệt hoa thường và dấu cách thừa, kể cả trùng với trường đã ẩn; dòng lỗi chưa được lưu | Test đơn vị | [đạt] |
| F7 | R6 | Trường đã có giá trị: ô đơn vị bị khóa. Xóa hết giá trị thì sửa được | Test đơn vị, Kiểm tay | [đạt] |
| F8 | R8 | Ẩn rồi hiện lại: giá trị trở lại đủ. Khi ẩn, trường không có ở bảng, Output, tệp xuất, danh sách dán; lịch sử cũ vẫn còn | Test đơn vị, Kiểm tay | [đạt] |
| F9 | Biên | Không xóa được trường khi giá trị chỉ còn ở: lần thử đang thấy, mẫu đã bỏ khỏi bước, mẫu trong Thùng rác. Mỗi trường hợp một ca | Test đơn vị | [đạt] |
| F10 | Biên | Xóa bước rồi khôi phục từ Thùng rác: trường và giá trị trở lại đủ | Test đơn vị | [đạt] |
| F11 | Biên | Đổi thứ tự bước: trường và giá trị đi theo bước | Test đơn vị | [đạt] |
| F12 | Biên | Giá trị không còn định nghĩa trường: không hiện cột, vẫn còn sau khi lưu và tải lại | Test đơn vị, Test máy chủ | [đạt] |
| F13 | R13 | Mỗi việc thêm, sửa, ẩn, xóa, chép, đổi thứ tự, nhập giá trị hoàn tác và làm lại được; các ô khác không đổi | Test đơn vị | [đạt] |
| F14 | R19 | Lịch sử ghi tên trường, giá trị cũ và mới. Đổi tên hoặc đổi thứ tự trường không tạo dòng lịch sử mẫu. Thêm hoặc ẩn trường có một dòng ở Hoạt động | Test đơn vị, Kiểm tay | [đạt] |
| F15 | Giới hạn | Đúng 20 trường, tên 60, đơn vị 20, giá trị 40 ký tự thì nhận; hơn một thì giao diện chặn và báo | Test đơn vị | [đạt] |

## Bảng và hộp thoại

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F16 | R2 | Hai bước mở có trường cùng tên, cùng đơn vị: một cột. Cùng tên khác đơn vị: hai cột. Thứ tự cột đúng quy tắc | Test đơn vị | [đạt] |
| F17 | R2 | Bước không có trường: ô nền xám, không nhập được. Thu gọn bước: cột chỉ của bước đó biến mất, cột chung vẫn còn | Test đơn vị, Kiểm tay | [đạt] |
| F18 | R4 | Gõ `<0,5`: hiện "Không phải số" ngay, con trỏ không nhảy, giá trị vẫn lưu | Kiểm tay | [đạt] |
| F19 | R7 | Đổi thứ tự bằng kéo tay nắm và bằng phím mũi tên cho cùng kết quả; tay nắm giữ được tiêu điểm | Kiểm tay | [đạt] |
| F20 | R9 | Chép từ quy trình khác (D-88; trước là từ bước khác): chỉ chép trường đang dùng, không chép giá trị; báo số trường trùng tên đã bỏ qua; sửa trường ở bước này không đổi bước kia. Chép quá 20 trường thì không chép gì và báo | Test đơn vị, Kiểm tay | [đạt] |
| F21 | R10 | Nhân bản quy trình: đủ trường kể cả trường ẩn, không có giá trị; sửa bản sao không đổi bản gốc | Test đơn vị | [đạt] |
| F22 | R12 | Lần thử đã Xong: ô bị khóa; vẫn thêm và ẩn trường được | Kiểm tay | [đạt] |
| F23 | R14 | Từng nút cột ở Tùy chỉnh ẩn đúng cột của nó, nhất là "Hình ảnh" và "Ghi chú", khi có 0, 1 và 3 cột trường. "Trường riêng" tắt mọi cột trường | Kiểm tay | [đạt] |
| F24 | R15 | "Tóm tắt" có các cột trường, không ô nào sửa được | Kiểm tay | [đạt] |
| F25 | Màn hình | Ba trạng thái trống, có dữ liệu, lỗi của bảng và hộp thoại đúng như đặc tả | Kiểm tay, ảnh chụp | [đạt] |
| F26 | Biên | Ở 375px và 320px: bảng cuộn ngang, cột Mã mẫu đứng yên; hộp thoại không tràn ngang; tay nắm và nút từ 44px | Đo và ảnh chụp | [đạt] |
| F27 | Tốc độ | 30 mẫu, 5 bước, 20 trường mỗi bước: vẽ bảng "Đầy đủ" không quá 200 ms trên máy của chủ dự án | Đo trên bản thử | [đạt] trung vị 171 đến 173 ms trong ba lượt đo, mỗi lượt 8 lần vẽ; lần chậm nhất 216 ms. Trước khi tối ưu khoảng 229 ms (máy chủ dự án, đang chạy nhiều ứng dụng khác, 2026-12-27) |

## Xem, xuất và dán

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F28 | R16 | "Theo mẫu": cột trường nằm sau Kết quả, trước Ghi chú. Dòng tổng lấy số ở bước sau cùng có ghi | Test đơn vị | [đạt] |
| F29 | R16, Q3 | Trung bình bỏ qua chữ không phải số và ghi rõ mẫu chưa tính; `12,5` và `12.5` là cùng một số | Test đơn vị | [đạt] |
| F30 | R17 | Output có trường đang dùng kèm đơn vị; lần thử chỉ có giá trị trường vẫn hiện | Test đơn vị, Kiểm tay | [đạt] |
| F31 | R17 | CSV và XLSX: mỗi trường một cột sau các cột có sẵn; cột cũ giữ đúng vị trí và nội dung; dự án chưa có trường cho tệp như trước | Test đơn vị, mở tệp XLSX thật | [đạt] |
| F32 | R17 | Báo cáo: trường là dòng "tên: giá trị đơn vị" trong ô Kết quả | Kiểm tay | [đạt] |
| F33 | R18 | Dán từ Excel: đoán đúng trường theo tiêu đề; ô trống không xóa giá trị; không tự tạo trường; không ghi vào lần thử đã Xong | Test đơn vị | [đạt] |
| F34 | R18 | Mẫu ghép cột đã lưu có trường không thuộc bước đích: không chọn sẵn trường đó, không ghi nhầm vào trường khác | Test đơn vị | [đạt] |
| F35 | R11 | Dán mẫu sang quy trình khác: giá trị đi theo tên và đơn vị; phần còn lại không dán và thông báo đúng số lượng | Test đơn vị, Kiểm tay | [đạt] |
| F36 | R20 | Mọi chữ mới có bản tiếng Anh. Trường tên "Ghi chú" hoặc đơn vị "phút" không bị dịch | `npm run check:i18n`, kiểm tay | [đạt] |

## Ca phải bị từ chối

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F37 | M1 | Người chỉ xem gửi thẳng yêu cầu sửa trường và giá trị: 403, dữ liệu trong cơ sở dữ liệu không đổi | Test máy chủ | [đạt] |
| F38 | M1 | Người ở business khác gửi yêu cầu vào dự án này: bị từ chối, câu trả lời không lộ tên trường hay giá trị | Test máy chủ | [đạt] |
| F39 | M1 | Bị thu quyền khi hộp thoại đang mở: lần lưu sau bị từ chối và có thông báo | Test máy chủ, Kiểm tay | [đạt] |
| F40 | M2 | Người A nhập giá trị, người B ẩn hoặc xóa trường từ bản cũ hơn: B nhận 409, giá trị của A còn nguyên | Test máy chủ | [đạt] |
| F41 | M3 | Tên trường, đơn vị và giá trị là `<img src=x onerror=alert(1)>` hoặc có dấu nháy: hiện thành chữ ở bảng, hộp thoại, Output, lịch sử, Hoạt động và báo cáo, không chạy mã | Test đơn vị, Kiểm tay | [đạt] |
| F42 | M4 | Tên trường hoặc giá trị bắt đầu bằng `=`, `+`, `@`, ký tự tab, hoặc `-` mà không phải số (ví dụ `-1+1`): bảng tính mở CSV hoặc XLSX không chạy công thức. Số âm như `-3` vẫn là số | Test đơn vị, mở tệp thật | [đạt] |
| F43 | M5 | Máy chủ trả 400 và không lưu gì với từng dạng sai: hơn 20 trường, trùng mã, khóa lạ, tên trống, vượt độ dài, `hidden` sai kiểu, giá trị là số hoặc mảng | Test máy chủ | [đạt] |
| F44 | M5 | Các dạng sai trên nằm trong Thùng rác (mẫu, quy trình, bước) cũng bị từ chối | Test máy chủ | [đạt] |
| F45 | M6 | Mã trường `__proto__` bị từ chối; mã `constructor` không làm hỏng bảng và không bị coi là có giá trị | Test đơn vị, Test máy chủ | [đạt] |
| F46 | Biên | Dự án lưu trữ: mở hộp thoại hoặc nhập giá trị thì hỏi khôi phục trước; chọn giữ nguyên thì không có gì đổi | Kiểm tay | [đạt] |
| F47 | Biên | Chế độ chỉ xem: không có nút `Trường`, ô trường là chữ | Kiểm tay | [đạt] |

## Phát hành

| ID | Mục | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|---|
| F48 | Quay lui | Trên dữ liệu thử: lưu bằng bản mới, mở và sửa bằng bản trước, mở lại bằng bản mới; trường và giá trị còn đủ | Test máy chủ, Kiểm tay | [đạt] |
| F49 | Sao lưu | Sao lưu `memory` và `uploads`, khôi phục vào cơ sở dữ liệu trống, đối chiếu số dự án và số mẫu. Làm trước khi áp dụng, có chủ dự án duyệt | Kiểm tay | [đạt] 2026-12-27, chủ dự án duyệt trong chat. Bản sao lưu `memory-20261227-155954-step-fields`; khôi phục khớp 31 bảng (2710 dòng, so cả nội dung), 22 dự án, 43 mẫu, 18 tệp. Quy tắc kiểm mới nhận đủ 22 dự án thật |

## Lệnh kiểm

- `npm run check` trước mỗi commit; `npm run test:db` ở bước 3 và bước 8, trên cơ sở dữ liệu thử.
- `npm run check:density` và `npm run check:clipped` ở bước 5.
- Trước khi phát hành: một lượt kiểm riêng cả tính đúng và bảo mật, do người hoặc phiên không viết mã đó thực hiện.
