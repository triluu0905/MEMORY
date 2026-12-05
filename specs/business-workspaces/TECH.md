# Business workspaces: technical spec

Hành vi nằm trong [PRODUCT.md](PRODUCT.md). Tài liệu này tham chiếu mục của PRODUCT.md bằng "P<số>". Mọi tên file và hàm dưới đây lấy từ mã hiện tại trong `app/`, trừ các mục ghi "mới".

## Hiện trạng liên quan

- Server là một file `server/server.ts` (372 dòng), Node `http`, `pg`, không framework. Route khớp bằng `url.pathname`. Static file lấy từ `dist/`.
- Id workspace chính là id user chủ. `workspaces.user_id` là khóa chính và FK tới `users`. `attachments.user_id`, `workspace_members.workspace_owner_id`, `workspace_invitations.workspace_owner_id`, `workspace_activities.workspace_owner_id`, `sample_history.workspace_owner_id` đều là FK tới `users(id)`.
- Client chọn workspace bằng tham số `?workspace=<uuid>` (`src/workspace.ts`, `src/app.ts`, `src/members.ts`). `workspaceAccess()` kiểm tra tham số này bằng `membership()`.
- Quyền chỉ gồm `owner | editor | viewer`. Các endpoint quản lý thành viên yêu cầu `owner`.
- Hạn mức file tính theo `attachments.user_id = ownerId`, tức theo workspace.
- Gửi mail chỉ có `sendPasswordReset`, dùng `nodemailer` và không có hàng đợi. Chưa có tác vụ nền nào.
- `limited(req, scope, subject?)` đếm trong cửa sổ 15 phút, lưu trong bộ nhớ. Mỗi loại yêu cầu có hạn mức riêng (`AUTH_LIMITS` trong `server/rate-limit.ts`): đăng ký 10/IP, đăng nhập 40/IP và 8/(IP, tên đăng nhập), quên mật khẩu 10/IP và 5/(IP, email), đặt lại 20/IP, xác minh 30/IP, gửi lại xác minh 30/IP và 6/(IP, tài khoản). IP là mục cuối của `X-Forwarded-For` khi `TRUST_PROXY=true`, nếu không là `req.socket.remoteAddress`. Nhờ đếm theo (IP, đối tượng), một tài khoản bị đoán mật khẩu không khóa những người khác cùng IP.

Chưa kiểm tra: tên ràng buộc FK trong DB thật, các đường dẫn tương đối trong `app.html` và `members.html`, và `workspace-ui.ts` (918 dòng). Cần kiểm tra ba mục này trước khi bắt đầu lát 0 và lát 1.

## Quyết định thiết kế

1. **Tách "workspace" khỏi "user".** Thêm bảng `workspace_registry`. Id workspace cá nhân vẫn bằng id user, nên dữ liệu và URL cũ không đổi. Workspace business có uuid riêng. Các FK hiện đang trỏ tới `users` được đổi sang trỏ tới `workspace_registry`. Tên cột giữ nguyên (`user_id`, `workspace_owner_id`) để mọi câu truy vấn hiện có tiếp tục chạy, chỉ ghi chú trong schema rằng giá trị là id workspace.
2. **Tổ chức là lớp bên trên.** Bảng mới `organizations`, `organization_members`, `organization_invitations`, `organization_activities`. Workspace business trỏ về tổ chức qua `workspace_registry.organization_id`.
3. **Admin business không có hàng trong `workspace_members`.** Quyền truy cập workspace của admin được suy ra từ `organization_members` lúc truy cập. Nhờ vậy thêm hoặc bớt admin không cần đồng bộ hàng nào (P19).
4. **Admin hệ thống không có đường vào nội dung.** Cờ `users.is_system_admin` chỉ được dùng trong `/api/admin/*`. `workspaceAccess()` và `accessFor()` không đọc cờ này (P19, P49).
5. **Việc nền chạy trong tiến trình Node, trạng thái nằm trong PostgreSQL.** Một vòng `setInterval` mỗi 60 giây xử lý việc đến hạn bằng `FOR UPDATE SKIP LOCKED`. Khởi động lại hay chạy hai tiến trình đều không làm mất hoặc lặp việc.
6. **Mail đi qua bảng outbox.** Không gửi mail trong request. Có thử lại và khử trùng.
7. **Thanh toán qua giao diện nhà cung cấp.** Bản `mock` đầu tiên, `vnpay` và `momo` thêm sau. Trạng thái đơn chỉ đổi trong một hàm server duy nhất.
8. **Kiểm quyền tính năng chuyên gói ở server.** Giao diện chỉ phản ánh kết quả.

