# Task và mục đích dự án

Trạng thái: đã duyệt 2026-12-06 (chủ dự án duyệt toàn bộ đề xuất Q1 đến Q6). Đã có TECH.md và ACCEPTANCE.md (nháp), chưa có code. Yêu cầu từ chủ dự án, brainstorm 2026-12-06. Mở rộng người phụ trách bước (D-21, FR-PA-13) và quyền theo dự án (FR-PA-01 đến 14). Mô hình dữ liệu chung: [[Memory ERD]].

## Cách gọi

Chủ dự án xác nhận 2026-12-06: "task" chỉ là cách gọi tắt của người phụ trách một bước (không, một hoặc nhiều người), không phải một thực thể mới. Giao diện không dùng chữ "task", mà dùng "Phụ trách" và "Phụ trách bước". Tài liệu này giữ chữ "task" làm tên kỹ thuật. Mô hình (nhiều người, hạn, ghi chú, trạng thái, khối ở Tổng quan, mục đích, nhiều chủ) được chủ dự án xác nhận giữ nguyên.

## Summary

Dự án ghi mục đích ở tab Tổng quan và có một hoặc nhiều chủ dự án. Mỗi bước của quy trình là một task: giao cho một hoặc nhiều người, có hạn chót và ghi chú. Trạng thái task tự tính từ các lần thử của bước, không có nút tick riêng.

## Câu hỏi mở

| # | Câu hỏi | Đề xuất | Chủ dự án chọn |
|---|---|---|---|
| Q1 | Admin business có hiện trong danh sách chủ dự án không? | Không hiện, chỉ có quyền ngầm |  Duyệt đề xuất |
| Q2 | "Lần thử xong" là nút hoàn thành hiện có (D-20), hay tự xong khi kết quả được điền? | Giữ nút hiện có |  Duyệt đề xuất |
| Q3 | Nhân bản quy trình giữ gì? | Giữ người nhận và ghi chú, xóa hạn chót |  Duyệt đề xuất |
| Q4 | Mục đích tối đa 2000 ký tự có đủ không? | Giữ 2000 |  Duyệt đề xuất |
| Q5 | Khối Task của dự án cha có cộng dồn dự án con không? (tôi tự thêm) | Không cộng dồn |  Duyệt đề xuất |
| Q6 | Người bị thu quyền sửa tự bị gỡ khỏi task. (tôi tự thêm) | Đồng ý |  Duyệt đề xuất |

## Phạm vi

Trong phạm vi: mục đích dự án, nhiều chủ dự án, task = một bước được giao, hạn chót, ghi chú, trạng thái tự tính, khối Task ở Tổng quan.

Ngoài phạm vi: task gom nhiều bước (giao cả quy trình từ D-94 chỉ ghi cùng người nhận vào từng bước, không tạo task gom), nhắc việc và thông báo, trang "Việc của tôi" xuyên dự án, lịch sử sửa mục đích, task cấp thêm quyền.

## Thay đổi dữ liệu

Đối chiếu [[Memory ERD]], phần "Planned change".

| Thực thể | Thay đổi | Lớp |
|---|---|---|
| `PROJECT` | thêm `purpose` | JSON |
| `PROCESS_STEP` | `ownerId` (một người) thành `assigneeIds` (nhiều người) | JSON |
| `PROCESS_STEP` | thêm `due` (ngày) và `taskNote` | JSON |
| `PROCESS_STEP` | trạng thái task không lưu, tính từ `TRIAL_STEP.done` | không |
| `project_members` | cho phép nhiều dòng `owner` | bảng |

Dữ liệu cũ: người phụ trách bước hiện có thành người nhận duy nhất. Dự án cũ có một chủ như hiện nay. Mục đích để trống.

## Vai trò và quyền

| Hành động | Chủ dự án | Admin business | Người được cấp quyền sửa | Người xem |
|---|---|---|---|---|
| Xem mục đích, chủ, task | có | có | có | có |
| Sửa mục đích | có | có | không | không |
| Giao, đổi, gỡ người nhận, hạn chót, ghi chú | có | có | không | không |
| Nâng hoặc hạ chủ dự án | có | có | không | không |
| Cấp hoặc thu quyền sửa | có | có | không | không |
| Điền kết quả, đánh dấu lần thử xong | có | có | có | không |

Được giao task không cấp thêm quyền: người nhận chỉ làm trong quyền sẵn có. Người nhận phải thuộc cột "chủ", "admin" hoặc "được cấp quyền sửa". Dự án con thừa quyền chủ từ dự án cha. Dự án đã lưu trữ, workspace bị khóa ghi: ai cũng chỉ xem.

## Trạng thái task

