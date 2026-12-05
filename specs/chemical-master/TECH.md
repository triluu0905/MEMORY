# Master data hóa chất: kế hoạch kỹ thuật

Trạng thái: duyệt 2026-12-02. Tầng A đã làm xong và test pass (xem ACCEPTANCE C1 đến C14); các tầng khác chưa làm. Đổi so với bản đầu: route đọc là `/api/chemicals?workspace=<id>` (theo quy ước `?workspace=` của API hiện có), lab bị khóa trả 403 `suspended`, khóa trong lần thử là `masterId` (đuôi `Id` để `validateWorkspace` kiểm dạng token). Spec đã duyệt 2026-12-02: `PRODUCT.md`. Quyết định: `Memory Decision Log` D-36. Chưa có code.

## Hướng làm

Một bảng `chemicals` chứa cả hai tầng: `organization_id IS NULL` là danh mục dùng chung, có giá trị là danh mục riêng của lab đó. Lý do: một truy vấn, một repository, một chỗ kiểm quyền. Tên bảng và cột dùng `organization` như phần còn lại của schema (PRODUCT mục 21).

Client tải cả danh sách một lần cho mỗi workspace đang mở (vài trăm dòng, khoảng vài chục KB) và lọc tại chỗ. Không có API tìm kiếm từng phím. Lý do: gõ phản hồi tức thì, không thêm tải server, đơn giản. Đổi sang tìm trên server khi danh sách vượt khoảng 5000 dòng.

Lần thử lưu `name` như cũ. `masterId` là trường thêm tùy chọn trên mỗi phần tử `chems` (PRODUCT mục 12). Không có khóa ngoại từ dữ liệu workspace (JSON) sang bảng `chemicals`, nên xóa chất không làm hỏng lần thử cũ.

## Schema (R1, chỉ thêm, chạy lại an toàn)

```sql
CREATE TABLE IF NOT EXISTS chemicals (
  id uuid PRIMARY KEY,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE, -- NULL = dùng chung
  formula text NOT NULL CHECK (length(formula) BETWEEN 1 AND 80),
  name_en text NOT NULL CHECK (length(name_en) BETWEEN 1 AND 160),
  cas text CHECK (cas IS NULL OR cas ~ '^[0-9]{2,7}-[0-9]{2}-[0-9]$'),
  synonyms text[] NOT NULL DEFAULT '{}',
  source text,
  seed_key text,                       -- khóa ổn định của dòng nạp sẵn, để cập nhật lại không nhân đôi
  hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (seed_key IS NULL OR organization_id IS NULL)   -- dòng nạp sẵn chỉ ở tầng dùng chung
);
CREATE UNIQUE INDEX IF NOT EXISTS chemicals_shared_seed_idx ON chemicals(seed_key) WHERE seed_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS chemicals_unique_idx
  ON chemicals(COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(formula), lower(name_en))
  WHERE hidden = false;
CREATE INDEX IF NOT EXISTS chemicals_org_idx ON chemicals(organization_id) WHERE organization_id IS NOT NULL;
```

Không đụng bảng cũ. Hoàn tác: bảng mới, chỉ cần ngừng server và bỏ qua; không xóa tay trên DB thật (giống rollback của business schema trong profile).

## API

| Route | Quyền | Việc |
|---|---|---|
| `GET /api/chemicals?workspace=<id>` | Ai vào được workspace (`deps.access.accessFor`) | Trả danh mục chung (không ẩn) và danh mục của lab chứa workspace (không ẩn). Workspace cá nhân chỉ trả danh mục chung. |
| `GET /api/orgs/:slug/chemicals` | Thành viên lab | Danh mục riêng của lab, kể cả chất ẩn cho admin. |
| `POST /api/orgs/:slug/chemicals` | Admin lab, lab không bị khóa | Thêm chất. Trùng thì 409. |
| `PATCH /api/orgs/:slug/chemicals/:id` | Admin lab, lab không bị khóa | Sửa công thức, tên, CAS, từ đồng nghĩa, `hidden`. Chỉ sửa được dòng của lab đó. |

