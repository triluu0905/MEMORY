# Thiết kế kỹ thuật: quyền theo dự án, lưu gộp, thông báo gộp

Trạng thái: bản nháp 2026-11-29, các câu hỏi mở đã chốt, viết sau khi chủ sản phẩm duyệt `ACCEPTANCE.md` (Gate 3). Chưa code. Nguồn: D-27, FR-PA-01 đến FR-PA-14. Mức R1.

## Hiện trạng (đã đọc code)

- `workspaces.data` là một blob jsonb, một revision bigint cho cả workspace. Dự án nằm trong `data.projects[]`, lồng nhau qua `children`. `data.charts[]` là mảng ở cấp workspace.
- `PUT /api/workspace` (`routes/workspace.ts`): `AccessPolicy.forRequest(write=true)` chỉ kiểm vai trò workspace, rồi `validateWorkspace`, rồi `ownerChangeProblem` (D-26), rồi `repos.workspaces.save` so revision trong giao dịch `FOR UPDATE`. Revision lệch trả 409.
- Tệp đính kèm lưu theo workspace (`attachments.user_id`), không theo dự án. Đường tải lên không biết dự án nào.
- Lịch sử mẫu ghi trong `save` bằng `diffSamples(trước, sau)`.
- Đã có vòng lặp nền mẫu: `outbox.ts` dùng `setInterval(...).unref()`.

## Mô hình dữ liệu mới

| Bảng | Cột | Ghi chú |
|---|---|---|
| `project_members` | `workspace_id`, `project_id`, `user_id`, `role` (`owner` hoặc `editor`), `granted_by`, `created_at` | Khóa chính `(workspace_id, project_id, user_id)`. Mỗi dự án đúng một dòng `owner` |
| `project_state` | `workspace_id`, `project_id`, `parent_id`, `hash`, `rev`, `updated_at` | `hash` băm phần riêng của dự án, **không gồm `children`** |
| `project_access_requests` | `id`, `workspace_id`, `project_id`, `requester_id`, `status` (`pending`, `approved`, `rejected`), `created_at`, `decided_by` | Duy nhất một dòng `pending` cho mỗi cặp (người, dự án) |
| `project_follows` | `workspace_id`, `project_id`, `user_id` | Chỉ ảnh hưởng thanh bên |
| `project_changes` | `id`, `workspace_id`, `project_id`, `actor_id`, `saved_at`, `parts` (mẫu, quy trình, flowchart, tệp), `batch_id` nullable | Mỗi lần lưu của người không phải chủ ghi một dòng |
| `notifications` | `id`, `user_id`, `kind`, `payload jsonb`, `created_at`, `read_at` | Bản đầu chỉ `project_changes_batch` và `access_request` |

Tất cả có khóa ngoại tới workspace, xóa theo workspace. Không bảng nào sửa `workspaces.data`, nên mã cũ vẫn chạy khi quay lại (rollback).

## Quyền sửa một dự án

Một hàm duy nhất, đặt cạnh `AccessPolicy`, trả lời "người này sửa được dự án này không" (Q2):

1. Workspace không ghi được (viewer, business bị khóa) thì không.
2. Admin business thì có, ở mọi dự án của business.
3. Chủ workspace cá nhân thì có, ở mọi dự án của workspace mình.
4. Còn lại: có dòng `project_members` ở dự án đó **hoặc ở một tổ tiên** của nó (kế thừa xuống dự án con, FR-PA-06).

Quyền không kế thừa lên: người tạo dự án con không có quyền ở dự án cha.
Viewer workspace không bao giờ có dòng `project_members` (chặn khi cấp, P12).
Từ chối quyền và "không tìm thấy" dùng cùng một câu trả lời (Q2).

## Thuật toán `PUT /api/workspace`

Đầu vào mới: `baseHashes: { [projectId]: string }`, mã băm client thấy lúc tải. Thiếu `baseHashes` thì chạy đường cũ (P34).

Trong một giao dịch, khóa dòng workspace `FOR UPDATE`:

1. Phẳng hóa cây `projects` cũ (từ DB) và mới (từ client) thành `Map<id, {parentId, ownFields, position}>`. `ownFields` là dự án bỏ `children`.
2. Với mỗi `id` trong bản mới: `clientChanged = hash(ownFields) !== baseHashes[id]`; `serverChanged = project_state.hash !== baseHashes[id]`.
   - Không `clientChanged`: giữ bản của máy chủ (P30).
   - `clientChanged` và không `serverChanged`: thay đổi sạch, kiểm quyền (bước 3).
   - Cả hai: xung đột, gom `id` vào danh sách.
   - `id` mới (không có ở DB): dự án gốc thì mọi người ghi được workspace tạo được; dự án con thì **chỉ người có quyền sửa dự án cha** tạo được (chủ, người được cấp, admin business). Chủ của dự án mới là người lưu. `id` đã có ở workspace khác hoặc đã tồn tại mà client coi là mới: từ chối (P11).
