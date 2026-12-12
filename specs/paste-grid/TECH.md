# Kỹ thuật: dán Excel ghép cột

Nguồn hành vi: `PRODUCT.md` (nháp 2, mã R1 đến R21). Chưa có code. Chỉ là hướng làm, chờ duyệt `PRODUCT.md`.

## Tác động

| Vùng | Ảnh hưởng | Rủi ro |
|---|---|---|
| Lưu workspace (`PUT /api/workspace`, băm và gộp ba chiều theo dự án) | Một lần dán ghi nhiều ô, có thể tạo mẫu | R1: không đổi schema nhưng sửa nhiều mẫu một lúc |
| Điều kiện và Kết quả (`step.cond`, `step.res`) | Ghi từ dán | R2: sai là sai số liệu thí nghiệm |
| Dán mẫu (`sample-clip.ts`) | Cùng nghe `paste` | R2 |
| Dán Biểu đồ (`chart.ts:49`) | Có thể dùng chung bộ tách lưới | R3 |
| Lịch sử mẫu | Cần kiểm xem ghi qua đường mới có tạo lịch sử | Cần kiểm |
| Thùng rác, máy chủ, schema | Không đổi | |
| Bộ nhớ trình duyệt (`localStorage`) | Lưu cách ghép (Q4) | R3 |

## Cách làm

1. **Phần thuần `src/paste-grid.ts`**, biên dịch cho test đơn vị như `src/trash.ts`. Không đụng DOM và `STORE`. Gồm:
   - `parseGrid(text)`: tách theo tab và xuống dòng, xử lý `\r\n` và ô có ngoặc kép chứa tab hoặc xuống dòng như Excel xuất, cắt dòng trống cuối.
   - `guessColumns(grid, fieldCatalog)`: đoán trường theo tiêu đề đã chuẩn hóa, sau đó theo kiểu giá trị. Trả về độ chắc chắn từng cột, không chắc thì Bỏ qua.
   - `parseAmount`, `parseConc`, `parseCond(field, text)`: tách số và đơn vị, bảng bí danh đơn vị, đổi dấu phẩy.
   - `plan(input)`: nhận lưới, cách ghép, bố cục, ô bắt đầu, mẫu của nhóm, danh mục hóa chất, mã đã dùng. Trả về kế hoạch: thay đổi từng ô, mẫu mới, danh sách bỏ qua kèm mã lý do. Kế hoạch phải xác định (cùng đầu vào, cùng đầu ra).
2. **Trường đích dùng bảng khai báo.** Mỗi trường: id, nhãn vi và en, nhóm (mẫu, hóa chất, điều kiện, kết quả, ghi chú), kiểu (chữ, số, số kèm đơn vị), danh sách đơn vị lấy từ `constants.ts` (`U`, `COND`, `DEFU`). Không chép danh sách đơn vị. Thêm trường mới sau này chỉ cần thêm dòng khai báo.
3. **Giao diện `src/workspace/paste-grid-ui.ts`.** Nghe `paste` ở bước bắt (capture) trước nghe dán mẫu. Điều kiện vào: `route.v === 'project'`, chế độ xem đầy đủ, ô đang chọn là mã mẫu, ô hóa chất (`data-chem`) hoặc ô có `data-path` thuộc `chems.*`, `cond.*`, `res.*`, `note`. Sau đó mới đọc `clipboardData`. Có tab hoặc xuống dòng thì `preventDefault()` và mở hộp xem trước bằng `dialogs.ts`. Mọi thay đổi bố cục hay cột tính lại `plan(...)` và vẽ lại bảng xem trước.
4. **Tìm mẫu và bước.** Từ ô đang chọn lấy `tr[data-sid]`, nhóm bước (`pi*1000+gi` như ở `project.ts`). Danh sách mẫu của nhóm là `procSamples(p, pr)` lọc mẫu có bước `gi`, đúng thứ tự hiển thị. Không suy từ DOM.
5. **Áp dụng.** Qua cùng hàm đặt giá trị mà ô nhập tay dùng (`events-input.ts`) để `touch(p)`, lịch sử và kiểm tra hiện có chạy như cũ. Không sửa JSON bằng đường tắt. Khớp danh mục dùng logic gắn `masterId` của `choose` trong `chem-picker.ts`. Gắn nồng độ qua `cond.conc[chem.id]`: phải tạo id hóa chất trước khi ghi nồng độ.
6. **Hoàn tác.** `pushUndo` ghi ảnh chụp chỉ phần bị đổi cộng id mẫu mới để xóa. Mẫu mới của lần dán bị xóa hẳn khi hoàn tác, không vào Thùng rác, như dán mẫu hiện nay.
7. **Lưu cách ghép.** `localStorage` với khóa theo người dùng và workspace, định dạng có số phiên bản. Dữ liệu hỏng hoặc phiên bản lạ thì bỏ qua và tự đoán lại. Tối đa 20 cách ghép.
8. **Chuỗi giao diện** qua `src/language-map.json` (vi và en). Nút và lớp dùng cái đã có trong `app.html`. Bảng xem trước tái dùng lớp bảng hiện có; không thêm lớp mới nếu tránh được.
9. **Dùng chung với dán Biểu đồ.** Tách `parseGrid` dùng chung, nhưng không đổi hành vi dán Biểu đồ và có test giữ nguyên.

## Kiểm tra phía máy chủ

Không thêm. Giới hạn kích thước một lần dán chỉ ở máy khách; máy chủ vẫn giữ giới hạn kích thước workspace hiện có.

## Cần kiểm khi code

- Ghi `cond.conc[chem.id]` cho hóa chất mới tạo trong cùng một lần dán.
- Sửa mã mẫu qua dán có ghi lịch sử mẫu như nhập tay không, và cách nhập tay xử lý mã trùng.
- Danh sách đơn vị của từng trường Điều kiện và Kết quả; bí danh `độ`, `p`, `h`.
- Nút Hiệu suất: app có tự tính từ khối lượng không (hộp thoại Kết quả hiện chỉ thấy ô nhập `res.yield`). Nếu có, hai nguồn không được mâu thuẫn.
- Gọi thẳng hàm đặt giá trị thay vì phát sự kiện `input`, nếu có hàm.

## Tệp (đề xuất)

| Tệp | Việc |
|---|---|
| `src/paste-grid.ts` | Tách lưới, đoán cột, tách số và đơn vị, lập kế hoạch (thuần) |
| `src/workspace/paste-grid-ui.ts` | Nghe `paste`, hộp xem trước, áp dụng, Hoàn tác, lưu cách ghép |
| `src/language-map.json` | Chuỗi vi và en |
| `tests/paste-grid.mjs` | Test đơn vị, thêm vào `test:unit` |
| `tsconfig.server.json` | Thêm `src/paste-grid.ts` như `src/trash.ts` |

## Giai đoạn

1. Ghép cột, hai bố cục, xem trước, lưu cách ghép.
2. Tự tách nhiều lần thử từ dòng ngăn có ngày (dựa trên `parseGrid` và `plan` lặp theo khối). Chưa duyệt.
