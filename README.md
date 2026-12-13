# MEMORY

MEMORY là không gian làm việc phòng thí nghiệm bằng tiếng Việt: quản lý dự án/mẫu thử, ghi quy trình, tính toán, biểu đồ, xuất báo cáo, tài khoản thật và lưu dữ liệu bằng PostgreSQL.

## Bản đồ thư mục

App là Vite multi-page: thư mục này là `root` của Vite nên các file HTML nằm ở gốc. Không có `public/`; ảnh tĩnh nằm trong `assets/`.

| Đường dẫn | Là gì |
|---|---|
| `*.html` ở gốc (13 file) | Mỗi file là một trang và một entry của `vite.config.ts` (`index`, `login`, `signup`, `app`, `members`, `admin`…). Thêm trang mới thì thêm vào `rollupOptions.input`. |
| `src/pages/` | Entry của từng trang, cùng tên file HTML (`pages/login.ts` cho `login.html`). Chỉ nối trang với module, không chứa logic dùng chung. |
| `src/lib/` | Module dùng chung không dính DOM của một trang: `api`, `auth`, `i18n`, `workspace`, `task-status`, `trash`, `paste-grid`, `language-map.json`. |
| `src/ui/` | Thành phần giao diện dùng lại: `dialog`, `context-menu`, `select-menu`, `cookie-banner`. |
| `src/chemicals/`, `src/access/` | Nhóm theo tính năng: hóa chất (danh mục, hóa chất của lab) và quyền truy cập (thành viên, quyền dự án). |
| `src/workspace/` | Trình dựng workspace; `entry.ts` là cửa vào, được `pages/app.ts` nạp bằng `import.meta.glob`. Có `tsconfig.ui.json` riêng (không strict). Chia theo tính năng: `core/` (state, tree, route, render), `shell/`, `project/`, `samples/`, `trash/`, `dialogs/`, `analysis/`, `calc/` (máy tính và biểu đồ), `export/`, `events/` (có `actions/`). |
| `src/shell/`, `src/flowchart/`, `src/styles/` | Khung điều hướng, sơ đồ quy trình, CSS. |
| `server/` | API Node.js: `routes/`, `repositories/`, `schema.sql`. Schema chạy lại khi server khởi động. |
| `tests/`, `specs/` | Test chạy bằng `npm run test:*`; `specs/` là spec từng tính năng. |
| `assets/` | Logo và hình tĩnh (hiện chỉ `index.html` tham chiếu). |
| `demo/` | Bản demo chạy trình duyệt, dữ liệu trong `localStorage`, đăng lên GitHub Pages. Tách riêng khỏi app thật; không dùng chung code với `src/`. |
| `ops/` | Script và systemd unit để sao lưu, xóa bản cũ, thử khôi phục trên server. |
| `backups/`, `uploads/` | Dữ liệu cục bộ, bị gitignore. Không commit. |
| `dist/`, `dist-server/` | Kết quả build, tự sinh, bị gitignore. Sửa ở `src/` và `server/`, không sửa ở đây. |
| `.env`, `.env.example` | Cấu hình local. `.env` bị gitignore. |

Ngoài `app/` (trong thư mục `memory/` của vault) còn có `ops/docker-compose.yml` (database thật, mật khẩu ở `ops/.env`), `backups/` (SQL dump thủ công trước mỗi thay đổi lớn) và `source/` (bản HTML/JS cũ của prototype, gần giống `demo/`). Ba thư mục này không thuộc build.

## Chạy trên máy cá nhân

Bạn cần cài hai phần mềm miễn phí:

1. [Node.js 22 LTS](https://nodejs.org/) (chọn bản **LTS**).
2. [Docker Desktop](https://www.docker.com/products/docker-desktop/) và mở ứng dụng này trước khi làm bước 3.

Mở Terminal (macOS) hoặc PowerShell (Windows), sau đó chạy lần lượt các lệnh sau. Thay `YOUR_FOLDER` bằng nơi bạn muốn lưu project.

```sh
git clone https://github.com/triluu0905/MEMORY.git YOUR_FOLDER
cd YOUR_FOLDER
npm ci
cp .env.example .env
docker compose up -d --wait db
npm run build
npm start
```

Truy cập **http://127.0.0.1:3000** trên trình duyệt. Tạo tài khoản mới với mật khẩu ít nhất 12 ký tự; tài khoản đầu tiên sẽ có workspace trống.

Trên Windows PowerShell, nếu `cp` không hoạt động, dùng:

```powershell
Copy-Item .env.example .env
```

Để dừng app: nhấn `Ctrl + C` trong Terminal đang chạy `npm start`. Database vẫn được giữ lại. Để mở lại vào lần sau:

```sh
cd YOUR_FOLDER
docker compose up -d --wait db
npm start
```

## Truy cập từ mạng LAN

Đặt `HOST=0.0.0.0` và `APP_ORIGIN=http://IP_LAN_CUA_MAY:3000` trong `.env`, rồi khởi động lại bằng `npm start`. Các máy cùng mạng mở `http://IP_LAN_CUA_MAY:3000`.

## Dùng cùng AI coding agent

Sau khi đã `git clone`, mở thư mục `YOUR_FOLDER` bằng Codex, Cursor, Claude Code hoặc công cụ AI khác và gửi:

> Hãy đọc README.md, kiểm tra Docker Desktop đã chạy, sau đó chạy MEMORY local. Không thay đổi source, không xóa Docker volume hay dữ liệu. Báo lại URL để tôi mở app.

AI vẫn cần Docker Desktop đang mở. Nếu `npm`, `git` hoặc `docker` không được nhận diện, hãy cài đúng công cụ ở phần trên rồi mở lại Terminal.

## Các lệnh hữu ích

| Việc cần làm | Lệnh |
|---|---|
| Kiểm tra Docker database | `docker compose ps` |
| Xem log database | `docker compose logs -f db` |
| Dừng database, giữ dữ liệu | `docker compose stop db` |
| Kiểm tra kiểu TypeScript | `npm run typecheck` |
| Build bản chạy production | `npm run build` |
| Kiểm tra app/database | mở `http://127.0.0.1:3000/api/health` |

`docker compose down -v` **xóa toàn bộ dữ liệu database local**. Chỉ dùng khi bạn chắc chắn muốn làm mới dữ liệu.

## Cấu hình local

`.env.example` dùng tài khoản database local mặc định cho Docker Compose. Đây chỉ là tiện lợi cho máy cá nhân; không dùng mật khẩu đó trên server thật. File `.env` bị Git bỏ qua và không được upload.

Nếu bạn đã có PostgreSQL riêng, đổi `DATABASE_URL` trong `.env`, rồi tạo bảng bằng:

```sh
psql "$DATABASE_URL" -f server/schema.sql
```

Sau khi pull một phiên bản mới có thay đổi database, chạy migration an toàn này. Nó chỉ tạo bảng/index còn thiếu và không xóa dữ liệu:

```sh
docker compose exec -T db psql -U memory -d memory -f /docker-entrypoint-initdb.d/001-schema.sql
```

## Email cho quên mật khẩu

Tính năng **Quên mật khẩu** tạo một liên kết dùng một lần, hết hạn sau 1 giờ. Token chỉ được lưu dạng hash. Khi đặt mật khẩu mới, mọi phiên đăng nhập cũ của tài khoản đó sẽ bị thu hồi.

Để gửi email thật trên server, thêm các biến sau vào `.env`. Không commit file này lên Git.

```dotenv
APP_ORIGIN=https://memory.example.com
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password-or-api-key
MAIL_FROM="MEMORY <no-reply@your-domain.com>"
```

Bạn cần cấu hình các mục sau tại nhà cung cấp email SMTP:

1. Tạo SMTP credential hoặc API key có quyền gửi email.
2. Xác minh domain dùng trong `MAIL_FROM`.
3. Thêm DNS SPF và DKIM do nhà cung cấp cấp. Nên thêm DMARC sau khi xác minh gửi nhận ổn định.
4. Đặt `APP_ORIGIN` là URL HTTPS công khai chính xác của app. Link reset sẽ trỏ về URL này.
5. Chọn đúng cặp cổng và bảo mật: thường `587` với `SMTP_SECURE=false` hoặc `465` với `SMTP_SECURE=true`. Làm theo hướng dẫn của nhà cung cấp.

Ở local development, SMTP là tùy chọn. Nếu không có `SMTP_HOST` và `MAIL_FROM`, app không gửi mail thật mà in reset link vào log của server để bạn thử luồng. Production phải cấu hình SMTP và `APP_ORIGIN` HTTPS trước khi bật tính năng cho người dùng.

## Kiểm thử

```sh
npm run typecheck
npm run build
TEST_DATABASE_URL=postgres://.../memory_test npm run test:integration
```

Integration test cần một database PostgreSQL thử nghiệm riêng và sẽ xóa dữ liệu test của chính nó.

## Đưa lên server

Server cần Node.js, PostgreSQL, `.env` với mật khẩu mạnh, thư mục upload bền vững, và reverse proxy HTTPS. Chạy `npm run build`, sau đó `npm start`; chỉ mở HTTPS qua reverse proxy, không public trực tiếp port Node.js hoặc PostgreSQL.
