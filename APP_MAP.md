# MEMORY app map

Bản đồ thư mục của `app/` cho người và AI sửa mã. Cách chạy và triển khai nằm ở [README.md](README.md).

## Bản đồ thư mục

App là Vite multi-page: thư mục này là `root` của Vite nên các file HTML nằm ở gốc. Không có `public/`; ảnh tĩnh nằm trong `assets/`.

| Đường dẫn | Là gì |
|---|---|
| `*.html` ở gốc (15 file) | Mỗi file là một trang và một entry của `vite.config.ts` (`index`, `login`, `signup`, `app`, `members`, `admin`…). Thêm trang mới thì thêm vào `rollupOptions.input`. |
| `src/pages/` | Entry của từng trang, cùng tên file HTML (`pages/login.ts` cho `login.html`). Chỉ nối trang với module, không chứa logic dùng chung. |
| `src/lib/` | Module dùng chung không dính DOM của một trang: `api`, `auth`, `i18n`, `workspace`, `task-status`, `trial-progress` (đếm lần thử, D-66; không tự đọc `.skip` hay đếm `.done`), `workspace-types` (kiểu của tài liệu không gian làm việc, gắn cho `S`; thêm trường mới thì khai ở đây), `trash`, `paste-grid`, `text` (`esc` cho chữ đưa vào HTML, `slugify` cho tên đường dẫn; không viết bản riêng, `tests/text.mjs` báo lỗi), `language-map.json`. |
| `src/ui/` | Thành phần giao diện dùng lại: `copy-button` (`copyButton`, `bindCopy`: nút sao chép có trạng thái "Đã sao chép"), `dialog` (hộp thoại nhiều trường, xác nhận), `inline-edit` (sửa một ô chữ ngay tại chỗ, giữ bản nháp khi vẽ lại), `field` (class của mọi ô nhập; `noteClass` cho ô ghi chú không bắt buộc, cao một dòng và tự cao theo chữ), `context-menu`, `select-menu`, `cookie-banner`, `page-head, card-head (`cardHead`: title, note and right-side control of a card), tabs (`tabsBar`: the tab row under a screen title, used by the project screen and the lab page; styles in `styles/tabs.css`), activity-feed (`feedList`: the change log as a list), date (`showDate` for every date on screen; only the change history uses `showDateTime`), number (`fmt`, `fixed`, `sci`, `sizeText`, `coord` and others: every number written for the screen), icon (`iconSvg(name)` draws every sprite icon; never type `<svg class="i">` by hand), field (classes of boxed inputs, selects and textareas; never type `ipt`, `sel` or `ta` by hand), button (classes of every action button; never type `btn`, `x` or `icon-btn` by hand; `addSlot` draws the "+" inside a table cell)` (đầu trang của mọi màn hình danh sách hoặc công cụ). Xem ở đây trước khi viết một ô nhập, hộp thoại hay menu mới; thành phần mới dùng lại được thì đặt vào đây. Ô chọn mới phải có `data-menu`; bài kiểm trong `tests/style-fitness.mjs` báo lỗi nếu thiếu. |
| `src/chemicals/`, `src/access/` | Nhóm theo tính năng: hóa chất (danh mục, hóa chất của lab) và quyền truy cập (thành viên, người trong từng team của lab ở `lab-teams.ts`, quyền dự án). |
| `src/workspace/` | Trình dựng workspace; `entry.ts` là cửa vào, được `pages/app.ts` nạp bằng `import.meta.glob`. Có `tsconfig.ui.json` riêng, bật `strict` từ 2026-12-21. Kiểu dữ liệu chung nằm ở `src/lib/workspace-types.ts`; kiểu biểu đồ ở `calc/chart-types.ts`, kiểu phép tính (`CalcDef`) ở `calc/calc-catalog.ts`. Chia theo tính năng: `core/` (state, tree, route, render), `shell/`, `project/`, `samples/`, `trash/`, `dialogs/`, `analysis/`, `calc/` (máy tính và biểu đồ), `export/`, `events/` (có `actions/`). |
| `src/shell/`, `src/flowchart/`, `src/styles/` | Khung điều hướng, sơ đồ quy trình, CSS. Sidebar chỉ có một bản ở `shell/sidebar-html.ts`; màn hình làm việc gắn sự kiện ở `workspace/shell/`, các trang khác ở `shell/page-sidebar.ts`. Cây dự án cũng chỉ một bản: `shell/tree-rows.ts` (dòng và trình đơn), `shell/project-tree.ts` (nhấp, đổi tên, nhấp phải, nhấn giữ); trang ngoài màn hình làm việc chuyển việc sửa sang đó qua `SIDEBAR_ACTION`. Nơi chứa dữ liệu (Cá nhân, Được chia sẻ, tên lab và team) đứng đầu đường dẫn và chỉ lấy từ `shell/place.ts`. Thanh trên cùng (tìm kiếm, chuông) cũng chỉ có một bản ở `shell/topbar.ts`, phần tìm ở `lib/project-search.ts`. Sơ đồ: `view.ts` và các tệp `view-*.ts` (màn hình, theo trách nhiệm), `layout.ts` (bố cục), `route.ts` (đường mũi tên), `model.ts` (dữ liệu). Nút tạo dự án cấp trên cùng đều gọi `chooseProjectPlace` (`shell/new-project.ts`) để chọn nơi; danh sách nơi tính ở `shell/place-choices.ts`. Thanh bên nhóm dự án theo nơi sở hữu: `shell/place-groups.ts` (tải, nhớ nhóm đã thu), `shell/place-groups-html.ts` (vẽ), máy chủ lọc tên ở `server/sidebar-projects.ts` (`GET /api/sidebar-projects`). |
| `server/` | API Node.js: `routes/`, `repositories/`, `schema.sql`. Hàm dùng chung: `db.ts` (giao dịch), `activity.ts` (nhật ký lab), `input.ts` (kiểm tra dữ liệu vào). Schema chạy lại khi server khởi động. |
| `tests/`, `specs/` | Test chạy bằng `npm run test:*`; `specs/` là spec từng tính năng. `npm run check:density` chạy quy tắc độ gọn và ảnh đối chiếu cho bảng Thí nghiệm (cần máy chủ đang chạy; xem M14 trong Memory UI Checks). `npm run check:language` mở mọi màn hình ở tiếng Anh, bấm từng nút và liệt kê chữ tiếng Việt còn sót (tự bật máy chủ và cơ sở dữ liệu thử; xem M6). |
| `assets/` | Hình tĩnh, chỉ `index.html` tham chiếu. Logo dùng chung là `src/shell/logo.png`. `landing/` là ảnh chụp app thật với dữ liệu mẫu, mỗi ảnh một bản `-en` và `-vi`. |
| `ops/` | Script và systemd unit để sao lưu, xóa bản cũ, thử khôi phục trên server. |
| `backups/`, `uploads/` | Dữ liệu cục bộ, bị gitignore. Không commit. |
| `dist/`, `dist-server/` | Kết quả build, tự sinh, bị gitignore. Sửa ở `src/` và `server/`, không sửa ở đây. |
| `.env`, `.env.example` | Cấu hình local. `.env` bị gitignore. |

