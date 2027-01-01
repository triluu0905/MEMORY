# Tiêu chí nghiệm thu: danh mục dùng chung của lab

Trạng thái: chủ dự án đã duyệt (chat 2026-12-28), viết trước khi có mã. Theo [PRODUCT.md](PRODUCT.md) và [TECH.md](TECH.md). Cột Trạng thái: `[chưa]`, `Đạt` kèm cách kiểm, `Hỏng`.

Dữ liệu thử: lab A (một quản trị, một thành viên), lab B (một quản trị), một người chỉ có không gian cá nhân. Chỉ dùng CSDL thử.

D1 và D3 theo T1.

## A. Quyền và cách ly

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| A1 | Quản trị lab A thêm, sửa, xóa trường và loại, lưu đầu báo cáo | Test máy chủ | Đạt: `tests/lab-catalog-server.mjs` |
| A2 | Thành viên lab A đọc được; mọi đường ghi trả 403, dữ liệu không đổi | Test máy chủ | Đạt: test máy chủ |
| A3 | Người ngoài lab gọi đường theo lab nhận 404; theo mã không gian nhận 403, không lộ nội dung | Test máy chủ | Đạt: test máy chủ |
| A4 | Quản trị lab B sửa hoặc xóa mã mục của lab A nhận 404 | Test máy chủ | Đạt: test máy chủ |
| A5 | Chưa đăng nhập, hoặc nguồn không tin cậy: bị từ chối | Test máy chủ | Đạt: test máy chủ |
| A6 | Lab bị tạm khóa: đọc được, ghi nhận 403 | Test máy chủ | Đạt: test máy chủ |
| A7 | Không gian cá nhân nhận danh mục rỗng | Test máy chủ | Đạt: test máy chủ |
| A8 | Người thuộc hai lab, mở dự án lab B chỉ thấy danh mục lab B (R7) | Test máy chủ, Kiểm tay | Phần máy chủ đạt; kiểm tay [chưa] |

## B. Dữ liệu và giới hạn

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| B1 | Áp lược đồ hai lần lên bản sao dữ liệu cũ: số dòng và nội dung bảng cũ không đổi | Test máy chủ | Đạt: test máy chủ; thêm lần chạy tay trên CSDL thử dựng bằng lược đồ cũ có dữ liệu |
| B2 | "Điện áp · V" và " điện  áp · V" là trùng; "M" và "m" là hai đơn vị khác; µ và μ là một (R8) | Test đơn vị | Đạt: test máy chủ |
| B3 | Hai yêu cầu cùng thêm một trường cùng lúc: một thành công, một nhận 409 | Test máy chủ | Đạt: test máy chủ |
| B4 | Mục thứ 101 (trường) và 31 (loại) bị từ chối, kể cả khi gửi cùng lúc | Test máy chủ | Đạt: test máy chủ |
| B5 | Tên, đơn vị, ba ô đầu báo cáo quá giới hạn hoặc sai kiểu bị từ chối | Test máy chủ | Đạt: test máy chủ |
| B6 | Loại riêng trùng tên loại có sẵn bị từ chối; ẩn "Khác" bị từ chối | Test máy chủ | Đạt: test máy chủ |
| B7 | Xóa lab thì danh mục của lab đó mất theo, lab khác còn nguyên | Test máy chủ | Đạt: test máy chủ |

## C. Trường của bước

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| C1 | Chọn gợi ý tạo trường mới có đúng tên và đơn vị (R1) | Test đơn vị, Kiểm tay | Đạt: `tests/lab-catalog.mjs`; kiểm tay chọn gợi ý, dữ liệu lưu đúng tên và đơn vị |
| C2 | Bước đã có trường trùng tên, kể cả đang ẩn: không gợi ý (R2) | Test đơn vị | Đạt: `tests/lab-catalog.mjs`; kiểm tay gõ cùng tên khác hoa thường và đơn vị thì không gợi ý |
| C3 | Bước đã đủ 20 trường: không thêm được từ gợi ý | Test đơn vị | Đạt: `tests/lab-catalog.mjs`; kiểm tay đủ 20 trường thì báo giới hạn |
| C4 | Sửa hoặc xóa mục trong danh mục: dự án, mẫu, tệp xuất không đổi (R3) | Test máy chủ, Kiểm tay | Đạt phần dự án: `tests/lab-catalog-server.mjs` và kiểm tay; tệp xuất chưa mở thử |
| C5 | Danh mục trống: không có dòng gợi ý. Tải lỗi: vẫn tự gõ và lưu được | Kiểm tay | Đạt: kiểm tay (giả lập danh mục trống và lỗi tải) |
| C6 | Người được cấp quyền sửa dùng được gợi ý; người chỉ xem không có nút "Trường" | Kiểm tay | Đạt: kiểm tay (chủ dự án thấy gợi ý; người chỉ xem không có nút) |

