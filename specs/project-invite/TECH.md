# Kế hoạch kỹ thuật: mời người vào từng dự án

Trạng thái: duyệt 2027-01-02. Đợt 1, 2 và 3 đã viết ở nhánh `feature/project-invite` (chưa lưu vào lịch sử mã, chưa chạy trên dữ liệu thật); đợt 4–5 chưa làm. Khác bản thiết kế ở một điểm: thêm cột `project_members.invited`, chỉ dòng có `invited` mới mở được chỗ của người khác (dòng quyền cũ còn sót không mở được gì). Đợt 3 đã đặt cột này; đợt 5 cũng phải đặt. Đợt 3 thêm hai bảng `project_invitations`, `project_share_links` (chỉ thêm); chúng không nối khóa tới bảng dự án, lần lưu xóa dự án sẽ thu hồi chúng. Theo [PRODUCT.md](PRODUCT.md), [ACCEPTANCE.md](ACCEPTANCE.md), D-95. Rủi ro R1.

## Ý chính

Người được mời không nhận tài liệu đầy đủ. Máy chủ cắt ra một **bản theo phạm vi** khi tải, và **ghép ngược** vào bản đầy đủ khi lưu. Sau khi ghép, đường lưu hiện có (gộp thay đổi, kiểm quyền, kiểm người phụ trách) chạy như cũ.

```mermaid
flowchart LR
  F[Bản đầy đủ] -->|cắt| S[Bản theo phạm vi]
  S -->|tải| G[Người được mời]
  G -->|lưu| M[Gộp thay đổi trên bản theo phạm vi]
  M -->|ghép ngược| F2[Bản đầy đủ mới]
  F2 --> C[Kiểm quyền hiện có, rồi ghi]
```

## Quyết định thiết kế

1. **Mặc định từ chối.** `accessFor` và `forRequest` giữ nguyên, vẫn trả "không" cho người được mời. Thêm một hàm riêng `scopeFor`; chỉ đường dẫn nào gọi nó mới phục vụ người được mời. Đường dẫn quên sửa thì vẫn kín.
2. **Một mô-đun thuần** `server/project-scope.ts`: `scope(bản đầy đủ, dự án được mời)` và `graft(bản đầy đủ, bản theo phạm vi)`. Dự án được mời giữ nguyên cha và vị trí trong bản đầy đủ. Dự án gốc mới từ người được mời bị từ chối.
3. **Phần dùng chung** (nhật ký, máy tính, trạng thái mở) không gửi cho người được mời, và không nhận lại. Thùng rác nằm trong từng dự án nên đi theo dự án.
4. **Quyền:** `project_members.role` thêm `viewer`. Hàm đọc quyền sửa chỉ trả `owner`, `editor`; quyền xem đọc riêng. Quyền hiệu lực là mức cao nhất trên dự án và các dự án cha.
5. **Không đặt việc chuyển đổi trong `schema.sql`** (tệp này chạy vào dữ liệu thật mỗi lần mở ứng dụng). `schema.sql` chỉ thêm; chuyển đổi là một lệnh chạy tay.

## Hai lỗ hổng phải chặn

| Lỗ hổng | Vì sao | Cách chặn |
|---|---|---|
| Người được mời ghi mã tệp hoặc mã mẫu của dự án khác vào dự án mình, rồi đọc | tệp và lịch sử mẫu không gắn với dự án | lần lưu của họ chỉ được thêm mã tệp đã có trong phạm vi hoặc do chính họ tải lên (thêm cột `attachments.uploaded_by`); mã mẫu mới không được trùng mẫu ngoài phạm vi, kể cả mẫu đã xóa còn lịch sử |
| Người được mời tạo mẫu trùng mã với dự án họ không thấy | mã mẫu là duy nhất trong cả tài liệu | máy chủ kiểm trên bản đầy đủ, báo "mã đã dùng" |

Tải tệp: chỉ khi mã tệp có trong dữ liệu thuộc phạm vi. Xóa tệp: thêm điều kiện không nơi nào ngoài phạm vi dùng nó. Báo "mã đã dùng" cho biết có một mẫu mang mã đó ở nơi khác; chấp nhận, không lộ gì thêm.

## Thay đổi theo tệp

| Tệp | Việc |
|---|---|
| `server/project-scope.ts` (mới) | cắt, ghép, danh sách mã tệp và mã mẫu trong phạm vi |
| `server/access.ts` | `scopeFor` |
| `server/routes/workspace.ts` | tải, lưu, danh sách người, lịch sử mẫu theo phạm vi |
| `server/routes/files.ts`, `repositories/attachments.ts` | kiểm phạm vi, ghi người tải lên |
| `server/routes/project-access.ts` | người được mời: xem quyền, theo dõi trong phạm vi; không cấp quyền, không xin quyền |
| `server/repositories/project-access.ts` | `viewer`; người được mời là người nhận quyền hợp lệ trong dự án của họ |
| `server/routes/project-invites.ts` (mới) | mời, gửi lại, thu hồi, link, nhận, từ chối, gỡ, tự rời |
| `server/schema.sql` | thêm `project_invitations`, `project_share_links`, cột mới, mở ràng buộc vai trò |
| `src/lib/workspace.ts`, `src/workspace/` | vai trò xem, ẩn thứ người được mời không có |
| `src/ui/` (khung mời dùng chung), `src/pages/business.ts` | tách khung mời của phòng lab rồi dùng lại |
| `src/shell/` | nhóm `Được chia sẻ với tôi`, bỏ mục `Thành viên` |
| `server/convert-members.ts` (mới) | chuyển quyền, chạy thử, đảo lại |

## Các đợt

Mỗi đợt xong phải đạt ca của nó và các bộ kiểm cũ mới sang đợt sau.

| Đợt | Nội dung | Ca |
|---|---|---|
| 1 | mô-đun cắt, ghép, kiểm đơn vị; chưa đổi hành vi | nền cho S1 đến S3 |
| 2 | máy chủ tải, lưu, tệp, lịch sử theo phạm vi | A1 đến A7, S1 đến S10 |
| 3 | lời mời, link, gỡ, tự rời | M1 đến M9 |
| 4 | giao diện và chữ | M10, U1 đến U4 |
| 5 | lệnh chuyển quyền; diễn tập trên bản sao; hỏi lại trước khi chạy thật | C1 đến C9 |
| sau | đổi tên `workspace` trong mã và cơ sở dữ liệu | tài liệu riêng |

## Chuyển quyền và quay lại

Lệnh chạy trong một giao dịch: với mỗi người cũ và mỗi dự án gốc, chưa có quyền thì thêm `viewer`; ghi lại mọi dòng thêm và dòng bỏ vào bảng lưu; bỏ dòng `workspace_members`; thu hồi lời mời cả không gian. Bước đảo lại đọc bảng lưu đó. Bản mã cũ vẫn chạy được trên cơ sở dữ liệu mới vì mọi thay đổi chỉ thêm.

## Điều kiện trước khi code

Thư mục `app` đang có nhiều thay đổi chưa lưu của việc khác. Code nên làm ở một nhánh và thư mục làm việc riêng.