Ngoài `app/` (trong thư mục `memory/` của vault) còn có `ops/docker-compose.yml` (database thật, mật khẩu ở `ops/.env`), `backups/` (SQL dump thủ công trước mỗi thay đổi lớn). Hai thư mục này không thuộc build.

## Tìm mã giao diện nhanh

Chạy `grep -rn "<chuỗi tiếng Việt đang hiện>" src/` rồi đọc đúng khoảng dòng tìm thấy. Mọi file `.ts` trong `src/` đã định dạng bằng `prettier` (`npm run format`); vẫn chỉ đọc khoảng dòng cần. Bước kiểm khi commit (`.githooks/pre-commit`) chặn file `.ts` chưa định dạng, thiếu bản dịch, lỗi kiểu, hoặc bản chép của hàm dùng chung; nó kiểm bản đã stage, mất khoảng 5 đến 10 giây. `npm run check` chạy mọi bước không cần cơ sở dữ liệu (định dạng, kiểu, bản dịch, test đơn vị, build; khoảng 12 giây) và liệt kê bước nào lỗi, không dừng ở lỗi đầu. File test mới phải ghi tên vào `test:unit` hoặc `test:db` trong `package.json`; `tests/test-list.mjs` báo lỗi nếu sót. GitHub (`.github/workflows/test.yml`) chạy cả `check` và `test:db`. `TEST_DATABASE_URL=… npm run test:db` build một lần rồi chạy mọi file test cần PostgreSQL (khoảng 40 giây); dùng cơ sở dữ liệu thử trên cổng 55432, không bao giờ dùng `DATABASE_URL`. Chuỗi hiển thị tiếng Anh nằm ở `src/lib/language-map.json`; đổi chuỗi tiếng Việt thì đổi key ở đó.