## Schema (thêm vào `server/schema.sql`, mọi lệnh phải chạy lại được nhiều lần)

```sql
CREATE TABLE IF NOT EXISTS workspace_registry (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('personal','business')),
  owner_user_id uuid REFERENCES users(id) ON DELETE CASCADE,   -- chỉ cho personal
  organization_id uuid,                                         -- chỉ cho business, FK thêm sau
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind='personal' AND owner_user_id=id AND organization_id IS NULL)
      OR (kind='business' AND owner_user_id IS NULL AND organization_id IS NOT NULL))
);
INSERT INTO workspace_registry(id,kind,owner_user_id,name)
  SELECT id,'personal',id,name FROM users ON CONFLICT DO NOTHING;
```

Sau khi backfill, đổi FK của 6 bảng (`workspaces`, `attachments`, `workspace_members`, `workspace_invitations`, `workspace_activities`, `sample_history`) từ `users(id)` sang `workspace_registry(id) ON DELETE CASCADE`. Làm trong một khối `DO $$` cho mỗi bảng: bỏ ràng buộc cũ theo tra cứu `pg_constraint` (không đoán tên), thêm ràng buộc có tên cố định nếu chưa có. Mô hình `workspace_members.user_id` vẫn trỏ tới `users`.

Bảng mới:

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| `organizations` | `id`, `name`, `status` (`active`,`suspended`), `suspended_reason`, `plan_code`, `plan_expires_at`, `created_by`, `created_at` | Thêm FK từ `workspace_registry.organization_id`. |
| `organization_slugs` | `slug` PK (chữ thường), `organization_id`, `kind` (`current`,`reserved`,`redirect`), `redirect_until` | Một bảng giữ tính duy nhất toàn hệ thống cho slug hiện tại, slug đang giữ chỗ và slug cũ. Chỉ mục duy nhất từng phần: một dòng `current` mỗi tổ chức. Ràng buộc `slug ~ '^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$'`. |
| `organization_members` | PK (`organization_id`,`user_id`), `role` (`admin`,`member`), `joined_at` | Quy tắc "luôn còn một admin" kiểm trong giao dịch, không biểu diễn được bằng ràng buộc. |
| `organization_invitations` | như `workspace_invitations`, vai trò `admin` hoặc `member` | Hết hạn 7 ngày, hash token như hiện tại. |
| `organization_activities` | `organization_id`, `actor_id`, `target_id`, `type` (`member_joined`,`member_left`,`member_removed`,`role_changed`), `created_at` | P16. Bảng `workspace_activities` hiện chỉ cho 3 loại sự kiện nên không dùng lại. |
| `slug_change_requests` | `organization_id`, `requested_by`, `new_slug`, `status` (`pending`,`approved`,`rejected`,`cancelled`,`applied`,`failed`), `reject_reason`, `decided_by`, `decided_at`, `apply_at`, `applied_at` | Chỉ mục duy nhất từng phần: mỗi tổ chức một yêu cầu ở trạng thái `pending` hoặc `approved`. |
| `payment_orders` | `id`, `organization_id`, `plan_code`, `amount`, `currency`, `provider` (`mock`,`vnpay`,`momo`), `provider_ref`, `status` (`pending`,`paid`,`failed`,`expired`,`cancelled`), `created_by`, `created_at`, `paid_at`, `expires_at` | `UNIQUE(provider, provider_ref)` để khử trùng callback. Không lưu số thẻ hay thông tin xác thực. |
| `email_outbox` | `id`, `to_email`, `subject`, `text`, `html`, `dedupe_key` UNIQUE, `status`, `attempts`, `next_attempt_at`, `sent_at` | Sweeper gửi qua `nodemailer`. |
| `admin_audit_log` | `id`, `actor_id`, `action`, `organization_id`, `reason`, `details jsonb`, `created_at` | Trigger `BEFORE UPDATE OR DELETE` ném lỗi, nên log chỉ thêm vào được (P54). |

