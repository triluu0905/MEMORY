# Kế hoạch kỹ thuật: kiểu bảng "Theo mẫu" (chỉ đọc)

Trạng thái: nháp, chưa duyệt, chưa viết mã. Hành vi: `PRODUCT.md`. Kiểm: `ACCEPTANCE.md`. Quyết định: D-72.

## Thiết kế

| Tệp | Loại | Nội dung |
|---|---|---|
| `src/lib/sample-view.ts` | mới | Hàm thuần: nhóm theo mẫu, cột, đơn vị, dòng tổng, trung bình (R1 đến R8) |
| `src/workspace/project/sample-view.ts` | mới | Vẽ bảng chỉ đọc; dùng lớp riêng, không `table.lab tr[data-sid]`, để menu dòng và chép mẫu không kích hoạt |
| `src/styles/sample-view.css` | mới | Bảng, cột đứng yên, 375px |
| `project/project.ts`, `project/output.ts`, `events/actions/output.ts` | sửa | Nút chế độ thứ ba, thu gọn mẫu |
| `samples/paste-grid-ui.ts` | sửa | Không nhận dán ở chế độ này |
| `src/lib/language-map.json` | sửa | Chữ tiếng Anh |

Lựa chọn "Theo mẫu" lưu trong `localStorage` theo người dùng và dự án; không ghi vào `S.open`. Không đổi máy chủ, lược đồ, hay kiểu dữ liệu dự án.

## Các bước

| Bước | Việc | Kiểm | Tiêu chí |
|---|---|---|---|
| 1 | Hàm dựng bảng và test với số liệu aspirin | Test đơn vị, thêm vào `tests/test-list.mjs` | S2 đến S6 |
| 2 | Vẽ bảng, nút chế độ, nhớ lựa chọn, chặn dán | `npm run check`, ảnh máy tính và 375px | S1, S7, S9 |
| 3 | Tiếng Anh, đo 30 mẫu, cập nhật `ACCEPTANCE.md`, `APP_MAP.md`, yêu cầu chức năng | `npm run check`, `npm run check:density` | S8, S9 |

## Quay lui

Bỏ nút chế độ là quay về như cũ. Dữ liệu dự án không bị chạm.