Quy tắc server:
- Dòng dùng chung không có route ghi. Nạp qua script (tầng B).
- `PATCH` kiểm `organization_id = lab của slug`. Id của lab khác hoặc dòng dùng chung trả 404, không 403, để không lộ sự tồn tại.
- Lab bị khóa: ghi trả 403 mã `suspended` (business.ts chặn mọi ghi trước khi tới route chất; 423 chỉ dùng cho lời mời). Đọc vẫn được.
- Admin hệ thống không phải thành viên thì không đọc được danh mục riêng (D-3): dùng `roleOf`, không dùng cờ `is_system_admin`.
- Không có route xóa cứng trong bản này. Ẩn bằng `hidden`. Lý do: tránh mất dấu chất đã dùng; xóa cứng là hành động không hoàn tác.
- Kiểm đầu vào: cắt khoảng trắng đầu cuối, độ dài như CHECK, tối đa 20 từ đồng nghĩa mỗi chất, tối đa 2000 chất riêng mỗi lab (chống phình DB). Chuỗi không bị coi là HTML; client luôn `esc()`.
- Mỗi lần thêm, sửa, ẩn ghi một dòng `organization_activities` (type `chemical_added`, `chemical_updated`, `chemical_hidden`, `detail` có `chemical_id`, không chép toàn bộ nội dung).

## Phần code

| Việc | Nơi |
|---|---|
| Schema | `server/schema.sql` (thêm cuối file) |
| Repository mới `ChemicalRepository` | `server/repositories/chemicals.ts`, đăng ký trong `repositories/index.ts` |
| Route đọc theo workspace | `server/routes/workspace.ts` hoặc file mới `server/routes/chemicals.ts` (chọn file mới nếu `workspace.ts` gần 600 dòng, `tests/style-fitness.mjs` chặn file quá 600 dòng) |
| Route lab | `server/business.ts` đã 234 dòng; thêm nhánh `/chemicals` gọi hàm trong `server/routes/chemicals.ts` |
| Nạp danh mục chung | `server/chemical-seed.ts` + `server/data/chemicals-shared.json`, chạy khi server khởi động, upsert theo `seed_key` (cách làm như `backfill-projects.ts`) |
| Chuẩn hóa chuỗi tìm kiếm, hiển thị chỉ số dưới | `src/chemicals.ts` (hàm thuần, có test đơn vị) |
| Combobox trong bảng Thí nghiệm | `src/workspace/chem-picker.ts` (module mới); `project.ts` dòng `.cmr` chỉ thêm `list` và gắn sự kiện, giữ `project.ts` dưới 600 dòng |
| Phần "Hóa chất của lab" | `src/business.ts` hoặc `src/business-chemicals.ts` nếu cần tách |
| Chữ hiển thị | `src/language-map.json`, `business.html`, `create-business.html`, `src/*.ts`, email mẫu |

`masterId` đi qua `normalizeProject` và `validateWorkspace` như một khóa của phần tử `chems`; cần kiểm `validateWorkspace` không từ chối khóa lạ trong `chems` (test C14).

## Combobox

- Dùng `input` + `datalist` thì không hiện được `H₂SO₄ - Sulfuric acid` và không chạy đều trên điện thoại. Dùng danh sách tự dựng bằng `role="combobox"` / `listbox`, mũi tên lên xuống, Enter chọn, Esc đóng, Tab giữ chữ đang gõ.
- Lọc: chuẩn hóa chuỗi (hạ chữ thường, bỏ dấu cách, đổi `₂` thành `2`), khớp tiền tố ưu tiên hơn khớp giữa chuỗi, công thức khớp chính xác đứng đầu, tối đa 8 dòng.
- Nhập tự do không bị chặn: `blur` hoặc Tab giữ nguyên chữ, xóa `masterId` nếu chữ khác tên đã chọn (PRODUCT mục 11).
- Lần thử đã hoàn thành: ô bị khóa như cũ, không mở gợi ý (mục 15).
- Cỡ 16px dưới 860px, vùng chạm 44px trên con trỏ thô, kiểm tại 270px của khung hẹp nhất (UI conventions của profile). Dùng class sẵn có trong `app.html`, không đặt tên class riêng (memory: feedback_reuse_app_ui_classes).
- Mọi chuỗi mới có tiếng Anh trong `language-map.json`.

