# Kế hoạch kỹ thuật: danh mục dùng chung của lab

Trạng thái: chủ dự án đã duyệt, T1 đến T3 theo đề xuất (chat 2026-12-28: "Duyệt theo đề xuất"), chưa viết mã. Theo [PRODUCT.md](PRODUCT.md) (đã duyệt 2026-12-28). Vùng R1: quyền giữa các lab, lược đồ CSDL, đường lưu dự án.

## Đã quyết

| # | Câu hỏi | Đề xuất | Lý do | Chủ dự án |
|---|---|---|---|---|
| T1 | Máy chủ có chặn loại phân tích ngoài danh sách không (R4)? | Không. Giao diện chỉ cho chọn loại được phép; máy chủ chỉ kiểm dạng chữ. R4 đã sửa theo | Máy chủ từ chối cả lần lưu khi có một mục sai. Hoàn tác một kết quả mang loại vừa bị xóa sẽ làm mọi thay đổi khác không lưu được. Người sửa được dự án vốn đã gõ được tên tùy ý qua loại "Khác" | Đồng ý |
| T2 | Đầu báo cáo dùng ba ô khi nào (R6)? | Chỉ khi "Tên lab" đã điền. Để trống thì dùng "Mã phòng lab" như nay, bỏ qua hai ô còn lại | Tránh đầu trang nửa của lab, nửa của người xuất | Đồng ý |
| T3 | Tải danh mục lúc nào? | Mỗi lần mở hộp thoại trường, hộp thoại phân tích hoặc màn hình xuất. Không lưu trong trình duyệt | Luôn mới; danh mục tối đa 130 dòng | Đồng ý |

## Lược đồ

Thêm vào `server/schema.sql`, chạy lại nhiều lần không đổi gì.

| Thay đổi | Chi tiết |
|---|---|
| `organizations` thêm 3 cột | `report_name`, `report_parent`, `report_address`: `text NOT NULL DEFAULT ''`, giới hạn 120, 120, 200 |
| Bảng `lab_catalog` | `id`, `organization_id` (xóa lab thì xóa theo), `kind` (`field` hoặc `analysis_type`), `name`, `unit`, `name_key`, `unit_key`, `hidden`, `created_by`, `created_at` |
| Chỉ mục duy nhất | `(organization_id, kind, name_key, unit_key)` |

`name_key` và `unit_key` tính bằng cùng hàm so trùng trong `src/lib/step-fields.ts` (R8). Máy chủ đã nhập tệp này ở `workspace-validate.ts`.

## Đường API

| Đường | Ai | Trả về, ghi chú |
|---|---|---|
| `GET /api/lab-catalog?workspace=<id>` | ai xem được không gian | trường, loại riêng, loại có sẵn đang ẩn, đầu báo cáo. Không gian cá nhân: rỗng. Không có quyền: 403 như `/api/chemicals` |
| `GET /api/orgs/<slug>/catalog` | thành viên lab | như trên |
| `POST /api/orgs/<slug>/catalog` | quản trị | thêm trường hoặc loại. 409 `duplicate`, 409 `limit` |
| `PATCH /api/orgs/<slug>/catalog/<id>` | quản trị | sửa trường |
| `DELETE /api/orgs/<slug>/catalog/<id>` | quản trị | xóa trường hoặc loại riêng |
| `PUT /api/orgs/<slug>/catalog/built-in` | quản trị | `{ name, hidden }`; "Khác" bị từ chối |
| `PUT /api/orgs/<slug>/report-header` | quản trị | ba ô |

- Đường theo lab đi qua `server/business.ts`, nơi đã trả 404 cho người ngoài và chặn ghi khi lab bị tạm khóa.
- Mã mục của lab khác trả 404, không trả 403.
- Đếm giới hạn và ghi trong một giao dịch có khóa dòng lab, như `chemicals.create`.

## Loại phân tích

| Chỗ | Đổi |
|---|---|
| `server/analysis-validate.ts` | Thay danh sách cố định bằng kiểm dạng: chuỗi 1 đến 30 ký tự sau khi bỏ khoảng trắng đầu cuối, không có ký tự điều khiển (theo T1) |
| Ô chọn khi tạo, khi sửa | Loại có sẵn chưa ẩn, loại của lab, "Khác" cuối cùng. Sửa mục cũ: luôn có loại đang mang |
| Thanh lọc | Tính cả loại có trong dữ liệu, không chỉ danh sách cố định |
| Hiển thị | Tên do lab gõ: thoát ký tự HTML, gắn `translate="no"` |

## Tệp

| Tệp | Loại | Nội dung |
|---|---|---|
| `server/schema.sql` | sửa | như trên |
| `server/repositories/lab-catalog.ts` | mới | đọc, ghi |
| `server/routes/lab-catalog.ts`, `server/business.ts`, `server/server.ts` | mới, sửa | đường API |
| `src/lib/lab-catalog.ts` | mới | luật thuần: danh sách loại được chọn, gợi ý trường, đầu báo cáo. Có test đơn vị |
| `src/pages/business.ts`, `src/chemicals/` | sửa | mục "Danh mục của lab" trong tệp riêng, cạnh mục hóa chất |
| `src/workspace/dialogs/step-fields.ts` | sửa | dòng gợi ý |
| `src/workspace/analysis/` | sửa | ô chọn, thanh lọc |
| `src/workspace/export/report.ts`, `report-fields.ts`, `zip-xlsx.ts` | sửa | đầu trang, chân trang, dòng "Phòng lab" trong XLSX |
| `src/lib/language-map.json` | sửa | tiếng Anh |

## Phụ thuộc và rủi ro

- Cây làm việc đang dùng chung với phiên khác, có sửa `report.ts`, `page.css` và phần xuất. Đợi phần đó được lưu vào `git` rồi mới làm bước 4.
- Lược đồ chỉ áp lên CSDL thật sau khi sao lưu, khôi phục thử và chủ dự án đồng ý.
- Quay lui: bảng và cột mới không ảnh hưởng mã cũ. Riêng kết quả phân tích mang loại của lab sẽ khiến mã cũ từ chối lưu không gian đó, nên không quay lui bước 3 sau khi lab đã dùng loại riêng.

## Thứ tự làm

| Bước | Việc | Kiểm xong khi |
|---|---|---|
| 1 | Lược đồ, kho dữ liệu, đường API, test máy chủ viết trước | nhóm A, B trong `ACCEPTANCE.md` đạt trên DB thử |
| 2 | Mục trên trang lab, gợi ý trong hộp thoại trường | nhóm C |
| 3 | Loại phân tích | nhóm D |
| 4 | Đầu báo cáo | nhóm E |
| 5 | Tiếng Anh, điện thoại, `npm run check`, cập nhật [[Memory ERD]] | nhóm F |