Trạng thái được tính mỗi lần xem, không lưu. Lần thử xong là `TRIAL_STEP.done` có giá trị. Task có x lần thử xong trên y lần thử của bước, y đếm trên mọi mẫu của quy trình.

```mermaid
stateDiagram-v2
  [*] --> ChuaBatDau
  ChuaBatDau --> DangLam: có lần thử xong, chưa đủ
  DangLam --> HoanThanh: mọi lần thử xong, y ≥ 1
  HoanThanh --> DangLam: thêm mẫu hoặc lần thử chưa xong, hoặc bỏ đánh dấu một lần
  DangLam --> ChuaBatDau: bỏ đánh dấu hoặc xóa hết lần thử xong
  ChuaBatDau --> HoanThanh: mọi lần thử xong cùng lúc
```

| Trạng thái | Điều kiện |
|---|---|
| Chưa bắt đầu | x = 0, kể cả khi bước chưa có mẫu |
| Đang làm | 0 < x < y |
| Hoàn thành | x = y và y ≥ 1 |
| Cờ Quá hạn (riêng) | hạn chót đã qua (so theo ngày, giờ máy người xem) và chưa Hoàn thành |

## Màn hình

Tab Quy trình, mỗi dòng bước. Người không phải chủ dự án mở ô sửa thì chỉ đọc.

```
Đầy:   ▌2 Chỉnh pH     An, Bình   hạn 10/12   Đang làm 3/6  [Quá hạn]   [Sửa]
Trống: ▌3 Ly tâm       Chưa giao  Chưa có hạn Chưa bắt đầu 0/0          [Sửa]
Lỗi:   ô sửa, ghi chú 1001/1000 ký tự → không lưu, bộ đếm đỏ, giữ nguyên chữ
```

Từ D-94, chủ dự án chọn người ngay ở tab Quy trình; hạn và ghi chú sửa ở Tổng quan. Người khác chỉ đọc tên.

```
Quy trình A      Người phụ trách: [ Nhiều người ▾ ]
  1 Nghiền ướt   [ An ▾ ]
  2 Chỉnh pH     [ Bình ▾ ]
```

Tab Tổng quan, từ trên xuống: Mục đích, chủ dự án, khối Task, các khối cũ.

```
Mục đích   Tách oleosome từ hạt điều để so hiệu suất ba cách chỉnh pH.   [Sửa]  (chỉ chủ dự án thấy)
Chủ        Khoa, Lan
Task       Chưa bắt đầu 1 | Đang làm 1 | Hoàn thành 1 | Quá hạn 1       Lọc: [Tất cả ▾] [Của tôi]
           1 Nghiền ướt   An         Hoàn thành 6/6
           2 Chỉnh pH     An, Bình   Đang làm 3/6  Quá hạn
           3 Ly tâm       Chưa giao  Chưa bắt đầu 0/0
Trống:     Mục đích chưa ghi → câu "Chưa ghi mục đích" (và nút "Ghi mục đích" cho chủ dự án)
```

Dự án một người (D-55, chủ dự án duyệt 2026-12-07): khi dự án có dưới 2 người sửa được và chưa bước nào có người nhận, khối Task đổi tên "Hạn chót và tiến độ", bỏ bộ lọc "Của tôi" và cột tên, mỗi dòng chỉ hiện hạn hoặc "Chưa có hạn", và nút, hộp thoại dùng chữ "Hạn chót". Tab Quy trình theo cùng quy tắc: cột "Hạn chót" (nút "Đặt hạn" hoặc "Đổi hạn") khi dự án một người; cột "Phụ trách và hạn" khi nhiều người, dòng đầu là tên hoặc "Chưa giao" cùng nút "Giao việc", dòng sau là hạn và chip trạng thái. Dự án có từ 2 người sửa được, hoặc đã có bước được giao, giữ khối "Phụ trách bước" đầy đủ.

Nhấn một task mở bước đó ở tab Quy trình. Ở tab Thí nghiệm, tiêu đề nhóm bước hiện người nhận (không hiện chip trạng thái, vì đã có số lần thử xong; chủ dự án bỏ chip ngày 2026-12-06). Khối Mục đích và khối Task nằm trong menu "Tùy chỉnh" của Tổng quan (FR-PR-11).

## Ví dụ chạy suốt

Dự án "Tách oleosome từ hạt điều", quy trình có 3 bước: Nghiền ướt, Chỉnh pH, Ly tâm. Hai mẫu M1, M2, mỗi mẫu ba lần thử ở mỗi bước (y = 6).

