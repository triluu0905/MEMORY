# Task và mục đích dự án: kỹ thuật

Trạng thái: nháp 2026-12-06, viết từ [[Memory ERD]] và `PRODUCT.md` (đã duyệt). Chưa có code. Mã quy tắc R1 đến R12 lấy từ PRODUCT.md. Kiểm thử ở `ACCEPTANCE.md`.

## Hướng làm

Không thêm thực thể mới. Task là bước quy trình có thêm ba trường. Quyền "chỉ chủ dự án" là kiểm tra mới ở server, đặt cạnh `checkProjectWrite`. Trạng thái tính ở client từ dữ liệu có sẵn. Chỉ một thay đổi chạm bảng: cho nhiều dòng `owner`.

## Schema (R1, thêm vào, chạy lại được)

| Thay đổi | Cách |
|---|---|
| Bỏ chỉ mục một chủ | `DROP INDEX IF EXISTS project_members_one_owner_idx;` thêm vào `server/schema.sql`, chạy lại được |
| Không thêm cột, không thêm bảng | `purpose`, `assigneeIds`, `due`, `taskNote` nằm trong JSON |

Cấp R1 (đụng dữ liệu thật): trước khi chạy trên DB thật phải có bản sao lưu và chủ app duyệt. Chạy trước trên DB dùng một lần. Bỏ chỉ mục không mất dòng nào, nhưng mã cũ giả định một chủ (`ownersOf`, `setRole`) phải đổi cùng lúc, nếu không sẽ có chủ "ngẫu nhiên".

## Dữ liệu JSON

| Khóa | Kiểu | Ghi chú |
|---|---|---|
| `project.purpose` | chuỗi ≤ 2000 | thiếu = rỗng |
| `step.assigneeIds` | mảng id người, không trùng | thay `ownerId` |
| `step.due` | `YYYY-MM-DD` hoặc `null` | |
| `step.taskNote` | chuỗi ≤ 1000 | |

Chuyển dữ liệu cũ: `normalizeProject` (`src/workspace/state.ts`) đổi `ownerId` thành `assigneeIds:[ownerId]` rồi xóa `ownerId`. Server đọc cả hai dạng cho tới khi mọi workspace đã lưu lại một lần (`stepAssignees` chấp nhận `ownerId` cũ). Không chạy script ghi hàng loạt lên DB.

## API

Không thêm route mới cho task và mục đích: đi qua `PUT /api/workspace` như mọi chỉnh sửa JSON. Đổi các route sau.

| Route | Đổi |
|---|---|
| `GET /api/workspace-people` | giữ nguyên. Danh sách người nhận lọc ở client theo người sửa được dự án (R3), lấy từ dữ liệu quyền dự án sẵn có. `canAssign` chỉ còn nghĩa "chủ workspace hoặc admin", không quyết định ai giao được task |
| `PUT /api/workspace` | thêm kiểm tra `taskChangeProblem` (bên dưới), thay `ownerChangeProblem` |
| `POST /api/project-access/...` (cấp quyền) | cho nhiều chủ; thu quyền thì gỡ người đó khỏi task (R10) |

## Phần code

### Server

