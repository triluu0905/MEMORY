# Kế hoạch kỹ thuật: mỗi dự án một dòng

Trạng thái: cấu trúc đã được chủ sản phẩm duyệt 2026-12-24 (D-70). Bước 1 đến 3 xong 2026-12-24. Bước 4 và 5 xong 2026-12-25: dữ liệu thật đã tách, máy chủ đang chạy bản mới. Mã đã ghép và commit trong thư mục này ngày 2026-12-26. Bước 6 và 7 chưa làm. Mức R1. Bảng kiểm thử: `ACCEPTANCE.md`, mã K trỏ tới đó.

## Mục tiêu và giới hạn

- Hai người sửa hai dự án khác nhau thì ghi vào hai dòng khác nhau, không ai chép đè cả tài liệu.
- Quyền, người theo dõi và yêu cầu xin quyền không thể trỏ tới một dự án không tồn tại.
- Giao diện không đổi. Địa chỉ và dạng trả lời của `GET` và `PUT /api/workspace` giữ nguyên tới hết bước 6.

Không làm trong đợt này: tách mẫu, quy trình, bước ra bảng riêng; đổi cách mẫu khớp với bước theo vị trí; dời thiết lập cá nhân khỏi tài liệu chung.

## Hiện trạng đã đọc trong mã (2026-12-24)

- `server/repositories/workspaces.ts`: `load` đọc `data`, `save` khóa dòng `workspaces`, so `revision`, ghi lại cả tài liệu, rồi ghi `sample_history`, `project_state`, `project_members`.
- Ba nơi khác đọc thẳng `workspaces.data`: `server/project-changes.ts` (`closeOne`), `server/chemical-unit-stats.ts`, `server/backfill-projects.ts`.
- Máy chủ chạy `server/schema.sql` **mỗi lần khởi động** (`server/server.ts`, `prepareDatabase`). Thứ gì thêm vào tệp này sẽ vào cơ sở dữ liệu thật ngay lần khởi động sau.
- Cột `workspaces.schema_version` đã có, mặc định 1, chưa mã nào dùng.
- `flattenProjects` lặng lẽ bỏ qua dự án không có `id`. `validateWorkspace` không bắt buộc dự án phải có `id`.
- Dữ liệu thật (Homebrew PostgreSQL 14, chỉ đọc): 6 tài liệu, 7 không gian làm việc, 18 dự án có `id` riêng và đều ở cấp gốc, 2 biểu đồ có `id`. Có 17 dòng `project_state` cho 18 dự án, nên một dự án thiếu dòng; chưa rõ lý do. Không có quyền nào trỏ tới dự án đã mất.

## Cấu trúc mới

| Bảng | Cột | Ghi chú |
|---|---|---|
| `projects` | `workspace_id`, `id`, `parent_id`, `position`, `data`, `hash`, `rev`, `updated_at` | Khóa chính `(workspace_id, id)`. `workspace_id` trỏ tới `workspace_registry`, xóa theo. `(workspace_id, parent_id)` trỏ lại `projects`, chỉ kiểm lúc kết thúc giao dịch vì một lần lưu có thể tạo, dời và xóa nhiều dự án |
| `charts` | `workspace_id`, `id`, `project_id`, `position`, `data`, `hash`, `rev`, `updated_at` | Khóa chính `(workspace_id, id)`. `project_id` được để trống |
| `workspaces` | giữ nguyên cột | `data` chỉ còn phần chung (`user`, `open`, `log`, `weekly`, `calc`, `lastP`). `revision` vẫn tăng mỗi lần lưu |
| `project_members`, `project_follows`, `project_access_requests` | thêm khóa ngoại `(workspace_id, project_id)` tới `projects` | Xóa dự án thì xóa theo |
| `project_changes`, `sample_history` | không đổi | Không có khóa ngoại tới `projects`, để lịch sử còn lại sau khi xóa |
| `project_state` | bỏ ở bước 6 | `hash`, `rev`, `parent_id` đã nằm trong `projects` |

`projects.data` là phần riêng của dự án, bỏ `children`. Quy trình, mẫu, kết quả, thùng rác, sơ đồ vẫn nằm trong đó. `hash` tính bằng `projectHash` và `canonicalHash` hiện có, nên mã băm trình duyệt đang giữ vẫn đúng.

`charts.project_id` lấy từ khóa `project` trong biểu đồ. Hiện nay xóa dự án thì biểu đồ của nó vẫn còn, giữ mã dự án cũ và hiện như biểu đồ chưa gắn; bấm Hoàn tác thì gắn lại được. Giữ nguyên hành vi này:

- `charts.data` vẫn giữ khóa `project` như trình duyệt gửi, nên mã băm không đổi và Hoàn tác vẫn đúng.
- `charts.project_id` để trống khi dự án đó không còn. Máy chủ tự đặt trong lúc lưu, và đặt lại khi dự án trở về. Không dùng quy tắc tự làm trống của khóa ngoại hai cột: trên PostgreSQL 14 nó làm trống cả `workspace_id`.

Hoàn tác việc xóa dự án sau khi đã lưu: dự án trở lại, người hoàn tác thành chủ, quyền đã cấp không trở lại. Quyền đã như vậy từ trước. Điểm mới là người theo dõi và yêu cầu xin quyền cũng mất theo.

## Ba chốt an toàn

1. **Đánh dấu cách lưu.** `schema_version = 1` là tài liệu cũ, `2` là đã tách. Bản máy chủ mới từ chối khởi động nếu còn dòng `1`, và nói lệnh cần chạy.
2. **Chặn bản máy chủ cũ.** Khi tách, `projects` và `charts` được gỡ khỏi `workspaces.data`, kèm ràng buộc: dòng `schema_version = 2` không được chứa hai khóa này. Nếu ai đó chạy nhầm bản cũ, lần lưu bị từ chối thay vì tạo ra hai bản dữ liệu.
3. **Có đường về không mất bản lưu mới.** Lệnh ghép ngược dựng lại tài liệu từ các dòng **hiện tại**, nên những gì lưu sau khi chuyển vẫn còn. Lệnh này phải viết và thử xong trước khi chạm dữ liệu thật.

Bản gốc của mỗi tài liệu được chép sang bảng `workspaces_before_split` để đối chiếu, giữ tới bước 6.

Bảng mới, khóa ngoại và ràng buộc nằm trong `server/project-rows/` (`tables.sql`, `constraints.sql`, và `undo.sql` để gỡ), **không** đặt trong `schema.sql`. Máy chủ chạy `schema.sql` mỗi lần khởi động, nên đặt ở đó thì bảng mới vào cơ sở dữ liệu thật trước khi được phép, và khóa vào bảng quyền lúc `projects` còn trống sẽ làm lỗi khởi động. Chỉ lệnh tách áp ba tệp này. Từ bước 3, máy chủ tự áp trên cơ sở dữ liệu mới tinh.

## Đọc và lưu sau khi tách

**Đọc:** lấy phần chung, dự án và biểu đồ trong cùng một câu lệnh. Đọc ba câu rời có thể gặp một lần lưu chen giữa và trả về bản nửa cũ nửa mới. Sau đó ghép thành tài liệu dạng cũ.

**Lưu,** trong một giao dịch:

1. Khóa dòng `workspaces` như hiện nay và so `revision`. Khóa này cũng chặn hai lần dời cùng lúc tạo ra vòng lặp cha con.
2. So từng dự án và biểu đồ với dòng đang lưu theo `hash` và `position`. Chỉ ghi dòng khác. Không dựa vào `sync.upsert`, vì danh sách đó không gồm dự án chỉ đổi thứ tự.
3. Thêm dự án mới trước, rồi mới thêm dòng chủ dự án. Xóa sau cùng.
4. Ghi phần chung, tăng `revision`, ghi `sample_history`.

Gộp thay đổi, kiểm quyền và kiểm người được giao việc vẫn dùng mã hiện có trên tài liệu đã ghép. D-69 giữ nguyên.

Máy chủ từ chối dự án thiếu `id`, dự án trùng `id` và biểu đồ trùng hoặc thiếu `id` (400), thay vì bỏ qua. Trao quyền hay theo dõi đúng lúc dự án bị xóa sẽ vấp khóa ngoại; trả về như dự án không tồn tại, không phải lỗi 500.

## Các bước

Mỗi bước chỉ bắt đầu khi bước trước đạt mọi tiêu chí. Bước 1 đến 4 không chạm dữ liệu thật.

### Bước 1. Chuẩn bị

- Bộ kiểm thử từ chối chạy nếu tên cơ sở dữ liệu không mang dấu hiệu thử nghiệm. Hiện chỉ so địa chỉ có trùng hay không.
- Thêm một cơ sở dữ liệu thử PostgreSQL 14, vì ứng dụng chạy bản 14 còn bộ thử chạy bản 16.
- Ghi lại kết quả `npm run check` và `npm run test:db` trước khi sửa. Hiện `check` lỗi ở `src/flowchart/` do phần việc khác chưa xong.

Dừng nếu: `test:db` không đạt đủ. Quay lại: bỏ thay đổi trong mã.

