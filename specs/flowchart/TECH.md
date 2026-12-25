# TECH: flowchart quy trình thí nghiệm

Trạng thái: duyệt 2026-11-28. Tầng A đã code (`validateFlow` trong `server/workspace-validate.ts`, `tests/flowchart-units.mjs`, ca F trong `tests/integration.mjs`); tầng B (xem và xuất) đã code: `src/flowchart/layout.ts` (thuần, có test), `render.ts`, `export.ts`, `view.ts`, nút ở ô Mã mẫu của bảng mẫu; tầng C và D chưa làm. Số mục trong ngoặc trỏ tới `PRODUCT.md`; mã F trỏ tới `ACCEPTANCE.md`.

## Hiện trạng đã đọc trong code

- Mẫu nằm trong cây dự án: `projects[].samples[]`, dự án lồng nhau qua `children`. Cả workspace là một tài liệu JSON, lưu bằng `PUT /workspace` kèm `revision` (`src/workspace.ts`). Xung đột revision trả 409 ở mức **toàn workspace**, không riêng mẫu.
- Máy chủ kiểm tra tài liệu bằng `validateWorkspace` (`server/workspace-validate.ts`): khóa `id`, `sid`, `pid`, `project`, `tpl`, `status` và mọi khóa kết thúc bằng `Id` phải là token `[A-Za-z0-9_-]{1,64}`; tối đa 400 000 nút JSON, sâu 24; thân yêu cầu tối đa 5 MB (`server/http.ts`). Lỗi trả 400 `Invalid workspace`, không kèm lý do.
- Giao diện là `src/workspace-ui.ts` (918 dòng, dựng HTML bằng chuỗi). Người xem (`viewer`) bị khóa ở client bằng cách tắt input và nút; máy chủ cũng từ chối ghi.
- Lịch sử mẫu (`server/sample-history.ts`) chỉ so sánh danh sách trường đã biết. Trường mới như `flow` **không** tạo mục lịch sử. Giữ nguyên ở MVP.
- CSS điện thoại của app đổi bố cục ở **860 px**, không phải 768 px.

## Thiết kế

### Dữ liệu (mục 1, 8, 9, 24)

Thêm một trường tùy chọn vào mẫu, không đổi schema SQL, không thêm bảng:

```
sample.flow = {
  v: 1,
  nodes: [{ id, type: 'step'|'decision'|'product', x, y, title, params, equip }],
  edges: [{ id, fromId, toId, label: ''|'yes'|'no' }]
}
```

- `id` là token `[A-Za-z0-9_-]{1,64}`, nên `validateWorkspace` hiện tại đã kiểm; dùng `fromId` và `toId` (kết thúc bằng `Id`) để được kiểm tự động.
- `title` dùng cho tên bước, câu hỏi hoặc tên sản phẩm. `params` và `equip` chỉ có ở nút bước. Chữ do người dùng nhập, lưu thô, không HTML.
- Mẫu chưa vẽ thì không có `flow` (mục 1). Xóa mẫu xóa luôn trường này (mục 3).
- Dữ liệu cũ và bản build cũ không bị ảnh hưởng: `normalizeProject` giữ nguyên trường lạ. **Đường lui:** triển khai lại bản cũ, dữ liệu `flow` nằm yên trong tài liệu.

### Kiểm tra phía máy chủ (mục 24, F13, F20)

Thêm `validateFlow` vào `server/workspace-validate.ts`, gọi cho từng `sample.flow` khi duyệt cây dự án. Từ chối khi:
- không phải `v: 1`, hoặc có khóa lạ ở nút hoặc cạnh;
- `type` ngoài ba giá trị; `x`, `y` không phải số hữu hạn trong khoảng ±100 000;
- `title`, `params`, `equip` không phải chuỗi hoặc dài quá 500 ký tự;
- quá 60 nút hoặc 120 cạnh (đề xuất, chờ chủ dự án chốt);
- `id` trùng trong cùng flowchart; cạnh trỏ tới nút không tồn tại; cạnh nối nút với chính nó; hai cạnh giống hệt nhau;
- nút `product` có cạnh ra; nút `decision` có quá hai cạnh ra, nhãn ngoài `yes`, `no`, hoặc hai nhãn trùng.

Đã làm ở tầng A: mọi cạnh ra từ nút quyết định phải có nhãn `yes` hoặc `no` ngay khi lưu, nên trình chỉnh sửa (tầng C) phải tự gán nhãn khi người dùng nối cạnh đầu tiên, không để trống. Vòng lặp và gộp luồng được phép (mục 9, 10). Hàm kiểm tra là hàm thuần, dùng chung cho client nếu hai tsconfig cho phép; nếu không, viết hai bản và một bộ ca kiểm thử chạy trên cả hai.

Khối lượng thêm: tối đa khoảng 60 nút × vài trăm byte mỗi nút, vài chục KB mỗi mẫu, nằm trong giới hạn 5 MB của thân yêu cầu.

### Mô-đun phía trình duyệt

Tách khỏi `workspace-ui.ts`, chỉ thêm nút "Flowchart" ở hàng mẫu (cạnh nút lịch sử) và một lời gọi mở panel:

| File | Việc |
|---|---|
| `src/flowchart/layout.ts` (đã làm) | Kiểu dữ liệu, bố cục thuần (không DOM, test được ở `tests/flowchart-layout.mjs`), x và y là tâm nút |
| `src/flowchart/route.ts` | Tính đường đi của mũi tên và chỗ đặt nhãn (thuần); `layout.ts` xuất lại |
| `src/flowchart/model.ts` (đã làm, tầng C) | Kiểu dữ liệu, các thao tác thuần (thêm, xóa, kéo, nối, đổi chữ), ngăn xếp hoàn tác (chụp lại toàn bộ `flow`, tối đa 30 bản, mục 18) |
| `src/flowchart/render.ts` | Dựng SVG bằng `createElementNS` và `textContent`, không dùng `innerHTML` với chữ người dùng (mục 25, Q7). Đo chữ bằng canvas để tự xuống dòng và giãn chiều cao hộp (mục 11) |
| `src/flowchart/view.ts` + `view-*.ts` | Khung màn hình (`view.ts`), kiểu công khai (`view-types.ts`), trạng thái chung (`view-core.ts`), hàm dựng phần tử (`view-dom.ts`), thao tác sửa (`view-actions.ts`), chuột (`view-pointer.ts`), bàn phím (`view-keys.ts`), sửa tên trong ô (`view-inline.ts`), bảng bên cạnh (`view-side.ts`) |
| `src/flowchart/export.ts` | Xuất PNG và PDF |

Nút là `<g tabindex="0" role="button" aria-label="...">`; phím mũi tên di chuyển 10 px, Shift 50 px (mục 33). Loại nút phân biệt bằng hình và viền, không chỉ bằng màu. Kéo nút chỉ vẽ lại nút đó và các cạnh nối với nó.

### Lưu (mục 21, 22, 23)

Dùng nguyên `STORE.save(workspace)` hiện có; không thêm đường lưu riêng. Đã đọc `src/workspace.ts`: khi gặp 409, store đặt `stopped = true`, hiện "Dữ liệu đã thay đổi ở nơi khác. Tải lại để xem bản mới." và **ngừng lưu**. Không có nút giữ bản của mình, không có xem khác biệt. 409 xảy ra khi bất kỳ ai lưu workspace, kể cả họ sửa mẫu khác. Hệ quả cho canvas: tải lại sau xung đột sẽ mất phần vừa vẽ. Giảm nhẹ trong MVP: sơ đồ còn trên màn hình cho tới khi tải lại và vẫn xuất PNG, PDF được (mục 22 trong spec đã sửa cho khớp). "Giữ bản của tôi" để quyết sau.

### Phím tắt (D-18)

Không dùng phím trùng trình duyệt (xem danh sách cấm trong D-18). Tab và Shift+Tab chỉ tạo bước hoặc quyết định mới nối sẵn khi chính ô đang chọn giữ tiêu điểm, nên Tab vẫn chuyển giữa các ô như thường. Chấm xanh: bấm chọn ô đã nối bên dưới, nối ô lẻ ngay bên dưới (cùng cột, trong 200 px), hoặc tạo bước mới; kéo ra khoảng trống tạo bước mới tại chỗ thả.

### Tự sắp xếp (F28)

`autoLayout(flow, ids?, heightOf?)` trong `model.ts`, hàm thuần. Bỏ mũi tên vòng lại (duyệt sâu), xếp tầng theo đường dài nhất, hàng trong tầng theo vị trí cha, lối ra ô quyết định theo thứ tự Có rồi Không (Có ở dưới, Không bên phải). Mỗi nhóm ô nối với nhau xếp riêng rồi đặt cạnh nhau. Chữ thông số và thiết bị hai bên được chừa chỗ. Góc trên trái của phần được xếp giữ nguyên. Phím `L` hoặc nút trên thanh công cụ gọi `arrange()` trong `view.ts`: một bước hoàn tác, xếp cả flow thì kèm "Vừa khung".

### Chế độ xem (mục 5, 6, 26, 27)

Chỉ xem khi một trong ba điều kiện đúng: `STORE.role === 'viewer'`, business bị khóa, hoặc cửa sổ rộng tối đa 860 px (khớp ngưỡng CSS hiện có). Kéo và chụm dùng Pointer Events, `touch-action: none` trên canvas.

### Xuất (mục 29 đến 32)

- **PNG:** tuần tự hóa SVG của toàn bộ khung bao (gồm chữ thông số và thiết bị nằm ngoài hộp), vẽ vào canvas ở độ phân giải gấp đôi, `toBlob`. Dùng phông hệ thống (`system-ui`, `Arial`) để chữ có dấu hiện đúng, không tải phông ngoài (CSP không cho phép phông lạ và SVG-trong-ảnh không dùng được phông trang).
- **PDF, đề xuất:** dùng in của trình duyệt. Mở một trang in chỉ chứa SVG, `@page` có hướng giấy chọn theo tỉ lệ sơ đồ, người dùng chọn "Lưu thành PDF". Ưu: chữ thật, chọn và sao chép được, đủ tiếng Việt, không thêm thư viện. Nhược: hai bước (hộp thoại in) thay vì tải ngay. Phương án khác (jsPDF) cần nhúng phông tiếng Việt và thêm phụ thuộc; chỉ xem lại nếu hai bước làm phiền người dùng. **Cần chủ dự án duyệt.**
- Xuất không gọi máy chủ (mục 31).