1. Khoa tạo dự án, là chủ đầu tiên, ghi mục đích. Mọi task "Chưa giao", "Chưa bắt đầu 0/6".
2. Khoa nâng Lan lên chủ. Khoa cấp quyền sửa cho An và Bình rồi giao Nghiền ướt cho An, Chỉnh pH cho An và Bình, hạn Chỉnh pH là 10/12.
3. An đánh dấu 6 lần thử của Nghiền ướt xong. Task thành "Hoàn thành 6/6". Bình điền kết quả 3 lần thử Chỉnh pH và đánh dấu xong: "Đang làm 3/6".
4. Ngày 11/12 Chỉnh pH chưa xong, task hiện Quá hạn.
5. Lan thêm mẫu M3. Nghiền ướt từ Hoàn thành về "Đang làm 6/9" mà không ai thao tác.
6. Khoa thu quyền sửa của Bình. Bình tự bị gỡ khỏi Chỉnh pH, task còn An. Hoạt động ghi việc này.

## Phụ lục: quy tắc

| ID | Khi | Thì |
|---|---|---|
| R1 | Mỗi bước của quy trình | Có đúng một task. Tạo bước thì có task chưa giao, xóa bước thì xóa task, đổi tên hoặc thứ tự bước không đổi task |
| R2 | Task được giao | Người nhận gồm không hoặc nhiều người, không trùng nhau, mỗi người phải sửa được dự án |
| R3 | Chọn người nhận | Chỉ chọn được người sửa được dự án. Người khác trong lab vẫn hiện tên nhưng không chọn được, kèm "cần cấp quyền sửa trước" (D-94) |
| R4 | Nâng một người đã sửa được dự án lên chủ | Chủ mới có quyền ngang chủ cũ |
| R5 | Hạ hoặc gỡ chủ cuối cùng | Từ chối, nêu lý do. Dự án luôn còn một chủ |
| R6 | Chủ rời workspace, còn chủ khác | Dự án giữ nguyên. Hết chủ thì admin business tiếp quản (FR-PA-07) |
| R7 | Sửa mục đích | Chỉ chủ và admin. Ghi vào Hoạt động, không giữ nội dung cũ |
| R8 | Dự án con | Có mục đích riêng, không kế thừa. Quyền chủ kế thừa từ dự án cha |
| R9 | Xem khối Task của dự án cha | Chỉ đếm task của chính nó (theo Q5) |
| R10 | Người bị thu quyền sửa dự án | Tự bị gỡ khỏi mọi task của dự án. Ghi vào Hoạt động |
| R11 | Nhân bản quy trình | Tạo task mới cho mỗi bước theo Q3 |
| R12 | Admin business | Có quyền như chủ dự án trên mọi dự án của business (theo Q1) |
| R13 | Chọn người phụ trách cả quy trình (D-94) | Mọi bước nhận người đó, hạn và ghi chú giữ nguyên. Các bước đang khác nhau thì ô ghi "Nhiều người" và hỏi lại trước khi đổi. Bước mới nhận người chung nếu mọi bước giống nhau |

## Phụ lục: ca biên

| Given | When | Then |
|---|---|---|
| Task Hoàn thành | Thêm mẫu hoặc lần thử chưa xong | Trở về Đang làm, không có thông báo |
| Bước chưa có mẫu | Xem trạng thái | Chưa bắt đầu 0/0, không bao giờ Hoàn thành |
| Task không hạn chót | Quá bất kỳ ngày nào | Không bao giờ Quá hạn |
| Hạn chót là ngày đã qua, task chưa xong | Lưu hạn chót | Cho lưu, hiện Quá hạn ngay |
| Người xem hoặc người được cấp quyền sửa | Mở ô sửa task hoặc mục đích | Chỉ đọc, không có nút Lưu; nhấn thử thì thấy lý do |
| Dự án đã lưu trữ hoặc workspace khóa ghi | Mọi thao tác ghi | Bị chặn, nêu lý do |
| Hai người sửa task cùng dự án | Người sau lưu | Báo xung đột theo FR-PA-14, không mất chữ đang nhập |
| Chủ dự án duy nhất | Bị hạ hoặc gỡ | Từ chối (R5) |
| Một người nhận nhiều task | Giao thêm | Được, không giới hạn số task |
| Điện thoại 375 px | Xem dòng task và ô sửa | Không tràn ngang, nút bấm được bằng ngón tay |
| Bàn phím | Mở ô sửa | Enter mở ô sửa, Tab đi hết ô, Space chọn người nhận, Esc bỏ thay đổi |

## Phụ lục: giới hạn

| Trường | Giới hạn |
|---|---|
| Mục đích | 2000 ký tự (Q4) |
| Ghi chú task | 1000 ký tự |
| Hạn chót | một ngày, có thể trống, cho ngày đã qua |
| Người nhận một task | không giới hạn, không trùng |
| Chủ dự án | ít nhất 1, không giới hạn trên |
| Tên người nhận ở dòng bước | tối đa 3 tên rồi "+n" |
