# TECH: thùng rác

Trạng thái: bản nháp, chờ duyệt cùng `PRODUCT.md`. Chưa có code. Số trong ngoặc trỏ tới mục của `PRODUCT.md`; mã T trỏ tới `ACCEPTANCE.md`.

## Hiện trạng đã đọc trong code (2026-12-07)

- Cả workspace là một tài liệu JSON lưu bằng `PUT /workspace` kèm `revision` và `baseHashes` (`src/workspace.ts`). Dự án lồng nhau qua `children`; mỗi dự án có `samples[]`, `processes[]`, `flows[]`.
- Mọi nơi đọc dữ liệu (tìm kiếm `topbar.ts`, xuất `report.ts` và `output.ts`, tác vụ `task-status.ts`, đếm `tree.ts`, lịch sử `server/sample-history.ts`) duyệt thẳng các mảng trên. Vì vậy mục bị xóa phải **rời khỏi** các mảng đó, không chỉ gắn cờ.
- Các điểm xóa hiện có, đều chỉ `splice` rồi `pushUndo`: `delSample` (`actions/sample.ts`), `procDel` và `flowDel` (`actions/process.ts`), `pstepDelOk` (`actions/process.ts`, xóa bước kéo theo xóa bước trong từng mẫu). Hoàn tác là ngăn xếp trong bộ nhớ, tối đa 20 mục, mất khi tải lại (`feedback.ts`).
- `server/project-merge.ts` băm từng dự án theo mọi trường của dự án trừ `children` (`project-tree.ts`), rồi gộp ba chiều.
- `validateWorkspace` duyệt chung mọi khóa, giới hạn 400 000 nút JSON, sâu 24, và kiểm sơ đồ bằng `flowProblems` trên `projects[].flows` và quy trình.
- `archive-guard.ts` chặn các action sửa khi dự án nằm trong Lưu trữ, theo danh sách `EDIT_ACTS`.
- `delSample` hiện không xóa tệp đính kèm, nên tệp mồ côi đã tồn tại từ trước. Dọn vĩnh viễn sẽ dọn luôn chúng cho các mục mới.

## Thiết kế

### Dữ liệu (mục 1, 2, 4)

Thêm trường tùy chọn vào dự án, không đổi schema SQL, không thêm bảng:

```
project.trash = [{
  id,                  // token [A-Za-z0-9_-]{1,64}
  kind: 'sample' | 'procedure' | 'flow' | 'pstep',
  label,               // mã mẫu hoặc tên, để hiện danh sách
  deletedAt,           // mili giây
  deletedBy: { id, name },
  at: { index, procId? },   // vị trí cũ
  item,                // bản sao đầy đủ của mẫu, quy trình (kèm flow) hoặc sơ đồ
  steps?               // chỉ 'pstep': { def, perSample: [{ sampleId, step }] }
}]
```

- Mục rời khỏi mảng gốc và vào `trash` trong cùng một lần lưu. Khôi phục làm ngược lại. Không có thời điểm nào mục nằm ở cả hai nơi.
- Trường nằm trong dự án nên đi qua băm, gộp và kiểm quyền theo dự án sẵn có (mục 22). Không cần đường API mới.
- Dữ liệu cũ không có `trash`: coi là mảng rỗng. Bản build cũ giữ nguyên trường lạ (`normalizeProject`), nên đường lui là triển khai lại bản cũ.

### Module thuần `src/workspace/trash.ts` (không I/O, có test)

- `moveToTrash(project, kind, id, actor, now)`, `restoreFromTrash(project, entryId, ctx)` trả `{ ok } | { blocked: reason }`.
- `daysLeft(entry, serverNow)`, `expired(entry, serverNow)`, `purge(project, ids)` trả danh sách tệp cần xóa.
- `restoreFromTrash` kiểm các điều kiện của mục 13, 14, 15 và là hàm duy nhất được gọi từ cả nút Khôi phục lẫn `pushUndo` (mục 17).

### Nối vào các action xóa (mục 1, 3)

`delSample`, `procDel`, `flowDel`, `pstepDelOk` gọi `moveToTrash` thay cho `splice` trực tiếp. `pushUndo` giữ nguyên nhãn, hàm hoàn tác gọi `restoreFromTrash`. Với `pstepDelOk`, lưu thêm `perSample` để khôi phục đúng số liệu từng mẫu.

### Giao diện (mục 6 đến 10, 18, 19)

- Trang mới `vTrash` đặt theo `vArchive` (`src/workspace/menu.ts`), mục menu cạnh Lưu trữ. Thẻ dùng lại `.arc`; nút dùng `btn sm`, `pri`, `dg` đã có trong `app.html`, không tạo class riêng. Màu loại mục theo màu bước đã dùng, đường kẻ xám, một họ icon.
- Bộ lọc: một `select` dự án và một nhóm chip loại. Trạng thái: trống, đang tải, lỗi, mục bị chặn khôi phục (nút tắt kèm lý do).
- Hộp xác nhận xóa vĩnh viễn và dọn sạch dùng `dialogs.ts` hiện có.
- Chuỗi mới thêm vào `src/language-map.json` và theo [[Memory English Glossary]].
- Thêm `trashRestore`, `trashPurge`, `trashEmpty` vào `EDIT_ACTS` của `archive-guard.ts` (mục 13).

