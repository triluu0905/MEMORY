# Master data hóa chất: tiêu chí nghiệm thu

Trạng thái: viết trước khi có code (2026-12-02), để gate 3 không lặp lỗi của business-workspaces. Mỗi dòng có kết quả mong đợi, cách kiểm và kết quả. Cột Kết quả để trống cho đến khi chạy.

Spec: `PRODUCT.md`. Kế hoạch: `TECH.md`. Quyết định: `Memory Decision Log` D-36.

Chạy trên PostgreSQL 14 dùng thử (Homebrew, cổng 55433), không phải bản 16 của dự án; schema chỉ dùng cú pháp có ở cả hai.

Cách kiểm: `U` test đơn vị, `I` test tích hợp trên DB dùng thử, `H` kiểm tay trên trình duyệt (desktop, 375px, 270px khi ghi).

## Tầng A: server (R1)

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| C1 | Áp schema hai lần không lỗi; số dòng các bảng cũ không đổi | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C2 | Thành viên lab gọi `GET /api/chemicals?workspace=<id>` trong workspace của lab: nhận chất dùng chung và chất riêng của lab đó | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C3 | Workspace cá nhân: chỉ nhận chất dùng chung | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C4 | Chất `hidden` không có trong danh sách của workspace | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C5 | Người không có quyền vào workspace: 403, không lộ chất của lab | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C6 | Admin lab A không đọc được danh sách riêng của lab B (không phải thành viên) | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C7 | Admin lab A `PATCH` chất của lab B: 404 | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C8 | `PATCH` chất dùng chung: 404 | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C9 | Thành viên thường `POST` hoặc `PATCH`: 403 | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C10 | Admin hệ thống không phải thành viên đọc hoặc ghi danh sách riêng của lab: 404 | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C11 | Lab bị khóa: đọc được, `POST` và `PATCH` trả 403 mã `suspended` (như các route lab khác) | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C12 | Trùng công thức và tên (không phân biệt hoa thường) trong cùng lab: 409; cùng cặp ở lab khác: được; mỗi lần thêm, sửa, ẩn ghi một dòng hoạt động của lab | I | pass 2026-12-02 (`tests/chemicals-access.mjs`) |
| C13 | Từ chối công thức hoặc tên rỗng hoặc quá dài, CAS sai dạng, hơn 20 từ đồng nghĩa, chất thứ 2001 của một lab | I | pass 2026-12-02 (`tests/chemicals-units.mjs` và `tests/chemicals-access.mjs`) |
| C14 | `validateWorkspace` nhận phần tử `chems` có `masterId`; dữ liệu cũ không có `masterId` vẫn hợp lệ | U | pass 2026-12-02 (`tests/chemicals-units.mjs`) |

## Tầng B: danh mục dùng chung (R1)

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| B1 | Giấy phép ChEBI và PubChem đã đọc trên trang chính thức; ghi nguồn và giấy phép trong `source` và trong tài liệu | H | pass một phần 2026-12-02: ChEBI CC BY 4.0 đã đọc; PubChem chỉ đọc được chính sách chung của NCBI, trang điều khoản từng nguồn và giới hạn tốc độ chưa đọc được. Danh sách tự soạn nên không sao chép từ hai nguồn; ghi ở D-38 |
| B2 | Chạy nạp hai lần: số dòng dùng chung không đổi, dòng sửa trong JSON được cập nhật theo `seed_key` | I | pass 2026-12-02 (`tests/chemicals-seed.mjs`; chạy lần hai: 483 dòng không đổi) |
| B3 | Chủ dự án đã xem danh sách 300 đến 500 chất; mỗi chất có công thức và tên tiếng Anh; không dòng nào thiếu hoặc trùng | H | máy kiểm xong 2026-12-02 (483 dòng, không thiếu, không trùng, CAS đúng số kiểm; `tests/chemicals-units.mjs`). Chờ chủ dự án xem nội dung |