Cột mới trên `users`: `is_system_admin boolean NOT NULL DEFAULT false`. Cờ chỉ đặt được bằng SQL hoặc script `npm run admin:grant -- <email>` (mới). Không có endpoint nào đặt cờ (P48).

**Rollback.** Các bảng mới là bổ sung, bỏ đi không ảnh hưởng gì. Việc đổi FK chỉ đảo ngược được khi chưa có dữ liệu business, vì workspace business không có hàng trong `users`. Sao lưu `pg_dump -Fc` trước khi chạy lát 0.

## Truy cập và vai trò

Thay `membership()` và `workspaceAccess()` bằng một hàm duy nhất `accessFor(account, workspaceId)` trả về `{ kind, role, canManage, organizationId, organizationStatus }`:

1. Tra `workspace_registry`. Không có: từ chối.
2. Personal: dùng `workspace_members` như hiện nay. `canManage` khi `role = owner`.
3. Business: nếu tổ chức `suspended`, từ chối (P52). Nếu người dùng là `admin` của tổ chức: `role = editor`, `canManage = true`. Ngược lại dùng hàng trong `workspace_members` (chỉ `editor` hoặc `viewer`), `canManage = false`.
4. Mọi endpoint hiện có (`/api/workspace`, `/api/sample-history`, `/api/files*`, `/api/workspaces/:id/*`) chuyển sang `accessFor`. Endpoint quản lý yêu cầu `canManage`.

`GET /api/workspaces` chỉ trả `kind = 'personal'`, để `members.html` và luồng chia sẻ workspace cá nhân giữ nguyên (P7, P43). Lời mời workspace (`/api/workspaces/:id/invitations`) trả 400 với workspace business. Lời mời business đi qua `/api/organizations/:id/invitations`.

Lỗi trả về khi không có quyền hoặc không tồn tại dùng cùng một mã và một thông điệp (P22).

## API mới

| Endpoint | Quyền | Mô tả |
|---|---|---|
| `GET /api/slugs/check?slug=` | đăng nhập | Trả `{available, reason}` để hiển thị sớm (P4). Không có tính ràng buộc. Giới hạn tốc độ riêng theo user, và client chờ 300 ms trước khi hỏi. |
| `POST /api/organizations` | đăng nhập | `{name, slug}`. Một giao dịch: chèn `organizations`, `organization_slugs(current)`, `organization_members(admin)`, một `workspace_registry` mặc định. PK của `organization_slugs` quyết định bên thắng khi hai người tạo cùng lúc, bên thua nhận 409 (P25, P26, P27). |
| `GET /api/me/organizations` | đăng nhập | Danh sách business của người dùng, cho bộ chuyển (P6). |
| `GET /api/organizations/by-slug/:slug` | đăng nhập | Trả tổ chức và vai trò nếu là thành viên. Nếu là slug `redirect` còn hạn và người gọi là thành viên, trả `{redirectTo}`. Mọi trường hợp khác trả lỗi chung (P22, P47). |
| `GET/POST/DELETE /api/organizations/:id/members`, `PATCH .../members/:userId` | thành viên đọc, admin ghi | Đổi vai trò, xóa, tự rời. Giao dịch khóa dòng `organizations` rồi đếm admin, từ chối nếu thao tác để lại 0 admin (P10, P11, P15). Xóa thành viên cũng xóa mọi hàng `workspace_members` của họ trong tổ chức đó (P14). |
| `POST /api/organizations/:id/invitations`, `POST /api/org-invitations/accept` | admin, đăng nhập | Như luồng hiện tại: token băm, 7 ngày, đúng email (P12). |
| `GET/POST /api/organizations/:id/workspaces`, `PATCH`, `DELETE` | thành viên xem phần được thêm, admin ghi | Tạo, đổi tên, xóa. Xóa nhận tên workspace trong body và so khớp (P17). `PUT .../workspaces/:wid/members/:userId` gán `editor` hoặc `viewer` cho thành viên tổ chức (P18). |
| `GET /api/organizations/:id/activities` | admin | P16. |
| `POST /api/organizations/:id/slug-requests`, `DELETE .../:requestId` | admin | Kiểm tra slug như `slugs/check` rồi chèn yêu cầu. Slug đã dùng hay bị cấm thì trả lỗi, không tạo yêu cầu (P3). |
| `POST /api/organizations/:id/payments`, `GET .../payments` | admin | Tạo đơn, xem lịch sử (P28, P35). |
| `POST /api/payments/callback/:provider`, `GET /api/payments/return` | công khai, có chữ ký | Callback server tới server và trang quay lại. Xem phần thanh toán. |
| `GET /api/admin/organizations`, `GET /api/admin/slug-requests`, `POST .../approve`, `.../reject`, `POST .../suspend`, `.../unsuspend`, `POST .../activate-plan`, `POST .../reassign-admin`, `GET /api/admin/audit` | `is_system_admin` | Chỉ chọn cột metadata, không có câu truy vấn nào chạm `workspaces.data`, `attachments` hay `sample_history` (P49, P50, P51, P52, P53). Mỗi thao tác ghi `admin_audit_log` trong cùng giao dịch và bắt buộc có `reason` với khóa, kích hoạt, gán lại, từ chối. |