| Tệp | Việc |
|---|---|
| `server/schema.sql` | `DROP INDEX IF EXISTS project_members_one_owner_idx` |
| `server/workspace-validate.ts` | `assigneeIds` là mảng, mỗi phần tử qua regex token `^[A-Za-z0-9_-]{1,64}$`, không trùng; `due` đúng `YYYY-MM-DD` hoặc `null`; `taskNote` ≤ 1000; `purpose` ≤ 2000. Khóa `assigneeIds` không kết thúc bằng `Id` nên cần luật riêng |
| `server/step-owners.ts` | đổi thành `server/step-tasks.ts` (giữ tệp cũ re-export một vòng): `stepTasks()` trả `{assignees, due, taskNote}` theo id bước; `taskChangeProblem(before, after, mayManage)` |
| `server/project-access.ts` | `OWNER_FIELDS` giữ nguyên, `assigneeIds` không nằm trong đó. `checkProjectWrite` gọi thêm kiểm tra: dự án có `purpose` hoặc trường task đổi thì người ghi phải là chủ dự án (kể cả thừa từ dự án cha) hoặc admin |
| `server/repositories/project-access.ts` | `setRole`: bỏ việc hạ chủ cũ; `owner` thêm dòng; hạ hoặc gỡ chủ mà là chủ cuối thì trả `last_owner`. `ownersOf` trả `Map<project_id, string[]>`. `fallbackOwner` giữ cho dự án hết chủ |
| `server/routes/project-access.ts` | sau `setRole` thu quyền (`editor` về `none`, hoặc hạ chủ về người xem) gọi `stripAssignee(workspaceId, projectId, userId)` |
| `server/routes/workspace.ts` | thay `ownerChangeProblem` bằng `taskChangeProblem` với `mayManage` theo từng dự án |

`taskChangeProblem` so `before` và `after` theo id bước: bước có trong cả hai mà `assigneeIds`, `due` hoặc `taskNote` đổi thì dự án chứa bước phải thuộc tập dự án người ghi quản lý; bước mới chỉ được `assigneeIds` rỗng, `due` rỗng, `taskNote` rỗng trừ khi người ghi quản lý dự án đó. Bước bị xóa thì bỏ qua (R1). `purpose` đổi: cùng quy tắc với dự án chứa nó.

`stripAssignee` (R10): đọc workspace trong giao dịch có khóa `revision`, gỡ `userId` khỏi `assigneeIds` của mọi bước trong dự án đó, lưu qua đường `save` sẵn có kèm `recordChanges`, ghi Hoạt động. Thử lại tối đa 3 lần khi `conflict`, giống `put`. Dự án con: gỡ khi người đó không còn quyền sửa dự án con theo chuỗi thừa quyền.

### Client

| Tệp | Việc |
|---|---|
| `src/workspace/state.ts` | chuẩn hóa `purpose`, `assigneeIds`, `due`, `taskNote`; xóa `ownerId` |
| `src/workspace/task-status.ts` (mới, thuần, không DOM) | `taskStatus(process, samples, stepIndex, today)` trả `{x, y, state, overdue}`; dùng chung cho Quy trình, Tổng quan, Thí nghiệm |
| `src/workspace/process-view.ts` | cột "Người phụ trách" thành cột Task: tên (tối đa 3 rồi "+n"), hạn, trạng thái, `[Quá hạn]`, nút Sửa. Ô sửa: chọn nhiều người (chỉ người sửa được dự án, R3), ngày, ghi chú có bộ đếm; chỉ đọc khi không phải chủ |
| `src/workspace/events-input.ts`, `events-click.ts` | thay `data-powner` bằng sự kiện ô sửa task; `procClone` giữ `assigneeIds` và `taskNote`, đặt `due:null` (R11); `pstepAdd` tạo `assigneeIds:[]` |
| `src/workspace/project.ts` | tiêu đề nhóm bước ở tab Thí nghiệm thêm tên người nhận cạnh `gdone/…` (chip trạng thái đã bỏ) |
| `src/workspace/overview.ts` | thêm khối Mục đích, Chủ, Task vào `OVBLOCKS` và menu Tùy chỉnh (`memory.overview.hidden`); khối Task chỉ đếm dự án đang xem (R9); lọc "Của tôi" theo `PEOPLE.me` |
| `src/workspace/import-doc.ts` | tạo bước với `assigneeIds:[]` |
| `src/project-access-ui.ts`, `src/project-access-pure.ts` | danh sách chủ nhiều người, nút nâng hoặc hạ chủ, lý do khi từ chối chủ cuối; `ownersOf` trả mảng |

Mọi lớp CSS dùng lại từ `app.html` (`btn sm icon`, `sel`, màu bước). Không tạo tên lớp riêng cho beta. Tệp nào vượt 600 dòng thì tách theo `tests/style-fitness.mjs`.