## D. Loại phân tích

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| D1 | Ô chọn khi tạo có: loại có sẵn chưa ẩn, loại của lab, "Khác" cuối (R4) | Test đơn vị, Kiểm tay | Đạt: `tests/lab-catalog.mjs`; thử trên trình duyệt 2026-12-29 |
| D2 | Kết quả mang loại đã ẩn hoặc đã xóa vẫn hiện, lọc được, sửa được mà không đổi loại (R5) | Test đơn vị, Kiểm tay | Đạt: test đơn vị; thử trên trình duyệt 2026-12-29 (lọc và sửa tên kết quả mang loại đã xóa, tải lại vẫn giữ loại) |
| D3 | Xóa một kết quả, lab xóa loại đó, người dùng hoàn tác: lưu được | Test máy chủ | Đạt: `tests/lab-catalog-server.mjs` |
| D4 | Máy chủ từ chối loại rỗng, dài hơn 30 ký tự, không phải chuỗi, có ký tự điều khiển | Test máy chủ | Đạt: test máy chủ, `tests/analysis-units.mjs` |
| D5 | Loại tên `"><img src=x onerror=alert(1)>` hiện đúng như chữ ở ô chọn, thanh lọc, thẻ kết quả, báo cáo | Test đơn vị, Kiểm tay | Đạt ô chọn, thanh lọc, thẻ kết quả (đơn vị và trình duyệt). Báo cáo xuất không chứa kết quả phân tích nên không kiểm được |
| D6 | Tên loại của lab không bị dịch khi đổi sang tiếng Anh | Test đơn vị | Đạt: test đơn vị; thử giao diện tiếng Anh |
| D7 | Kết quả phổ cũ (XRD, FTIR, Raman) vẫn vẽ đúng nhãn trục | Kiểm tay | Đạt XRD (nhãn trục đúng trên trình duyệt). FTIR, Raman [chưa] thử tay |

## E. Đầu báo cáo

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| E1 | Có "Tên lab": đầu trang, chân trang báo cáo và dòng "Phòng lab" trong XLSX dùng tên đó (R6) | Test đơn vị, Kiểm tay | Đạt: test đơn vị; thử trên trình duyệt 2027-01-01 (đầu trang, chân trang, dòng "Phòng lab"). Chờ chủ dự án kiểm tay |
| E2 | "Tên lab" trống: đầu ra giống hệt hiện nay, kể cả khi hai ô kia có chữ (T2) | Test đơn vị | Đạt: test đơn vị; thử trên trình duyệt giống đầu ra cũ |
| E3 | Bỏ dấu "Phòng thí nghiệm" thì ẩn cả đơn vị chủ quản, tên lab, địa chỉ | Test đơn vị | Đạt: test đơn vị; thử trên trình duyệt |
| E4 | Chữ dài tối đa không đè lên ngày lập, cả bản xem trước và bản in | Kiểm tay | Đạt một phần: bản xem trước với chữ dài tối đa không đè. Chưa in ra PDF thật |
| E5 | Ba ô chứa ký tự HTML hiện như chữ; ô bắt đầu bằng `=` không chạy công thức khi mở XLSX | Test đơn vị, Kiểm tay | Đạt một phần: test đơn vị; chữ HTML hiện như chữ; tệp XLSX ghi `=` dạng chữ, không có công thức. Chưa mở bằng Excel |
| E6 | Tải danh mục lỗi: báo cáo vẫn xuất được, có một dòng báo ở cột tùy chọn | Kiểm tay | Đạt: giả lỗi tải trên trình duyệt, có dòng báo, nút xuất vẫn bấm được |

## F. Giao diện chung

| ID | Tiêu chí | Cách kiểm | Trạng thái |
|---|---|---|---|
| F1 | Mục "Danh mục của lab" đúng ba trạng thái: trống, có dữ liệu, lỗi; mất mạng giữ chữ đang gõ | Kiểm tay | Đạt: trang lab có dữ liệu; lỗi lưu giữ chữ đang gõ ở loại phân tích và đầu báo cáo; trường của bước đã kiểm tay ở bước 2 |
| F2 | Thành viên thấy bảng, không có nút sửa | Kiểm tay | Đạt: thành viên thấy trường, loại phân tích, đầu báo cáo và không có nút hay ô sửa (2027-01-01) |
| F3 | Rộng 320px và 375px: không tràn ngang ở trang lab và hộp thoại trường | Kiểm tay | Đạt: 375px và 320px ở trang lab, hộp thoại trường, hộp thoại phân tích, đầu báo cáo (2027-01-01) |
| F4 | Đủ chữ tiếng Anh | `npm run check:i18n` | Đạt: `npm run check:i18n`; xem bản tiếng Anh các màn của tính năng (2027-01-01) |
| F5 | `npm run check` và `npm run test:db` qua | Chạy lệnh | Đạt 2027-01-01 trên bản sao mã: `npm run check` cả năm phần; `npm run test:db` không ca rớt trên CSDL thử trống. Trên CSDL thử còn dữ liệu cũ, `tests/project-batches.mjs` rớt một ca |

## Cổng trước khi phát hành

- [ ] Nhóm A đến F đạt, có ghi cách kiểm.
- [ ] Chủ dự án kiểm tay A8, C4, D2, E1.
- [ ] Sao lưu CSDL thật và khôi phục thử trước khi áp lược đồ.

Ghi nhận 2026-12-28: lược đồ mới (bảng `lab_catalog`, ba cột đầu báo cáo) đã vào CSDL thật lúc 17:52 do ứng dụng được khởi động lại trong khi mã đang viết. Cổng sao lưu ở trên chưa được làm trước lần áp này; chờ chủ dự án quyết.