`GET /api/me` thêm `isSystemAdmin`. `GET /api/workspace` thêm `features`, `organization` (id, tên, slug, trạng thái gói) và `canManage`.

## Định tuyến địa chỉ `/<slug>`

- `staticFile()` hiện trả 404 khi không có file. Thêm quy tắc: nếu đường dẫn khớp `^/([a-z0-9-]{3,40})(/settings)?/?$` và không có file tương ứng trong `dist/`, trả `app.html` hoặc `business.html` (mới). Client đọc slug từ `location.pathname`, rồi gọi `by-slug`.
- Danh sách slug bị cấm là một hằng số dùng chung cho validator và router. Phải chứa `api`, `assets`, `admin`, `app`, `index`, `login`, `signup`, `members`, `forgot-password`, `reset-password`, `create-business`, `business`, `settings`. Một test duyệt `dist/*.html` và thư mục cấp một trong `dist/`, và thất bại nếu có tên chưa được cấm (P2).
- Trang được phục vụ ở độ sâu khác nên mọi đường dẫn tương đối trong `app.html`, `members.html`, `src/app.ts` (`location.replace('login.html')`), `src/members.ts` phải đổi thành tuyệt đối (`/login.html`, `/app.html`). Vite mặc định `base: '/'` nên `/assets/...` đã tuyệt đối. Cần kiểm tra bằng cách mở `/<slug>` và xem tab network.
- Người chưa đăng nhập: chuyển tới `/login.html?next=<đường dẫn>`. `login.ts` chỉ chấp nhận `next` khi bắt đầu bằng một `/` và không phải `//` hay có scheme, tránh open redirect (P23).
- Chuyển hướng slug cũ làm ở client sau khi xác thực, dựa vào `redirectTo`, vì P22 yêu cầu người ngoài không phân biệt được slug cũ với slug không tồn tại.

## Đổi slug

1. Gửi yêu cầu: kiểm tra, chèn `slug_change_requests(pending)`, đưa mail cho mọi `is_system_admin` vào outbox (`dedupe_key = request-<id>-<userId>`) (P44).
2. Duyệt: giao dịch khóa dòng yêu cầu. Chèn `organization_slugs(new_slug, kind='reserved')`, nếu xung đột PK thì đánh dấu `failed` và báo admin business (P45). Nếu thành công: `status='approved'`, `apply_at = now() + 1 giờ`, ghi audit, đưa mail cho mọi thành viên tổ chức nêu địa chỉ mới và `apply_at` (P47).
3. Sweeper áp dụng khi `apply_at <= now()`: trong một giao dịch, slug `current` thành `redirect` với `redirect_until = now() + 30 ngày`, slug `reserved` thành `current`, yêu cầu thành `applied` (P46, P47).
4. Sweeper xóa dòng `redirect` hết hạn để nhả slug. Truy vấn đọc cũng bỏ qua dòng `redirect` đã hết hạn, nên không phụ thuộc vào nhịp của sweeper.
5. Đổi slug lần hai trong 30 ngày: các dòng `redirect` cũ giữ nguyên `redirect_until` của chúng. `by-slug` trả `redirectTo` là slug `current` của tổ chức.
6. Hủy bởi admin business chỉ hợp lệ khi `pending`. Hủy yêu cầu `approved` chưa áp dụng không có trong spec, nên bị từ chối.