Kết quả gốc, đo 2026-12-24 trên mã `f32120d` cộng các sửa đổi chưa lưu vào git:

| Phép kiểm | Trước khi thêm chốt chặn | Sau khi thêm |
|---|---|---|
| `test:db`, PostgreSQL 16 | 15 trên 15 đạt | 15 trên 15 đạt |
| `test:db`, PostgreSQL 14.25 | chưa có bản thử | 15 trên 15 đạt |
| `business-flow` và `share-link`, cả hai bản (nằm ngoài `test:db`) | không chạy | 2 trên 2 đạt |
| `npm run check` | Lỗi định dạng ở 4 tệp `src/flowchart/`; 1 kiểm thử lỗi vì `src/flowchart/view.ts` dài hơn 950 dòng | Đúng hai lỗi đó, không có lỗi mới |

Tốc độ với 300 dự án giả (2,7 MB), trung vị 20 lượt, `node scripts/measure-save.mjs`:

| Bản | Tải | Lưu một dự án |
|---|---|---|
| PostgreSQL 14.25 | 48 ms | 158 ms |
| PostgreSQL 16.16 | 66 ms | 209 ms |

Bản thử PostgreSQL 14: `scripts/test-pg14.sh start` (cổng 55433, dữ liệu ở `~/.local/share/memory-test-pg14`), dừng bằng `stop`. Chốt chặn: `tests/helpers/test-database.mjs`; mọi bộ kiểm thử dùng `TEST_DATABASE_URL` đều đi qua đó.

Ngoài chốt chặn: `tests/ui-density.mjs` và `tests/ui-clipped.mjs` kiểm giao diện trên ứng dụng đang chạy, nên vẫn tạo rồi xóa một tài khoản thử trong cơ sở dữ liệu của ứng dụng.

### Bước 2. Tách và ghép, chưa đổi máy chủ

- Hai hàm thuần trong `server/project-rows.ts`: tách tài liệu thành dòng, ghép dòng thành tài liệu.
- Bảng, khóa và ràng buộc trong `server/project-rows/*.sql` (lý do ở mục Ba chốt an toàn).
- Lệnh `split:projects` có ba chế độ: xem trước (mặc định, không ghi), chạy, ghép ngược.
- Lệnh chạy trong **một giao dịch cho tất cả** không gian làm việc: khóa, chép bản gốc, tách, ghép lại, so với bản gốc ngay trong PostgreSQL, rồi mới gỡ khóa cũ. Lệch một chỗ thì hủy toàn bộ. Khác biệt duy nhất được chấp nhận: danh sách `children`, `projects` hoặc `charts` vắng mặt thì ghép lại thành danh sách rỗng.
- Lệnh dừng và liệt kê khi gặp: dự án thiếu hoặc trùng `id`, biểu đồ thiếu hoặc trùng `id`, quyền trỏ tới dự án không có. Không tự sửa, không tự xóa. Biểu đồ trỏ tới dự án đã xóa là bình thường: để trống `project_id` và nêu trong báo cáo.

Tiêu chí: K1 đến K12. Quay lại: bỏ cơ sở dữ liệu thử.

Kết quả 2026-12-24: K1 đến K12 đạt trên PostgreSQL 14.25 và 16.16. Mã ở `server/project-rows.ts` và `server/split-projects.ts`. Mỗi ca kiểm thử tạo rồi xóa một cơ sở dữ liệu riêng tên `memory_test_split_*`.

- Cách gọi: `npm run split:projects` để xem trước, thêm `-- --run` để tách, `-- --reverse` để ghép ngược. Lệnh chỉ đọc `DATABASE_URL` từ môi trường, không tự mở `.env`.
- Trước khi ghi, lệnh đòi gõ tên cơ sở dữ liệu **và số dự án**, ví dụ `memory 18`. Hai máy chủ trên máy này đều có cơ sở dữ liệu tên `memory`, nên chỉ gõ tên thì chưa chắc đúng chỗ.
- `rev` của dự án lấy từ `project_state`, thiếu thì là 1. Tách lại sau khi ghép ngược thì `workspaces_before_split` được thay bằng bản mới, và báo cáo nêu điều đó.
- Các phép đối chiếu đã được thử cho thất bại: sửa lén phần chung, một dự án và một biểu đồ giữa chừng thì lệnh dừng và mọi thứ trở về như cũ.

### Bước 3. Máy chủ đọc và lưu theo dòng