3. Kiểm quyền **chỉ trên phần client thay đổi**: sửa, đổi tên, đổi trạng thái, lưu trữ, xóa, di chuyển (đổi `parentId`) đều cần quyền sửa. Di chuyển cần quyền ở cả cha cũ và cha mới (P10). Thiếu quyền ở bất kỳ dự án nào: 403, không lưu gì (P7).
4. Có xung đột: 409 với `conflicts: [projectId...]`, không lưu gì (P29, P31). Xóa dự án mà máy chủ đã đổi nó kể từ `baseHash` cũng là xung đột.
5. Không xung đột: dựng blob mới = bản máy chủ + các thay đổi sạch + dự án mới. Thứ tự anh em: giữ thứ tự máy chủ, chèn dự án mới theo vị trí client gửi, đổi thứ tự của client chỉ áp lên các dự án client có quyền sửa cha của chúng. Thứ tự không tính là xung đột (P32).
6. Chạy `validateWorkspace` và `ownerChangeProblem` trên blob dựng ra, như hiện nay (D-26 giữ nguyên).
7. Ghi `workspaces.data`, tăng `revision`, cập nhật `project_state`, ghi `sample_history` bằng `diffSamples(cũ, mới)`, ghi `project_changes` cho các dự án người không phải chủ đã sửa. Cùng giao dịch.
8. Trả `{ revision, hashes }` cho mọi dự án để client cập nhật `baseHashes`.

`GET /api/workspace` trả thêm `hashes` và vai trò hiệu lực của người gọi trên từng dự án (`canEdit`, `isOwner`), để giao diện tắt nút. Máy chủ vẫn là nơi quyết định.

### Cách băm hiệu quả (đã đo, 2026-11-29)

Đo thực tế: 4 workspace trong bản backup mới nhất nặng 1,1 đến 6,9 KB mỗi blob. Đo tổng hợp bằng dữ liệu giả cỡ lớn (Node, SHA-1, khóa sắp xếp ổn định):

| Quy mô | Kích thước blob | Phân tích JSON | Băm mọi dự án |
|---|---|---|---|
| 20 dự án | 209 KB | 1,4 ms | 5,3 ms |
| 100 dự án | 2,0 MB | 23 ms | 31 ms |
| 300 dự án | 9,1 MB | 57 ms | 153 ms |

Dữ liệu thật nhỏ hơn mức đo nhỏ nhất hàng chục lần, nên chi phí băm không đáng kể. Vẫn thiết kế sao cho không thành vấn đề khi lớn lên:

1. **Băm ngoài khóa.** Tính băm các dự án client gửi trước khi mở giao dịch. Trong giao dịch `FOR UPDATE` chỉ so chuỗi băm (O(số dự án)), nên thời gian giữ khóa không phụ thuộc cỡ blob.
2. **Không băm lại bản đang lưu.** Băm của máy chủ đọc từ `project_state`, chỉ tính lại cho dự án vừa ghi.
3. **Client không bao giờ tự tính băm.** Client chỉ gửi lại chuỗi băm máy chủ đã đưa lúc tải. Nhờ đó không có chuyện hai bên chuẩn hóa JSON khác nhau.
4. **Chuẩn hóa một chỗ.** Một hàm `canonicalHash(ownFields)` duy nhất (khóa sắp xếp, bỏ `children`). jsonb đổi thứ tự khóa khi lưu, nên chỉ hàm này mới được tạo băm. Có test: lưu, đọc lại, băm lại phải ra đúng băm đã trả lúc lưu.
5. **Lưu delta là lối nâng cấp sau, không làm ngay.** Nếu blob vượt khoảng 2 MB, cho client gửi chỉ các dự án đã đổi kèm băm gốc. Đổi này không đổi quy tắc xung đột, chỉ đổi dung lượng gửi. Ngưỡng cảnh báo: ghi log khi một lần băm vượt 100 ms.

Revision toàn workspace vẫn tăng mỗi lần lưu, dùng làm tín hiệu cho client cũ (P34) và cho tải lại.

### Biểu đồ (`data.charts`)

Chốt 2026-11-29: biểu đồ là tài nguyên chung của workspace, mọi người có quyền ghi workspace (không phải viewer) sửa được; xung đột theo từng biểu đồ, cùng cơ chế mã băm. 
### Tệp đính kèm