## Đổi chữ business thành lab (R3)

Quy tắc: chỉ chữ người dùng thấy. Tìm `business`, `Business`, `doanh nghiệp` trong `src/`, `*.html`, `language-map.json`, mẫu email và thông báo lỗi trả về từ server. Không đụng: URL `/<slug>`, tên bảng, cột, hàm, file, route `/api/orgs/...`, tên test. Hiện `language-map.json` có 9 dòng chứa "business"; số chuỗi trong `.ts` chưa đếm. Đếm trước khi làm và ghi vào ACCEPTANCE. Chữ tiếng Việt chờ trả lời mở trong PRODUCT ("lab" hay "phòng lab"); mặc định "lab" cho đến khi chủ dự án chọn.

## Thứ tự và cấp

| Tầng | Nội dung | Cấp | Xong khi |
|---|---|---|---|
| A | Schema, `ChemicalRepository`, route đọc và ghi, test quyền | R1 | Test C1 đến C14 trong ACCEPTANCE pass trên DB dùng thử |
| B | Danh mục dùng chung: kiểm giấy phép, lập JSON, script nạp | R1 (dữ liệu dùng chung mọi lab) | Giấy phép đã kiểm, nạp chạy hai lần không nhân đôi |
| C | Combobox và `masterId` trong lần thử | R2 | C15 đến C24 pass, ảnh chụp 375px và 270px |
| D | Phần "Hóa chất của lab" trong trang lab | R2 | C25 đến C32 pass |
| E | Đổi chữ lab | R3 | C33 đến C35 pass |
| F | Sao lưu, áp schema lên DB thật, kiểm tay | R1 | Chủ dự án duyệt |

Tầng A và B độc lập nhau về code; C cần A; D cần A; E độc lập. Làm A trước, vì A là R1 và các tầng sau dựa vào nó.

## Môi trường và kiểm thử

- Test chạy trên DB dùng thử (`TEST_DATABASE_URL`, cổng 55432), không bao giờ trên DB thật.
- File test mới: `tests/chemicals-units.mjs` (chuẩn hóa chuỗi, lọc, định dạng công thức, không cần DB) và `tests/chemicals-access.mjs` (quyền giữa hai lab, workspace cá nhân, admin hệ thống, lab bị khóa, trùng, tải lại nạp). Thêm vào `test:unit` và một lệnh `test:chemicals` như các suite hiện có.
- `tests/i18n-coverage.mjs` và `tests/style-fitness.mjs` phải pass.
- Nạp sẵn danh mục chung trong test dùng 3 đến 5 dòng giả, không dùng JSON thật.
- Trước tầng F: sao lưu DB thật (`backups/pre-chemicals-<ngày giờ>.sql`), chủ dự án duyệt, rồi áp schema. Đã chứng minh khôi phục trên bản sao dùng thử cho business schema (D-12); với schema này chạy lại phép khôi phục trên bản sao mới trước khi áp.

## Rủi ro và cách giảm

| Rủi ro | Cách giảm |
|---|---|
| Rò danh mục riêng giữa lab | Mọi truy vấn đọc ghi có `organization_id` lấy từ slug đã kiểm vai trò; test C6 đến C10 dùng hai lab |
| Giấy phép dữ liệu | Không nạp cho đến khi kiểm trang chính thức; ghi nguồn và giấy phép vào `source` và vào trang "Giới thiệu" hoặc README |
| Dữ liệu seed sai công thức | Chọn thủ công 300 đến 500 chất, đối chiếu hai nguồn (ChEBI và PubChem), chủ dự án xem lại danh sách trước khi nạp |
| Lần thử cũ mất tên | Tên lưu trên lần thử, `masterId` chỉ là gợi ý (C20, C21) |
| Combobox che bảng trên điện thoại | Kiểm 375px và 270px; danh sách mở trong khung có cuộn |
| `project.ts` vượt 600 dòng | Đặt logic vào `chem-picker.ts`; `style-fitness` chặn |

## Links

Parent: [[Memory Project Profile]]
Related: [[Memory Decision Log]], [[Memory Functional Requirements]]