- Đổi `load`, `save`, `syncProjects` trong `repositories/workspaces.ts` và ba nơi đọc thẳng ở trên. `backfill-projects.ts` thôi ghi `project_state`.
- Sửa các bộ kiểm thử đang chèn hoặc đọc thẳng `workspaces.data`: `project-backfill`, `project-merge`, `project-batches`, `project-access`, `project-owners`, `project-grants`.
- Lưu ý: `project-access.mjs` chứng minh "không lưu gì" bằng cách băm `workspaces.data`. Sau khi tách, phép đó luôn đạt dù dự án đã bị sửa. Phải băm cả `projects` và `charts`, và thử cho nó thất bại một lần.

Tiêu chí: K13 đến K27. Quay lại: dùng bản máy chủ cũ trên cơ sở dữ liệu thử cũ.

Kết quả 2026-12-24: K13 đến K27 đạt ở lớp L1 và L2 trên PostgreSQL 14.25 và 16.16. `test:db` cùng `business-flow` và `share-link` đạt 43 trên 43 ở cả hai bản. `npm run check` có đúng các lỗi của bản gốc, không có lỗi mới.

Tốc độ, đo cùng lúc trên cùng máy, trung vị 20 lượt:

| Bản | Tải, cũ | Tải, mới | Lưu một dự án, cũ | Lưu một dự án, mới |
|---|---|---|---|---|
| PostgreSQL 14.25 | 42 ms | 37 ms | 138 ms | 115 ms |
| PostgreSQL 16.16 | 59 ms | 45 ms | 190 ms | 129 ms |

- (Trước bước 5) **Mã nằm ở bản chép riêng** `~/.local/share/memory-project-rows`, nhãn git `step3`. Thư mục này vẫn là máy chủ cũ, vì bản mới không khởi động trên dữ liệu chưa tách. Ghép vào ở bước 5, sau khi sao lưu và ngay trước khi chạy tách: `git -C ~/.local/share/memory-project-rows diff baseline step3 | git apply` tại `app/`, rồi `npm run build`. Thử ghép khô 2026-12-24: không vướng; phải thử lại trước khi ghép vì thư mục này còn đang được sửa.
- Bản máy chủ cũ để so sánh: `~/.local/share/memory-project-rows-old`. Bước 4 còn dùng (K30).
- `rev` của dự án chỉ tăng khi nội dung đổi, không tăng khi chỉ đổi thứ tự hoặc đổi cha.
- Một ca trong `project-owners.mjs` được sửa. Thu quyền cũng sửa nội dung dự án, nên nếu nó chen giữa lúc người khác tải và lưu cùng dự án đó thì người ấy nhận 409. Máy chủ cũ cũng vậy khi ép đúng thứ tự; ca cũ chỉ đạt nhờ thời điểm. Ca mới chấp nhận 409 và kiểm rằng lưu lại thì được, không mất gì.

### Bước 4. Diễn tập

- Khôi phục bản sao lưu dữ liệu thật vào một cơ sở dữ liệu riêng trên PostgreSQL 14, chạy tách, mở ứng dụng, lưu vài lần, ghép ngược, mở bằng bản cũ. Xóa bản sao khi xong.
- Chủ sản phẩm tự kiểm các mục ghi "tay" bằng hai trình duyệt.

Tiêu chí: K28 đến K31. Dừng nếu: có một mục R1 không đạt.

Kết quả 2026-12-25, phần máy kiểm: đạt đủ. Bản sao lưu: `~/memory-backups/memory-20261225-104314-step4.dump`, kèm `-uploads.tgz` và số dòng, mã băm từng bảng trong `.dump.tables.json`, chụp cùng thời điểm với bản sao lưu. Đây là bản để diễn tập; bước 5 phải sao lưu mới.

- So hai bản máy chủ trên cùng dữ liệu, mọi tài khoản: câu trả lời giống nhau. Chỉ khác giờ máy chủ và thứ tự khóa trong JSON.
- Trang mở từ trước khi tách lưu tiếp được sau khi tách (K26, bằng máy).
- Dữ liệu thật có một dự án không có chủ và không có dòng `project_state` (`zhceiqd`). Lệnh vẫn tách và nêu trong báo cáo.
- Chưa thử: gửi thư (bản sao cố ý không có cấu hình thư), nhiều người dùng thật cùng lúc.

Thử tay 2026-12-25: bảy mục L3 đạt, do Claude làm thay trong trình duyệt. Lỗi có sẵn ở cả bản cũ, không do tách: "Đổi tên" trong menu dự án và bấm đúp ở cây dự án không mở được ô sửa tên (`tree.ts` dòng 149, `sidebar.ts` dòng 93); ô tiêu đề trên trang dự án vẫn đổi được.