Hai điểm cần xác nhận về cách đọc spec: "trong vòng 1 giờ" được cài là cố định `apply_at = duyệt + 1 giờ`, để email nêu đúng thời điểm, sai số tối đa bằng một nhịp sweeper (60 giây). Biến môi trường `SLUG_CHANGE_DELAY_SECONDS` và `SLUG_REDIRECT_DAYS` cho phép test rút ngắn.

## Thanh toán

- `server/payments/provider.ts` mới: `create(order) -> { redirectUrl }` và `verifyCallback(req) -> { providerRef, status, amount }`. `mock.ts`, `vnpay.ts`, `momo.ts`.
- Một hàm duy nhất `settleOrder(orderId, outcome)` đổi trạng thái đơn. Giao dịch khóa dòng đơn, chỉ chấp nhận chuyển từ `pending`, kiểm số tiền khớp đơn đã lưu, đặt `paid` và đặt `plan_expires_at = greatest(now(), plan_expires_at) + số ngày của gói`. Gọi lại với cùng đơn là không làm gì (P33, P34). Chỉ callback đã xác minh gọi hàm này. Không có endpoint nào cho phép trình duyệt tự báo thành công (P31).
- Đơn `pending` quá hạn (cấu hình, mặc định 24 giờ) được sweeper đặt `expired`.
- **Bản mock:** chỉ nạp khi `PAYMENT_MOCK=true` và `NODE_ENV !== 'production'`. Nếu `NODE_ENV=production` mà `PAYMENT_MOCK=true`, tiến trình thoát với lỗi khi khởi động (P30). Trang mock do server trả, có hai nút gọi cùng đường callback, và ghi rõ "Thanh toán thử, không trừ tiền".
- **VNPay và MoMo:** chưa cài. Khi làm, đọc tài liệu chính thức và dùng sandbox. Khóa merchant do bạn điền vào `.env` trên server, không đưa vào mã, không đưa vào chat. Callback server tới server không có header `Origin`, nên kiểm tra origin hiện tại (`originMatches`) cho qua; xác thực dựa vào chữ ký của nhà cung cấp. Viết thêm phần bổ sung cho `TECH.md` khi đến lát 4.
- Giá và gói chưa chốt: gói đặt trong cấu hình `server/plans.ts` (mới), với `amount` lấy từ biến môi trường `PLANS_JSON`. Chưa đặt giá mặc định.

## Quyền tính năng chuyên gói

- `server/entitlements.ts` (mới): `isPlanActive(org)` là `plan_expires_at > now()`. Danh sách tính năng chia hai nhóm trong mã: `CORE` (luôn mở) và `PAID` (cần gói còn hạn). Hiện `PAID` rỗng vì bạn chưa chốt danh sách (P37).
- Mỗi endpoint của tính năng chuyên gói gọi `requireFeature(access, key)` và trả 402 kèm lý do. Giao diện đọc `features` từ `GET /api/workspace` chỉ để khóa nút và hiện thông báo (P38). Gia hạn thành công có hiệu lực ngay vì `features` tính lại mỗi lần tải (P40).
- Hết hạn không xóa hay ẩn dữ liệu và không chặn xuất file (P39). Test dùng một tính năng giả khai báo trong test để chứng minh cơ chế.
- Cảnh báo 7 ngày trước hạn (P36): tính khi tải `GET /api/workspace`, không cần việc nền.

## Mail và việc nền

