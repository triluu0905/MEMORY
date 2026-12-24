# MEMORY app map

Bản đồ thư mục của `app/` cho người và AI sửa mã. Cách chạy và triển khai nằm ở [README.md](README.md).

## Bản đồ thư mục

App là Vite multi-page: thư mục này là `root` của Vite nên các file HTML nằm ở gốc. Không có `public/`; ảnh tĩnh nằm trong `assets/`.

| Đường dẫn | Là gì |
|---|---|
| `*.html` ở gốc (13 file) | Mỗi file là một trang và một entry của `vite.config.ts` (`index`, `login`, `signup`, `app`, `members`, `admin`…). Thêm trang mới thì thêm vào `rollupOptions.input`. |
| `src/pages/` | Entry của từng trang, cùng tên file HTML (`pages/login.ts` cho `login.html`). Chỉ nối trang với module, không chứa logic dùng chung. |
| `src/lib/` | Module dùng chung không dính DOM của một trang: `api`, `auth`, `i18n`, `workspace`, `task-status`, `trial-progress` (đếm lần thử, D-66; không tự đọc `.skip` hay đếm `.done`), `workspace-types` (kiểu của tài liệu không gian làm việc, gắn cho `S`; thêm trường mới thì khai ở đây), `trash`, `paste-grid`, `language-map.json`. |
| `src/ui/` | Thành phần giao diện dùng lại: `dialog` (hộp thoại nhiều trường, xác nhận), `inline-edit` (sửa một ô chữ ngay tại chỗ, giữ bản nháp khi vẽ lại), `context-menu`, `select-menu`, `cookie-banner`. Xem ở đây trước khi viết một ô nhập, hộp thoại hay menu mới; thành phần mới dùng lại được thì đặt vào đây. |
| `src/chemicals/`, `src/access/` | Nhóm theo tính năng: hóa chất (danh mục, hóa chất của lab) và quyền truy cập (thành viên, quyền dự án). |
| `src/workspace/` | Trình dựng workspace; `entry.ts` là cửa vào, được `pages/app.ts` nạp bằng `import.meta.glob`. Có `tsconfig.ui.json` riêng, bật `strict` từ 2026-12-21. Kiểu dữ liệu chung nằm ở `src/lib/workspace-types.ts`; kiểu biểu đồ ở `calc/chart-types.ts`, kiểu phép tính (`CalcDef`) ở `calc/calc-catalog.ts`. Chia theo tính năng: `core/` (state, tree, route, render), `shell/`, `project/`, `samples/`, `trash/`, `dialogs/`, `analysis/`, `calc/` (máy tính và biểu đồ), `export/`, `events/` (có `actions/`). |
| `src/shell/`, `src/flowchart/`, `src/styles/` | Khung điều hướng, sơ đồ quy trình, CSS. |
| `server/` | API Node.js: `routes/`, `repositories/`, `schema.sql`. Schema chạy lại khi server khởi động. |
| `tests/`, `specs/` | Test chạy bằng `npm run test:*`; `specs/` là spec từng tính năng. `npm run check:density` chạy quy tắc độ gọn và ảnh đối chiếu cho bảng Thí nghiệm (cần máy chủ đang chạy; xem M14 trong Memory UI Checks). |
| `assets/` | Logo và hình tĩnh (hiện chỉ `index.html` tham chiếu). |
| `demo/` | Bản demo chạy trình duyệt, dữ liệu trong `localStorage`, đăng lên GitHub Pages. Tách riêng khỏi app thật; không dùng chung code với `src/`. |
| `ops/` | Script và systemd unit để sao lưu, xóa bản cũ, thử khôi phục trên server. |
| `backups/`, `uploads/` | Dữ liệu cục bộ, bị gitignore. Không commit. |
| `dist/`, `dist-server/` | Kết quả build, tự sinh, bị gitignore. Sửa ở `src/` và `server/`, không sửa ở đây. |
| `.env`, `.env.example` | Cấu hình local. `.env` bị gitignore. |

Ngoài `app/` (trong thư mục `memory/` của vault) còn có `ops/docker-compose.yml` (database thật, mật khẩu ở `ops/.env`), `backups/` (SQL dump thủ công trước mỗi thay đổi lớn) và `source/` (bản HTML/JS cũ của prototype, gần giống `demo/`). Ba thư mục này không thuộc build.

## Tìm mã giao diện nhanh

Chạy `grep -rn "<chuỗi tiếng Việt đang hiện>" src/` rồi đọc đúng khoảng dòng tìm thấy. Mọi file `.ts` trong `src/` đã định dạng bằng `prettier` (`npm run format`); vẫn chỉ đọc khoảng dòng cần. Bước kiểm khi commit (`.githooks/pre-commit`) chặn file `.ts` chưa định dạng, thiếu bản dịch, hoặc lỗi kiểu; nó kiểm bản đã stage, mất khoảng 5 giây. `npm run check` chạy mọi bước không cần cơ sở dữ liệu (định dạng, kiểu, bản dịch, test đơn vị, build; khoảng 12 giây) và liệt kê bước nào lỗi, không dừng ở lỗi đầu. `TEST_DATABASE_URL=… npm run test:db` build một lần rồi chạy cả 14 file test cần PostgreSQL (khoảng 40 giây); dùng cơ sở dữ liệu thử trên cổng 55432, không bao giờ dùng `DATABASE_URL`. Chuỗi hiển thị tiếng Anh nằm ở `src/lib/language-map.json`; đổi chuỗi tiếng Việt thì đổi key ở đó.

## Hoàn tác và làm lại

Last verified: 2026-12-24 (chạy thử trên trình duyệt). `core/state.ts` (`onBeforeSave`) → `core/feedback.ts` (ghi bước, khóa, phím tắt trong ô) → `src/lib/undo-history.ts` (so sánh và áp dụng). Phím tắt chung ở `shell/topbar.ts`; lưu đồ có lịch sử riêng. Màn hình không được ghi giá trị mặc định khi vẽ; thay đổi do app tự làm dùng `unrecorded`. Kiểm: `tests/undo-history.mjs`.