Dựng lại bản sao khi cần: `reset <dump> <uploads.tgz>` của `rehearsal/rehearsal.sh` trong bản chép `~/.local/share/memory-project-rows`, không nằm trong git. `start` mở bản cũ ở `http://old.localhost:3101`, bản mới ở `http://new.localhost:3102`; `back` ghép ngược bản sao rồi mở bằng máy chủ cũ (K30); `delete` xóa bản sao. Bản sao chứa dữ liệu thật và máy chủ thử không có mật khẩu, chỉ mở trong máy này, nên xóa ngay khi thử xong.

### Bước 5. Chuyển dữ liệu thật

Cần chủ sản phẩm đồng ý ngay trước khi chạy. Xin phép nêu rõ: cơ sở dữ liệu nào, đổi gì, cách quay lại.

1. Dừng máy chủ, báo mọi người đóng ứng dụng.
2. Sao lưu cơ sở dữ liệu và thư mục tệp. Khôi phục ra chỗ khác, so số dòng mọi bảng và mã băm tệp.
3. Chạy xem trước, đọc báo cáo.
4. Chạy tách. Lưu báo cáo đối chiếu.
5. Khởi động bản mới, mở từng không gian làm việc, sửa và lưu một dự án bằng tài khoản `zz-test-`, rồi xóa dữ liệu thử đó.

Dừng nếu: khôi phục không khớp, xem trước báo vấn đề, hoặc đối chiếu lệch.

Quay lại: dừng máy chủ, sao lưu trạng thái hiện tại, chạy ghép ngược, khởi động bản cũ. Bản lưu sau khi chuyển vẫn còn. Chỉ dùng bản sao lưu ở mục 2 khi ghép ngược lỗi; khi đó mất những gì lưu sau thời điểm sao lưu.

Tiêu chí: K32 đến K35.

Kết quả 2026-12-25: đạt đủ. Máy chủ dừng lúc 11:12:56, tách xong thì mở lại bằng bản mới.

- Bản sao lưu: `~/memory-backups/memory-20261225-111256-step5.dump`, kèm `-uploads.tgz`, `.dump.tables.json` và `-split-report.txt`.
- Máy chủ bản cũ để quay lại: `~/.local/share/memory-server-before-split` (commit 0206263, `dist-server` và `server`).
- Lệnh ghép ngược, chạy trong `app/` khi máy chủ đã dừng và đã sao lưu: `node --env-file=.env dist-server/server/split-projects.js --reverse`. Sau đó chép `dist-server` và `server` cũ về rồi mở máy chủ.
- 18 bộ kiểm thử cơ sở dữ liệu đạt trên PostgreSQL 14 với mã đã ghép. Chưa chạy lại trên PostgreSQL 16 với mã đã ghép.
- Dự án `zhceiqd` vẫn không có chủ.

### Bước 6. Theo dõi và dọn

Sau ít nhất 7 ngày dùng bình thường (sớm nhất 2027-01-01) và chủ sản phẩm đồng ý: xóa `project_state` và `workspaces_before_split`, gỡ phần tạo `project_state` khỏi `schema.sql`. Lệnh ghép ngược không cần hai bảng này. Bản cũ khởi động sẽ tự tạo lại `project_state` trống, và lần lưu đầu điền lại.

Tiêu chí: K36, K37.

### Bước 7. Trình duyệt chỉ gửi dự án đã đổi

Việc riêng, có duyệt riêng, làm sau khi bước 6 ổn định. Lúc này lượng gửi mới giảm. `PUT` nhận thêm dạng chỉ gồm dự án đổi, dự án xóa và mã băm gốc; dạng cũ vẫn nhận để thẻ đang mở không hỏng. Viết tiêu chí riêng trước khi viết mã.

## Rủi ro còn lại

| Rủi ro | Cách giữ |
|---|---|
| Có hai cơ sở dữ liệu trên máy. Bản trong Docker có 13 dự án mà bản đang dùng không có | Lệnh tách in máy chủ, cổng, tên cơ sở dữ liệu và số dự án, rồi đòi gõ lại tên và số dự án. Không xóa bản Docker |
| Đang có nhiều sửa đổi chưa lưu vào git, một phần cùng tệp với kế hoạch này | Tách chúng thành bản lưu riêng trước bước 2; hỏi chủ sản phẩm trước |
| Người dùng để thẻ mở trong lúc chuyển | `revision` và mã băm không đổi khi tách, nên thẻ cũ lưu tiếp được (K26) |
| Hai người cùng sửa một dự án | Vẫn báo xung đột như hiện nay. Kế hoạch này không đổi điều đó |

## Liên kết

[ACCEPTANCE.md](ACCEPTANCE.md), [quyền theo dự án](../project-permissions/TECH.md), D-27, D-69, D-70 trong Memory Decision Log.