Danh sách dòng có nút thao tác (Thùng rác, Lưu trữ): dùng `<table class="ovt rowtbl">` (`styles/project-tools.css`); cột 1 là tên (dòng phụ `.sub`), ô cuối `td.ra > .ract` chứa nút, màn hẹp tự xếp khối và lấy nhãn từ `data-label`.

## Mẫu báo cáo

Last verified: 2027-01-02 (chạy thử trên trình duyệt). Ô "Mẫu báo cáo" ở trang Xuất dữ liệu lưu `XO.tpl` theo dự án (`src/workspace/export/report-state.ts`): `std` vẽ trong `report.ts`, `art` (bài báo khoa học) ở `report-article.ts`. Phụ lục của mẫu này chia theo bước ở `report-steps.ts`. Thông tin đề tài (nhóm, người quản lý, ngày bắt đầu, từ khóa, thiết bị, nguyên liệu) ở `report-project.ts`: ô trống thì lấy từ dự án. Quy trình, nguyên liệu và tiến độ ở `report-sections.ts`; phép đo XRD, FTIR ở `report-measures.ts`; ngày tháng ở `src/lib/report-timeline.ts`. Ngày hoàn thiện là `project.finished`, chỉ ghi qua `setStatus` trong `core/tree.ts`. Hàm cả hai mẫu cùng dùng (dòng hóa chất, điều kiện, nồng độ, kết quả, ảnh) ở `report-common.ts`; tệp mẫu và phần báo cáo không nhập từ `report.ts`. Phần riêng của mẫu bài báo ở `report-parts.ts`; số thống kê (n, trung bình, SD, RSD) ở `src/lib/report-stats.ts`, test `tests/report-stats.mjs`. Kiểu: `src/styles/report-templates.css`, được nối vào PNG nên không dùng biến màu của app.

## Hoàn tác và làm lại

Last verified: 2026-12-24 (chạy thử trên trình duyệt). `core/state.ts` (`onBeforeSave`) → `core/feedback.ts` (ghi bước, khóa, phím tắt trong ô) → `src/lib/undo-history.ts` (so sánh và áp dụng). Phím tắt chung ở `shell/topbar.ts`; lưu đồ có lịch sử riêng. Màn hình không được ghi giá trị mặc định khi vẽ; thay đổi do app tự làm dùng `unrecorded`. Kiểm: `tests/undo-history.mjs`.

## Kiểu bảng "Theo mẫu"

Last verified: 2026-12-25 (source, unit tests, browser).

`src/lib/sample-view.ts` (nhóm, cột, trung bình; test `tests/sample-view.mjs`) → `src/workspace/project/sample-view.ts` (vẽ bảng, nhớ chế độ trong trình duyệt) → `project/project.ts`. Kiểu: `src/styles/sample-view.css`. Nút phóng to thu nhỏ nằm ở `project/zoom.ts`.

## Bố cục bảng Thí nghiệm tự chỉnh

Last verified: 2026-12-28 (source inspection). Mặc định tắt; bật bằng `TABLE_LAYOUT=true` (`server/config.ts`, trình duyệt đọc `auth.features().tableLayout`).

`src/lib/table-layout.ts` (quy tắc và mã bố cục; test `tests/table-layout.mjs`) → `src/lib/table-layout-view.ts` (dựng bảng theo bố cục; test `tests/table-layout-view.mjs`) → `src/workspace/project/table-layout-store.ts` (lưu trong trình duyệt theo người và dự án, không gọi `save()`) và `table-layout-bar.ts` (thanh chỉnh). Cột ẩn hiện của "Tùy chỉnh": `project/table-columns.ts`. Kiểu: `src/styles/table-layout.css`. Đặc tả: `specs/table-layout/` (chưa làm hết).