- `server/mail.ts` (mới): `enqueueMail({to, key, template, vars, language})`. Mẫu vi và en theo cột `users.language` (P41). Chuyển `sendPasswordReset` sang cùng nơi nhưng giữ nguyên hành vi (gửi trực tiếp, không qua outbox) để không đổi luồng quên mật khẩu.
- Mail xác minh email đi qua outbox (2026-12-05): token và dòng outbox cùng một giao dịch, khóa `verify:<userId>:<tokenHash>`, gửi ngay sau khi lưu (`kickMail`) rồi sweeper thử lại nếu lỗi. Gửi lại link thì xóa dòng `pending` của link cũ. Nội dung (có link) bị xóa sau khi `sent` hoặc `failed`. Mail quên mật khẩu cũng đi qua outbox theo cách này (khóa `reset:<userId>:<tokenHash>`). Trang admin có mục "Mail gửi lỗi": `GET /api/admin/mail-failed`, `POST /api/admin/mail/:id/resend` (chỉ khi còn nội dung) và `/dismiss`, cả hai ghi nhật ký. Mail có link dùng một lần không gửi lại được, người dùng phải yêu cầu lại.
- Quên mật khẩu tối đa 3 mail mỗi giờ cho mỗi tài khoản (`RESET_LIMITS` trong `server/invitation-limits.ts`, đếm từ outbox). Quá hạn mức thì không đổi token, không gửi mail, và vẫn trả 202 như cũ để không lộ địa chỉ nào tồn tại. Sweeper xóa dòng outbox `sent` cũ hơn 30 ngày (`OUTBOX_RETENTION_DAYS`); dòng `failed` giữ đến khi admin xóa. Kiểm thử: `tests/mail-retention.mjs`.
- Không có SMTP và không phải production: ghi link vào log như hiện tại. Ở production thiếu `SMTP_HOST` hoặc `MAIL_FROM` thì máy chủ không khởi động (`assertConfig`). Khi khởi động, `checkMailer` gọi `transport.verify()`; lỗi chỉ ghi log mức error, không dừng máy chủ. Mail gửi lỗi sau 5 lần thử chuyển `failed` và hiện trong mục "Mail gửi lỗi" của trang admin.
- Sweeper `server/jobs.ts` (mới) chạy mỗi 60 giây: áp dụng đổi slug, nhả slug hết hạn, hết hạn đơn thanh toán, gửi outbox. Mail lỗi thử lại với khoảng chờ tăng dần, tối đa 5 lần rồi `failed`. Nếu sau này chạy nhiều tiến trình, `SKIP LOCKED` giữ an toàn.

## Giao diện

- Module mới, không nhồi vào `workspace-ui.ts`: `src/orgs.ts` (bộ chuyển cá nhân/business, tải theo slug), `src/business.ts` (trang `business.html`: thành viên, vai trò, workspace, đổi slug, gói và thanh toán), `src/create-business.ts`, `src/admin.ts`. Thêm các trang vào `vite.config.ts` `rollupOptions.input`.
- `workspace-ui.ts` chỉ cần đọc `canManage`, `features` và `organization` từ `window.MemoryWorkspace`. Chưa đọc file này nên mức thay đổi tối thiểu cần xác nhận khi bắt đầu lát 1.
- Mọi chuỗi mới thêm vào `src/language-map.json` cho vi và en (P41). Biểu mẫu có `label`, `aria-describedby` cho lỗi, và thao tác được bằng bàn phím (P42).

## Rủi ro và việc có sẵn cần xử lý

1. **Giới hạn tốc độ dùng chung toàn site.** `limited()` khóa theo `req.socket.remoteAddress`. Sau reverse proxy mọi người dùng cùng một địa chỉ `127.0.0.1`, nên chỉ 20 lần đăng nhập hoặc đăng ký mỗi 15 phút cho cả hệ thống. Đã có sẵn, và sẽ chặn đăng ký business khi có nhiều người. Đã xử lý (2026-12-05): hạn mức riêng từng loại và đếm theo (IP, đối tượng). Còn lại: bật `TRUST_PROXY=true` khi chạy sau proxy; bảng đếm nằm trong bộ nhớ nên mất khi khởi động lại và không chia sẻ giữa nhiều tiến trình.
2. **Hạn mức file đang tính theo workspace.** Với business, mỗi workspace có hạn mức riêng cho đến khi bạn chốt hạn mức. Tách thành hàm `quotaBytes(workspaceId)` để sau này đổi sang theo tổ chức mà không sửa nhiều chỗ.
3. **Sweeper một tiến trình.** An toàn khi chạy lại nhưng khi tắt máy thì việc đến hạn trễ. Chấp nhận được cho một VM.
4. **Đường dẫn tương đối.** Nếu sót một liên kết tương đối, trang ở `/<slug>` sẽ lỗi. Test trình duyệt phải đi qua đường dẫn này.
5. **Slug lộ sự tồn tại business.** `slugs/check` cho biết slug đã dùng. Chấp nhận vì slug vốn công khai theo thiết kế, nhưng cần giới hạn tốc độ để không bị dò hàng loạt.