### Hiệu năng (mục 34, F19)

Ngưỡng đề xuất: với 60 nút và 120 cạnh, kéo một nút giữ trung vị khung hình từ 50 fps trở lên, đo bằng `performance.now()` trong 100 sự kiện kéo trên trình duyệt. Chốt sau khi có bản đầu.

### Gõ tiêu đề trong ô (F32)

`view.ts` giữ một `textarea.flow-inline` đặt tuyệt đối trong `.flow-stage`; `placeInline()` đặt lại vị trí sau mỗi `apply()` (thu phóng, kéo nền, ô to ra). Mỗi lần gõ gọi `setText`, lần gõ đầu ghi một bước hoàn tác. Esc gọi `history.undo` nếu đã gõ. Bấm vẽ lại SVG nên mục tiêu sự kiện `dblclick` có thể đã bị gỡ: xác định ô bằng `document.elementFromPoint`, không dùng `e.target`.

## Thứ tự làm (theo tầng rủi ro, D-6)

| Tầng | Nội dung | Mức | Cổng duyệt |
|---|---|---|---|
| A | `validateFlow` và test (F6, F7, F13, F20, mở rộng F4, F11); chưa có giao diện | R1 | Chủ dự án duyệt trước khi sang B |
| B | `render.ts` chế độ xem và xuất (F14, F16, F17, F15 phần xem) | R2 | Duyệt |
| C | Trình chỉnh sửa (trong `view.ts`), `model.ts`, hoàn tác, lưu (F8, F9, F10, F12, F18, F19) | R2 | Đã làm 2026-11-28, chờ chủ duyệt |
| D | Hoàn thiện, kiểm Q6 ở 375 px, CSP, kiểm tay cuối (F15, F21) | R3 | Đã làm 2026-11-28 |

Mỗi tầng giao kèm các ca F tương ứng đã chạy, theo mẫu D-6. Test chạy trên `memory-test-pg`, không chạy trên DB thật. Lần đầu dùng với dữ liệu thật cần backup mới (Gate 6), vì ghi sai khối dữ liệu mẫu là mất dữ liệu R1.

## Điểm cần chủ dự án duyệt

1. PDF qua in của trình duyệt (hai bước) thay vì tải thẳng.
2. Ngưỡng điện thoại 860 px thay cho 768 px trong spec, để khớp CSS hiện có (đã sửa mục 26).
3. Giới hạn: 60 nút, 120 cạnh, 500 ký tự mỗi trường, 30 bước hoàn tác.
4. Xung đột vẫn như hiện tại: dừng lưu, tải lại sẽ mất phần chưa lưu; có làm "giữ bản của tôi" hay không (đã sửa mục 22).
5. Chỉnh flowchart không vào lịch sử chỉnh sửa mẫu trong MVP.

### Đường nối vuông góc (F29)

`routeEdge` trong `layout.ts` trả về danh sách điểm (`Pt[]`) cho mỗi cạnh: ra đáy và vào đỉnh khi đích nằm dưới, cạnh đối diện khi cùng hàng, vòng ra ngoài một làn (`LANE`) khi đích nằm trên. Hai ô chồng nhau trả `null` nên không có mũi tên. `edgePath` biến danh sách điểm thành `d` của `<path>` với góc bo; `labelSpot` đặt nhãn Có/Không. `render.ts` vẽ `<path>`, `view.ts` cập nhật `d` khi kéo ô. 

### Tránh ô và dời đường tay (F30, F31)

`routeEdgeFull(a, b, label, isDecision, obstacles, bend)` trả `{pts, axis, at}`. Nếu đường mặc định cắt qua ô khác và chưa có `bend`, `detour` tìm đường trên lưới gồm cạnh các ô (cách 12 px) và hai cổng: Dijkstra theo (điểm, hướng), chi phí là độ dài cộng 30 cho mỗi góc rẽ, giới hạn 60 000 điểm lưới, quá thì giữ đường mặc định. Cạnh có `bend` (số y hoặc x của đoạn dời được, `FlowEdge.bend`) không tự đi vòng. `bendAxis` và `bendAt` cho giao diện biết có ô vuông không và đặt ở đâu; đường thẳng hoặc đường vòng tự động thì không có.

Mô hình: `setEdgeBend` và `reconnectEdge` (trả `Result`, giữ luật `connect`); `autoLayout` và `reconnectEdge` xóa `bend`. Máy chủ chấp nhận khóa `bend` là số trong giới hạn tọa độ. Giao diện: đầu tròn `data-ehandle`, ô vuông `data-bend` trong `render.ts`; kéo xử lý trong `view.ts` (`reconnect`, `bend`, xem trước `showPreview` dùng `routeEdge`).