### Dọn tự động (mục 20, 21)

- Khi tải workspace, client lọc mục `deletedAt + 30 ngày <= serverNow` và gọi `purge`. `serverNow` lấy từ header `Date` của `GET /workspace`, **không** dùng `Date.now()` của máy.
- Mỗi lần mở chỉ dọn tối đa 50 mục, để một lỗi không xóa hàng loạt.
- Tệp đính kèm của mục bị dọn xóa bằng `STORE.remove` **sau khi** lần lưu thành công, theo cách `commitFileRemove` đang làm.

### Kiểm tra phía máy chủ (mục 5, F-security)

Thêm `validateTrash` vào `server/workspace-validate.ts`: tối đa 200 mục mỗi dự án; `kind` ngoài bốn giá trị thì từ chối; `deletedAt` phải là số hữu hạn; `item` của loại `procedure` và `flow` đi qua `flowProblems` như sơ đồ thường. Khóa kết thúc bằng `Id` đã được kiểm token sẵn.

### Ảnh hưởng đã xác định

| Nơi | Ảnh hưởng | Việc làm |
|---|---|---|
| Tìm kiếm, xuất, tác vụ, đếm | Không đổi | Test chứng minh mục trong thùng rác không xuất hiện (T2) |
| Lịch sử mẫu | Xóa vẫn ghi `deleted`; khôi phục ghi `created` | Chấp nhận ở giai đoạn 1; loại `restored` cần đổi `CHECK` trong schema, để sau (T13) |
| `project-changes.ts` | Trường `trash` có thể bị tính là "details" | Loại `trash` khỏi so sánh "details" để không báo nhầm; kiểm khi code (T14) |
| `project-merge.ts` | `trash` nằm trong băm dự án | Test hai người xóa và sửa cùng lúc (T11) |
| Kích thước workspace | 400 000 nút JSON tính cả `trash` | Giới hạn 200 mục và dọn 30 ngày (T15) |
| Phân quyền, `strip-assignee` | Người phụ trách cũ có thể mất quyền | Gỡ khi khôi phục (mục 16, T10) |
| Sao lưu | Bản sao lưu chứa cả mục đã xóa | Ghi vào [[Memory Release And Recovery]] |
| Danh mục hóa chất | Không đổi | Test: xóa mẫu rồi dọn vĩnh viễn, `chemicals` giữ nguyên số dòng (T16) |

## Rủi ro

- Vùng R1 (lưu workspace, xung đột phiên bản, xóa vĩnh viễn). Cần duyệt trước khi sửa, và sao lưu `memory` trước khi phát hành theo [[Memory Release And Recovery]].
- Sai ở `restoreFromTrash` có thể nhân đôi mẫu hoặc ghi mất mẫu đang có. Vì vậy hàm thuần có test cho từng ca chặn.
- Dọn tự động theo giờ máy chủ: nếu header `Date` không có hoặc sai, **không dọn**.

## Làm theo thứ tự

1. Hàm thuần `trash.ts` và `tests/trash.mjs`.
2. `validateTrash` và ca trong `tests/integration.mjs`.
3. Nối `delSample`, rồi `procDel`, `flowDel`, `pstepDelOk`.
4. Trang Thùng rác.
5. Dọn tự động.
6. Kiểm tay desktop và điện thoại (860 px), kiểm bàn phím, đủ trạng thái.


## Kết quả code (2026-12-08)

- Module thuần: `src/trash.ts`; nối giao diện: `src/workspace/trash-ops.ts`, `trash-view.ts`, `actions/trash.ts`. Kiểm máy chủ: `trashProblem` trong `server/workspace-validate.ts`.
- Giờ máy chủ: `GET /api/workspace` trả thêm `serverNow`; client lưu độ lệch ở `STORE.serverOffset`. Không có giờ máy chủ thì không dọn.
- Dọn tự động chạy cuối `state.ts` khi tải workspace; tệp được xóa sau khi lưu thành công.
- Giới hạn đã biết: khôi phục mẫu bị chặn khi mẫu có nhiều bước hơn quy trình hiện tại (ít hơn thì thêm bước trống); bước đổi thứ tự sau khi xóa có thể lệch vị trí. Trùng mã mẫu: hộp "Mã mẫu mới". Các tiêu chí T2, T10, T11, T14, T16, T19 chưa kiểm riêng; các bộ test cũ (integration, merge, access, grants, owners, sample-history) vẫn đạt.