## Kế hoạch triển khai

| Lát | Nội dung | Điều kiện hoàn thành |
|---|---|---|
| 0 | `workspace_registry`, đổi FK, `accessFor`, `GET /api/workspaces` chỉ personal. Chưa có tính năng mới. | `npm run test:integration` hiện có vẫn xanh, hành vi cá nhân không đổi. Backup và restore thử trên bản sao DB. |
| 1 | Tổ chức, thành viên, admin, nhiều workspace, `/<slug>`, tạo business, bộ chuyển, cô lập (P1 đến P27 trừ đổi slug) | Test mới ở `tests/business.mjs`: cô lập hai tổ chức, quy tắc admin cuối cùng, xóa thành viên, slug trùng đồng thời, slug cấm. Kiểm tra trình duyệt qua `/<slug>`. |
| 2 | Outbox, sweeper, đổi slug, trang admin hệ thống (hàng đợi duyệt, danh sách, khóa, gán admin, audit) | Test chạy sweeper với `SLUG_CHANGE_DELAY_SECONDS` ngắn: duyệt, áp dụng, chuyển hướng, hết hạn. Test admin hệ thống không đọc được nội dung workspace. Log audit từ chối UPDATE và DELETE. |
| 3 | Thanh toán mock, đơn, `settleOrder`, entitlements, giao diện gói | Test callback lặp lại không tính hai lần, trình duyệt không tự đặt `paid`, hết hạn khóa tính năng giả nhưng vẫn mở tính năng chính, production với `PAYMENT_MOCK=true` thoát khi khởi động. |
| 4 | VNPay và MoMo thật trên sandbox | Cần tài liệu chính thức, khóa sandbox do bạn cung cấp qua `.env`, và giá gói. Làm sau khi bạn chốt dịch vụ. |

Mỗi lát phải qua `npm run build` và `npm run test:integration` trước khi sang lát sau. Lát 0 và lát 1 nên là hai thay đổi riêng để lát 0 có thể quay lui được.

## Kiểm thử

- `tests/business.mjs` (mới) dùng cùng cách dựng của `tests/integration.mjs`: khởi chạy server trên DB tạm, cổng ngẫu nhiên. Tách phần dựng chung (`call`, đăng ký user, dọn dẹp) ra `tests/helpers.mjs` để hai bộ test dùng chung.
- Test tự động chứng minh các bất biến an toàn: P11 (admin cuối), P14 (xóa thành viên mất quyền ngay), P21 và P22 (cô lập, cùng thông điệp lỗi), P31 và P34 (thanh toán chỉ từ callback, khử trùng), P49 và P55 (admin hệ thống không có đường tới nội dung), P54 (log không sửa được), P30 (mock tắt ở production).
- Kiểm tra trình duyệt thủ công: `/<slug>` khi chưa đăng nhập, chuyển cá nhân và business, chuyển hướng slug cũ, hai trình duyệt sửa cùng workspace business (409), bố cục điện thoại.

## Bản đồ độ phủ

P1 đến P8: schema, `organization_slugs`, `by-slug`, `/api/me/organizations`. P9 đến P16: `organization_members`, `accessFor`, API thành viên. P17 đến P20: `workspace_registry` kind business, API workspace. P21 đến P23: `accessFor`, định tuyến, `next`. P24 đến P27: `POST /api/organizations`. P28 đến P36: thanh toán và entitlements. P37 đến P40: entitlements. P41 đến P43: mail, i18n, không thay đổi cá nhân. P44 đến P47: đổi slug. P48 đến P55: admin hệ thống.