Tải tệp lên vẫn là thao tác cấp workspace (cần quyền ghi workspace). Việc gắn tệp vào dự án người khác là thay đổi blob nên bị chặn ở bước 3 (P6). Tệp mồ côi do bị chặn sẽ dọn theo quy tắc hiện có, không thuộc phạm vi này.

## Cấp quyền và xin quyền

Endpoint mới, tất cả gọi `forRequest`, tất cả kiểm bằng hàm quyền ở trên:

| Endpoint | Ai gọi được |
|---|---|
| `GET /api/projects/access` | Thành viên workspace, trả chủ và người được cấp |
| `PUT /api/project-members` (cấp, đổi, thu hồi) | Chủ dự án hoặc admin business. Đối tượng phải là thành viên workspace, không phải viewer |
| `POST /api/project-access-requests` | Thành viên workspace chưa có quyền sửa. Giới hạn tần suất (P24) |
| `PUT /api/project-access-requests/:id` (đồng ý, từ chối) | Chủ dự án hoặc admin business, không phải chính người xin |
| `PUT /api/project-follows` | Thành viên workspace |

Mọi id ngoài business hoặc không tồn tại trả cùng câu trả lời (P25).

## Thông báo gộp theo đợt (P28)

- Mỗi lần lưu của người khác ghi `project_changes` (bước 7).
- Đợt của (người sửa, dự án) đóng khi: im 15 phút; đăng xuất (xóa phiên gọi hàm đóng); tín hiệu `pagehide` gửi `navigator.sendBeacon` tới endpoint đóng đợt (chỉ để đóng sớm); hoặc quá 2 giờ kể từ dòng đầu.
- Vòng lặp nền mỗi phút, theo mẫu `outbox.ts`, quét `project_changes` chưa có `batch_id` và đủ điều kiện đóng. Mỗi đợt tạo đúng một dòng `notifications` cho chủ rồi gán `batch_id`, trong một giao dịch có khóa dòng, nên chạy hai lần không gửi trùng và khởi động lại giữa đợt không mất (P28 g).
- Chủ tự sửa không sinh thông báo.
- Nội dung thông báo là dữ liệu, giao diện hiển thị bằng `textContent` (P23).
- Giao diện: biểu tượng chuông ở thanh trên, danh sách thông báo, đánh dấu đã đọc. Email chưa làm.

## Di chuyển dữ liệu có sẵn (P14, P27)

Một script idempotent, chạy tay sau backup:
1. Với mỗi dự án trong mọi `workspaces.data`, thêm dòng `project_state` (băm phần riêng) và dòng `project_members` `owner` cho chủ workspace cá nhân hoặc admin business đầu tiên (admin cũ nhất) của business.
2. Không ghi `workspaces.data`. So số dự án và băm blob trước sau bằng script kiểm.
3. Dự án thiếu dòng (dữ liệu trước migration, hoặc tạo giữa lúc chạy) vẫn mở được: hàm quyền coi dự án không có `project_members` là của chủ workspace và admin business (P27). Dòng thiếu được tạo khi lưu lần đầu.

## Thay đổi giao diện

- Mục "Dự án": lọc dự án của tôi (chủ hoặc có dòng `project_members`, kể cả qua tổ tiên).
- Mục "Workspace" mới: danh sách phẳng mọi dự án, tìm và lọc, mở chế độ chỉ xem, nút "Xin quyền sửa" và "Theo dõi".
- Hộp thoại cấp quyền trên trang dự án (chỉ chủ và admin thấy).
- Giữ dự án người khác ở chế độ chỉ xem bằng cơ chế viewer có sẵn.
- Xử lý 409 theo dự án: giữ bản đang làm, báo dự án xung đột, tải lại bản máy chủ của dự án đó.
- Tuân Q6 và dùng các lớp CSS có sẵn trong `app.html`, không tạo tên lớp mới.

## Thứ tự làm (mỗi bước qua gate riêng, R1 làm trước và một mình)