## Cài đặt tài khoản

Last verified: 2027-01-02 (source inspection).

`settings.html` → `src/pages/settings.ts` → `src/pages/settings-page.ts` (ba mục: tài khoản, bảo mật, giao diện; `wireSections` chuyển mục theo `#account`, `#security`, `#appearance`), danh sách thiết bị ở `src/pages/settings-devices.ts` → `server/routes/account.ts`. Giao diện sáng tối: `src/shell/theme.ts`. Cỡ chữ: `src/shell/text-size.ts`, hệ số `--fs` ở `src/styles/tokens.css`; cỡ chữ mới viết bằng `var(--t-…)` hoặc nhân `var(--fs)` (`tests/style-fitness.mjs` kiểm). Nền trang (kẻ ô, chấm, trơn, tự đặt): `src/shell/background.ts`, kiểu ở `src/styles/shell.css`; mã nền tự đặt đọc và vẽ ở `src/shell/page-background.ts`, giao diện ở `src/shell/background-panel.ts`. Kiểu tiêu đề thẻ: `src/shell/card-style.ts`, kiểu ở `src/styles/components.css` (`.ch`) và `src/styles/page.css`. Test: `tests/account-settings.mjs`. Đặc tả: `specs/settings/`.

## Kết quả thí nghiệm

Last verified: 2026-12-23 (source inspection). Scope: kết quả trong ô của từng lần thử, tách khỏi tệp phân tích.

`src/workspace/project/cells.ts` (`resSum`) → `events/actions/sample.ts` (`res`) → `dialogs/results.ts` (`resDlg`, dùng `ui/select-menu.ts`) → `TrialStep.res` → `core/state.ts` (`save`) → workspace API. `src/lib/result-fields.ts` giữ danh sách loại, đơn vị và `resultRows`/`resultText` dùng chung cho bảng, Output và xuất CSV/XLSX/báo cáo. Giữ `m0`, `m1` dạng `{v,u}` và `yield` dạng chuỗi/số; loại bổ sung dùng `{v,u}`, `custom` là danh sách `{name,v,u}`. Giá trị 0 được giữ; bản nháp rỗng không hiện trong bảng hay tệp xuất. `dialogs/dialogs.ts` tái xuất `resDlg`/`sugY` cho các chỗ gọi cũ. Kiểm: `npm run check`, `npm run check:density` và thử chọn loại, nhập tùy chỉnh, mở lại.

Trường tự tạo theo bước: nút `Trường` (`stepFieldsButton`, ở khung Tùy chỉnh `wsTray` trong `project/output.ts` và cuối tab Quy trình `project/process-view.ts`; một nút cho mọi bước của quy trình, D-88) → `events/actions/step-fields.ts` → `dialogs/step-fields.ts` (`stepFieldsDlg`, HTML từng dòng ở `step-fields-rows.ts`) → quy tắc ở `src/lib/step-fields.ts` → `ProcessStep.fields` → `core/state.ts` (`save`). Cột và ô giá trị trong bảng Thí nghiệm: `project/field-cells.ts` → `events/events-input.ts` (`data-field`) → `TrialStep.values`. "Theo mẫu": `src/lib/sample-view.ts`. Output, CSV, Excel, báo cáo: `src/lib/field-export.ts` (`fieldLines`, `fieldExport`); mọi tệp CSV ghi qua `csvText` ở tệp đó để chặn công thức. Dán từ Excel: `samples/paste-grid-ui.ts` → `src/lib/paste-grid.ts` (kế hoạch ghi), `src/lib/paste-fields.ts` (cột là trường của bước, cách ghép đã lưu), `src/lib/paste-text.ts` (tách chữ dán thành ô). Dán mẫu: `samples/sample-clip.ts` → `carryValues`. Tiếng Anh: `src/lib/user-text.ts` liệt kê chữ người dùng gõ; chữ chỉ có trong trường được giữ nguyên khi phần tử có `translate="no"`, nên chỗ mới hiện tên, đơn vị hoặc giá trị của trường phải gắn thuộc tính này. Đặc tả: `specs/step-fields/`.