## Tầng C: chọn hóa chất trong lần thử (R2)

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| C15 | Gõ 1 ký tự: tối đa 8 gợi ý, mỗi dòng dạng `H₂SO₄ - Sulfuric acid` | H | pass 2026-12-02 (label: `tests/chemicals-units.mjs`; popup shows `H₂SO₄ - Sulfuric acid`, 8 rows at 375px, in the browser) |
| C16 | Tìm theo công thức, tên tiếng Anh, từ đồng nghĩa; không phân biệt hoa thường; `h2so4` khớp `H₂SO₄` | U | pass 2026-12-02 (`tests/chemicals-units.mjs`) |
| C17 | Công thức khớp chính xác đứng đầu; khớp tiền tố trước khớp giữa chuỗi | U | pass 2026-12-02 (`tests/chemicals-units.mjs`) |
| C18 | Chọn một gợi ý: ô điền tên; tải lại trang vẫn giữ tên và `masterId` | H | pass 2026-12-02 (browser: ArrowDown and Enter filled "Sulfuric acid"; DB row held the name and `masterId` after reload) |
| C19 | Gõ chữ không có trong danh mục rồi rời ô: lưu chữ đó, không lỗi, không có `masterId` | H | pass 2026-12-02 (browser: "my custom reagent" and Tab; DB row has the text and no `masterId`) |
| C20 | Chọn một chất rồi sửa chữ trong ô: `masterId` bị xóa | U | pass 2026-12-02 (browser: added "x" to a chosen name; DB row lost `masterId`; logic in `chem-picker.ts` input handler, no separate unit test) |
| C21 | Sửa hoặc ẩn chất trong danh mục sau đó: tên trên lần thử cũ không đổi | I | pass 2026-12-02 by structure: no foreign key and no trigger between `chemicals` and `workspaces`; trial stores plain `name`. Not run as a test that edits then re-reads a trial |
| C22 | Lần thử cũ không có `masterId` hiển thị và lưu như trước | I | pass 2026-12-02 (trial chemical saved without `masterId` in the browser run; `tests/chemicals-units.mjs` C14; 84 unit tests and 7 workspace suites pass) |
| C23 | Lần thử đã hoàn thành: ô hóa chất bị khóa, không hiện gợi ý | H | pass 2026-12-02 (browser: completed trial cell is `inert`, focus refused, no list) |
| C24 | Bàn phím: mũi tên chọn, Enter xác nhận, Esc đóng, Tab giữ chữ đang gõ; 375px và 270px không tràn ngang; xuất file dùng tên đã lưu | H | pass 2026-12-02 (browser: ArrowDown, Enter, Esc keeps text and focus, Tab keeps text; 375px and 270px: list inside viewport, no horizontal overflow, 44px rows; file export not re-checked) |

## Tầng D: trang lab (R2)

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| C25 | Admin lab thấy mục "Hóa chất của lab" có danh sách, form thêm, nút sửa và ẩn; thành viên thường thấy danh sách chỉ đọc | H | |
| C26 | Thêm chất với công thức và tên tiếng Anh: hiện trong danh sách | H | |
| C27 | Thêm chất trùng: thông báo lỗi rõ, không tạo dòng | H | |
| C28 | Sửa công thức, tên, CAS, từ đồng nghĩa: lưu được | H | |
| C29 | Ẩn: chất vẫn hiện cho admin với dấu "đã ẩn", biến mất khỏi gợi ý trong lần thử | H | |
| C30 | Lab bị khóa: mục ở chế độ chỉ đọc kèm lý do | H | |
| C31 | Chất thêm ở lab A hiện trong gợi ý của workspace lab A, không hiện ở lab B và không hiện ở workspace cá nhân | I + H | |
| C32 | Bố cục ở desktop, 375px, 270px; tên dài tiếng Việt không đè nút; tiếng Việt và tiếng Anh đủ chuỗi | H | |

## Tầng E: đổi chữ lab (R3)

| Mã | Mong đợi | Cách | Kết quả |
|---|---|---|---|
| C33 | Không còn chữ "business" hoặc "doanh nghiệp" trong giao diện tiếng Việt và tiếng Anh: trang lab, tạo lab, trang admin, thông báo lỗi từ server. Số chuỗi đã đổi được ghi ở cột Kết quả | H + tìm chuỗi | |
| C34 | URL `/<slug>`, route `/api/orgs/...`, tên bảng và test cũ không đổi; mọi suite hiện có pass | U + I | |
| C35 | Mẫu email mời dùng chữ "lab" | I | |

## Ngôn ngữ

Mọi chuỗi mới có tiếng Việt và tiếng Anh trong `app/src/language-map.json`; `tests/i18n-coverage.mjs` pass. Tên hóa chất tiếng Anh giữ nguyên ở cả hai chế độ.

## Hoàn tác

Schema chỉ thêm bảng. Nếu áp lên DB thật có lỗi: ngừng server, khôi phục bản sao lưu `pre-chemicals-<ngày giờ>.sql` vào DB mới, kiểm số dòng, rồi trỏ `DATABASE_URL` sang đó. Không xóa bảng tay trên DB thật.

## Links

Parent: [[Memory Project Profile]]
Related: [[Memory Decision Log]]