1. Schema và migration, kèm test P14, P27. **Đã code 2026-11-29**: `server/schema.sql` (6 bảng mới), `server/project-tree.ts` (`canonicalHash`, `flattenProjects`), `server/backfill-projects.ts` (`npm run backfill:projects`, chưa chạy trên DB thật), `tests/project-backfill.mjs` (`npm run test:projects`, qua trên `memory-test-pg`). P14 qua ở mức DB; P27 mới kiểm ở mức dữ liệu (blob không đổi khi không có dòng dự án), phần mở qua API làm ở bước 2 khi có hàm quyền.
2. Hàm quyền và kiểm quyền ghi trên `PUT` **chưa** gộp (P1 đến P11). Đường lưu giữ revision toàn workspace. **Đã code 2026-11-29**: `server/project-access.ts` (hàm thuần `checkProjectWrite`), `routes/workspace.ts` gọi hàm này sau khi so revision (lệch revision trả 409 trước), `repositories/workspaces.ts` ghi `project_members` (người tạo là chủ), `project_state` và dọn dòng khi xóa trong cùng giao dịch. Test `tests/project-access.mjs` (`npm run test:project-access`) qua P1 đến P11; toàn bộ 78 test qua. Quy tắc đã chọn: xóa dự án cần là chủ (hoặc chủ dự án cha, admin); đổi thứ tự cần quyền sửa các dự án bị dời (dãy anh em ổn định dài nhất giữ nguyên); trường `owner`, `ownerId`, `members` trong dự án mới hoặc đã đổi bị từ chối 400. **Đổi hành vi có chủ đích**: người được mời sửa workspace cá nhân không còn sửa dự án của chủ nếu chưa được cấp (`tests/integration.mjs` đã cập nhật). Chưa có: đường tải tệp (P6 phần tệp), biểu đồ, cấp quyền qua API (bước 4).
3. Lưu gộp (P21, P29 đến P34). **Đã code 2026-11-29**: `server/project-merge.ts` (`mergeWorkspace`, `workspaceHashes`), mã băm gồm cả `parentId` (`projectHash`), `PUT` nhận `baseHashes` và trả `{revision, hashes, stale}`, xung đột trả 409 kèm `conflicts`; client `src/workspace.ts` gửi mã băm gốc. Test: `tests/project-merge.mjs`.
4. Cấp quyền, xin quyền (P12, P13, P15, P24, P25). **Đã code 2026-11-29**: `server/routes/project-access.ts` (7 endpoint, gồm `GET /api/project-access-requests` và `GET /api/project-follows`), `server/repositories/project-access.ts`, `server/repositories/project-release.ts` (chuyển quyền chủ khi người rời đi, nối vào 3 đường xóa thành viên). Giới hạn: 10 yêu cầu/giờ, 20 đang chờ, 60 thay đổi/phút mỗi người. Test: `tests/project-grants.mjs`. Chưa làm: chủ xóa tài khoản (cascade xóa dòng quyền).
5. Thông báo gộp (P16, P17, P28). **Đã code 2026-11-29**: `server/project-changes.ts` (`recordChanges`, `closeBatches`, ngưỡng `IDLE_MS` 15 phút, `MAX_MS` 2 giờ), `PUT /api/workspace` ghi dòng thay đổi sau khi lưu thành công (lỗi ghi chỉ log, không hoàn tác bản lưu), đóng đợt trong một giao dịch `FOR UPDATE SKIP LOCKED` nên đúng một lần và sống qua khởi động lại; đóng đợt khi đăng xuất, khi `pagehide` (`POST /api/project-changes/close`, client `src/app.ts`) và theo vòng `runJobsOnce`. Endpoint `GET /api/notifications`, `POST /api/notifications/read`. Người theo dõi không nhận thông báo (P20). Test: `tests/project-batches.mjs`; toàn bộ 81 test qua. Chưa làm: hiển thị chuông và danh sách (bước 6).
6. Giao diện: mục Workspace, Theo dõi, hộp thoại (P18 đến P20, P22, P23). Đã viết 2026-11-30: src/project-access-pure.ts, src/project-access-ui.ts, tests/project-access-ui.mjs. Còn kiểm tay và đo P22.

Tách bước 2 khỏi bước 3 để khi gộp hỏng vẫn có thể phát hành quyền theo dự án với 409 như cũ.

## Rollback

Mã cũ không đọc các bảng mới và blob không đổi, nên quay về bản cũ là đủ. Gỡ bảng mới chỉ khi cần dọn. Bảng nào cũng có `IF NOT EXISTS`, chạy lại an toàn. Cần backup mới và khôi phục đã chứng minh trước khi áp schema lên DB thật (D4).

## Câu hỏi mở

Đã chốt 2026-11-29: (1) biểu đồ là tài nguyên chung, mọi người có quyền ghi workspace (không phải viewer) sửa được, xung đột theo từng biểu đồ; (2) chỉ chủ và người có quyền ghi của dự án cha mới tạo được dự án con, người tạo là chủ dự án con và chủ dự án cha cũng sửa được nhờ kế thừa; (3) lịch sử mẫu và tệp đính kèm dùng cơ chế cũ; (4) băm như mục trên.

Còn lại: ngưỡng 15 phút và 2 giờ của thông báo gộp, và việc gửi email thông báo, do chủ sản phẩm chỉnh sau.