### Trạng thái và quá hạn

```
x = số lần thử xong của bước (TRIAL_STEP.done có giá trị) trên mọi mẫu của quy trình
y = số mẫu của quy trình (mỗi mẫu một lần thử cho bước đó)
state = x == 0 ? 'chua' : (x == y && y >= 1 ? 'xong' : 'dang')
overdue = due != null && due < today(giờ máy người xem, theo ngày) && state != 'xong'
```

Không lưu `state`, không lưu `overdue` (R: trạng thái tính khi xem).

## Thứ tự và cấp

| Bước | Việc | Cấp |
|---|---|---|
| 1 | `task-status.ts` + test đơn vị; `validateWorkspace` luật mới + test | R2 |
| 2 | `step-tasks.ts`, `taskChangeProblem`, nối vào `put` + test tích hợp | R2 |
| 3 | `normalizeProject` chuyển `ownerId`; UI Quy trình, Thí nghiệm | R2 |
| 4 | Tổng quan: Mục đích, Chủ, Task; `purpose` chỉ chủ sửa | R2 |
| 5 | Nhiều chủ: `setRole`, `ownersOf`, UI chủ, `stripAssignee` | R1 |
| 6 | Bỏ chỉ mục một chủ trên DB dùng một lần rồi DB thật (cần sao lưu và duyệt) | R1 |

Bước 1 đến 4 không đụng bảng, làm trước. Bước 5 và 6 đi cùng nhau; trước bước 6, `setRole` phải chịu được cả chỉ mục cũ (một chủ) lẫn mới.

## Môi trường và kiểm thử

| Tầng | Chạy ở đâu | Tệp |
|---|---|---|
| Đơn vị (U) | máy dev, không DB | `tests/task-status.mjs`, `tests/step-tasks.mjs`, mở rộng `tests/workspace-validate.mjs` |
| Tích hợp (I) | PostgreSQL dùng một lần, không phải DB thật (cổng 5432 của Docker là DB thật, dùng cổng khác) | `tests/project-grants.mjs` (nhiều chủ, chủ cuối, thu quyền), `tests/project-access.mjs`, `tests/project-merge.mjs` (xung đột FR-PA-14) |
| Tay (H) | trình duyệt, 1280 px và 375 px, bàn phím | theo `ACCEPTANCE.md` |

Thêm script `test:tasks` vào `package.json` và vào chuỗi `test:unit`. Ảnh chụp màn hình bắt buộc cho mọi màn mới ở hai độ rộng.

## Rủi ro và cách giảm

| Rủi ro | Giảm |
|---|---|
| Hai chỗ tính trạng thái lệch nhau | một hàm `taskStatus`, ba nơi gọi, test bảng ca |
| Dữ liệu cũ còn `ownerId` | `normalizeProject` chuyển, server đọc cả hai dạng, test chuyển |
| Người sửa gửi `assigneeIds` bằng client tự viết | server kiểm `taskChangeProblem`, test từ chối với tài khoản người được cấp quyền sửa |
| Bỏ chỉ mục rồi mã cũ chạy | triển khai mã và schema cùng lượt, `setRole` chịu cả hai |
| `stripAssignee` tranh với người đang lưu | giao dịch và thử lại 3 lần, test hai người cùng lúc |
| Người nhận bị gỡ vì mất quyền ở dự án cha nhưng còn quyền ở dự án con | tính theo chuỗi thừa quyền, có test |
| Ngày quá hạn theo giờ máy người xem khác nhau giữa hai người | ghi rõ trong PRODUCT.md, chấp nhận |
| Mermaid trong ERD chưa render | xem lại trên GitHub hoặc Obsidian trước khi coi ERD là chuẩn |

## Links

Parent: [[MEMORY]]
Related: [[Memory ERD]], [[Memory Decision Log]], [[Memory Functional Requirements]], [[Memory Project Profile]]
