import viToEn from './language-map.json';
import type { UserText } from './user-text';
const translations: Record<string, string> = viToEn;

export type Language = 'vi' | 'en';

// Keep user-facing translations in one JSON map.
const enToVi = Object.fromEntries(Object.entries(translations).map(([vi, en]) => [en, vi]));
let currentLanguage: Language = 'vi';

// Text the user typed, which page translation must leave alone. Empty outside a DOM pass, so translateText is unaffected.
const NOTHING: ReadonlySet<string> = new Set();
let keptSource: () => UserText = () => ({ typed: NOTHING, marked: NOTHING });
let kept = NOTHING;
// Text of custom fields only. Every element showing it alone has translate="no", so the same words elsewhere on the
// page are an interface label and translate: a field named "Ghi chú" must not leave the "Ghi chú" column in Vietnamese.
let marked = NOTHING;
export function keepUserText(source: () => UserText): void {
  keptSource = source;
}
// Replacements found in this pass. A table repeats the same labels in every row, and trying every pattern is slow.
// Per pass only: the result depends on the language and on the kept text.
let found = new Map<string, string | undefined>();
function withUserText<T>(run: () => T): T {
  ({ typed: kept, marked } = keptSource());
  found = new Map();
  try {
    return run();
  } finally {
    kept = NOTHING;
    marked = NOTHING;
    found = new Map();
  }
}

// Sentences that embed numbers or user data. Each pair is [Vietnamese, English].
// `{0}` captures text as-is (names, numbers); `{t0}` captures text and translates it as well.
const patternPairs: Array<[string, string]> = [
  // Before the history lines below, which would otherwise match these.
  ['Lưu trữ ngày {0}', 'Archived on {0}'],
  // Sentences of the article template (workspace/export/report-article.ts).
  [
    'Khảo sát gồm {0} mẫu, thực hiện trong thời gian {1}.',
    'The study covers {0} samples, run over {1}.',
  ],
  ['Khảo sát gồm {0} mẫu.', 'The study covers {0} samples.'],
  ['Hiệu suất trung bình đạt {0} (n = {1}).', 'The average yield was {0} (n = {1}).'],
  ['Hiệu suất cao nhất là {0} % ở mẫu {1}.', 'The highest yield was {0} %, from sample {1}.'],
  ['Đem mẫu đã có ở bước khác vào bước {#0}', 'Bring a sample from another step to step {#0}'],
  // History lines and server messages, whole sentences. Above the general patterns, which would translate only a part.
  ['Nhân bản quy trình {t0}', 'Duplicated procedure {t0}'],
  ['Thêm bước {#1} vào quy trình {t0}', 'Added step {#1} to procedure {t0}'],
  ['Thêm sơ đồ {t0}', 'Added flowchart {t0}'],
  [
    'Tạo sơ đồ từ các bước của quy trình {t0}',
    'Created a flowchart from the steps of procedure {t0}',
  ],
  ['Đổi thứ tự bước trong quy trình {t0}', 'Reordered steps in procedure {t0}'],
  ['Bỏ mẫu {0} khỏi bước {#1}', 'Removed sample {0} from step {#1}'],
  ['Bỏ mẫu {0} vào bước {#1}', 'Removed sample {0} into step {#1}'],
  ['Đem mẫu {0} khỏi bước {#1}', 'Brought sample {0} from step {#1}'],
  ['Đem mẫu {0} vào bước {#1}', 'Brought sample {0} into step {#1}'],
  ['Lưu trữ {t0}', 'Archived {t0}'],
  ['Giao bước {0} cho chưa ai, hạn {1}', 'Assigned step {0} to nobody, due {1}'],
  ['Giao bước {0} cho chưa ai', 'Assigned step {0} to nobody'],
  ['Giao bước {0} cho {1}, hạn {2}', 'Assigned step {0} to {1}, due {2}'],
  ['Giao bước {0} cho {1}', 'Assigned step {0} to {1}'],
  ['Giao cả quy trình {t0} cho chưa ai', 'Assigned the whole procedure {t0} to nobody'],
  ['Giao cả quy trình {t0} cho {1}', 'Assigned the whole procedure {t0} to {1}'],
  ['Đã giao cả quy trình cho {0}', 'Whole procedure assigned to {0}'],
  ['Đã giao bước {#1} cho {0}', 'Step {#1} assigned to {0}'],
  ['Đã gỡ người phụ trách bước {#1}', 'Assignee removed from step {#1}'],
  ['Người phụ trách bước {#1}', 'Assignee of step {#1}'],
  ['{0} (cần cấp quyền sửa trước)', '{0} (give edit access first)'],
  ['Sửa mục đích dự án {t0}', 'Edited the purpose of project {t0}'],
  ['Dán mẫu {0} từ {1}', 'Pasted sample {0} from {1}'],
  ['Khôi phục {t0} từ lưu trữ', 'Restored {t0} from the archive'],
  ['Khôi phục {t0} từ thùng rác', 'Restored {t0} from the trash'],
  [
    'Gỡ {t0} khỏi task của dự án {1} vì không còn quyền sửa',
    'Removed {t0} from the tasks of project {1}: no longer has edit permission',
  ],
  ['{t0} là bắt buộc', '{t0} is required'],
  // Sample history labels: "Bước 2 · Hóa chất 1 · Nồng độ".
  ['Hóa chất {#0} · {t1}', 'Chemical {#0} · {t1}'],
  // `{0}`, not `{t0}`: the name of a custom field is the user's own text.
  ['Trường riêng · {0}', 'Custom field · {0}'],
  // Fields of a step (specs/step-fields).
  ['Mới có ở {#0}/{#1} bước', 'Only in {#0} of {#1} steps'],
  ['Đã đưa {#0} trường vào mọi bước', 'Fields added to every step: {#0}'],
  ['Đưa {#0} trường vào mọi bước của', 'Fields added: {#0}, to every step of'],
  ['Chép {#0} trường vào mọi bước của', 'Fields copied: {#0}, to every step of'],
  [
    'Còn {#0} trường chưa đưa được vì có bước đã đủ trường hoặc trùng tên',
    'Fields not added because a step is full or already uses the name: {#0}',
  ],
  [
    'Mỗi bước tối đa {#0} trường, tính cả trường đã ẩn',
    'At most {#0} fields per step, hidden ones included',
  ],
  [
    'Đổi thứ tự trường {#0}. Kéo, hoặc dùng phím mũi tên lên và xuống',
    'Reorder field {#0}. Drag, or use the up and down arrow keys',
  ],
  ['Đơn vị của trường {#0}', 'Unit of field {#0}'],
  ['Tên trường {#0}', 'Name of field {#0}'],
  ['Tên trường tối đa {#0} ký tự', 'A field name can be at most {#0} characters'],
  ['Đơn vị tối đa {#0} ký tự', 'A unit can be at most {#0} characters'],
  ['Đã ẩn ({#0})', 'Hidden ({#0})'],
  ['{#0} giá trị', 'Values: {#0}'],
  ['Bỏ qua {#0} trường trùng tên', 'Fields skipped because the name is already used: {#0}'],
  [
    'Không chép trường nào vì bước sẽ có hơn {#0} trường',
    'Nothing copied: the step would have more than {#0} fields',
  ],
  ['Đã chép {#0} trường', 'Fields copied: {#0}'],
  ['Chép {#0} trường vào bước {#1}', 'Fields copied into step {#1}: {#0}'],
  ['{t0} tối đa {#1} ký tự', '{t0} can be at most {#1} characters'],
  ['Tối đa {#1} từ đồng nghĩa', 'At most {#1} synonyms'],
  ['Tên trường cần từ 1 đến {#1} ký tự', 'A field name needs 1 to {#1} characters'],
  [
    'Tên loại phân tích cần từ 1 đến {#1} ký tự',
    'An analysis type name needs 1 to {#1} characters',
  ],
  ['{0} dự án không nối được về gốc', '{0} projects cannot be linked back to a root'],
  ['{0} không phải danh sách', '{0} is not a list'],
  ['dự án thiếu id: {0}', 'project without an id: {0}'],
  ['dự án trùng id "{0}": {1}', 'duplicate project id "{0}": {1}'],
  ['biểu đồ thiếu id: {0}', 'chart without an id: {0}'],
  ['biểu đồ trùng id "{0}": {1}', 'duplicate chart id "{0}": {1}'],
  // Text built from several pieces: one pattern per whole text node. They sit first so a general pattern below cannot shadow them.
  // Undo and status toasts: the label joins a name or number, so the whole sentence needs a pattern (2026-12-19).
  ['Ghim {0} · bước {#1} sang Output', 'Pin {0} · step {#1} to Output'],
  // History lines: the number sits in the same text node as the words before it.
  ['khỏi bước {#0}', 'from step {#0}'],
  ['vào bước {#0}', 'into step {#0}'],
  ['{0} theo t', '{0} vs t'],
  ['Đã xóa hóa chất {0}', 'Chemical {0} deleted'],
  ['Đã xóa mẫu {0}', 'Sample {0} deleted'],
  ['Đã sửa {t0} của mẫu {1}', '{t0} of sample {1} edited'],
  ['Đã xóa bước {#1}', 'Step {#1} deleted'],
  ['Đã xóa quy trình {t0}', 'Procedure {t0} deleted'],
  ['Đã xóa sơ đồ {t0}', 'Flowchart {t0} deleted'],
  ['Đã thêm sơ đồ {t0}', 'Flowchart {t0} added'],
  ['Đã thêm bước {#1}', 'Step {#1} added'],
  ['Đã gỡ tệp quy trình {0}', 'Procedure file {0} removed'],
  ['Đã hoàn thành bước {#1}', 'Step {#1} completed'],
  ['Đã bỏ hoàn thành bước {#1}', 'Step {#1} marked not done'],
  [
    'Đã dán mẫu {0}. {#1} giá trị không dán vì bước không có trường cùng tên và đơn vị',
    'Sample {0} pasted. Values not pasted, because the step has no field with the same name and unit: {#1}',
  ],
  ['Đã dán mẫu {0}', 'Sample {0} pasted'],
  ['Thêm bước {#1} vào quy trình', 'Add step {#1} to the procedure'],
  ['Hoàn thành cả bước {#1} của', 'Completed all of step {#1} in'],
  ['Bỏ hoàn thành cả bước {#1} của', 'Marked all of step {#1} not done in'],
  ['Hoàn thành bước {#1} của mẫu {0}', 'Completed step {#1} of sample {0}'],
  ['Bỏ hoàn thành bước {#1} của mẫu {0}', 'Marked step {#1} of sample {0} not done'],
  ['Khôi phục {0}', 'Restore {0}'],
  ['Xóa vĩnh viễn “{t0}”', 'Delete “{t0}” forever'],
  ['Xóa vĩnh viễn {0}', 'Permanently delete {0}'],
  ['Mô hình bậc {#1}', 'Order {#1} model'],
  ['Sơ đồ {#1}', 'Flowchart {#1}'],
  ['Flowchart {t0}', 'Flowchart {t0}'],
  ['{#1} nhánh thí nghiệm', '{#1} experiment branches'],
  ['· {#1} thao tác', '· {#1} actions'],
  ['({#1} ẩn)', '({#1} hidden)'],
  ['Mã: {#1}', 'Code: {#1}'],
  ['{0} (% ức chế ± SD)', '{0} (% inhibition ± SD)'],
  ['{t0} Tệp gốc vẫn tải xuống được.', '{t0} The original file can still be downloaded.'],
  ['từ {0}', 'from {0}'],
  ['Độ điện ly α = {0} %', 'Degree of dissociation α = {0} %'],
  ['{t0} (từ dự án cha)', '{t0} (from the parent project)'],
  ['{#1} lần lưu · {0}', '{#1} saves · {0}'],
  ['{#1} lần lưu ·', '{#1} saves ·'],
  ['Không đọc được công thức (nguyên tố "{0}").', 'Could not read the formula (element "{0}").'],
  [
    'Quy trình còn {#1} mẫu. Xóa hoặc chuyển các mẫu trước',
    'The procedure still has {#1} samples. Delete or move the samples first',
  ],
  ['Xóa bước {#1} khỏi quy trình', 'Delete step {#1} from the procedure'],
  ['Dọn sạch thùng rác ({#1} mục)', 'Emptied the trash ({#1} items)'],
  ['Đã chuyển “{t0}” vào Lưu trữ', 'Moved “{t0}” to the archive'],
  [
    '{#1} trong {#2} lần thử đã có số liệu và sẽ bị xóa. Có thể hoàn tác ngay sau đó.',
    '{#1} of {#2} trials have data and will be deleted. You can undo right after.',
  ],
  [
    'Chưa có lần thử nào có số liệu. Có thể hoàn tác ngay sau đó.',
    'No trial has data yet. You can undo right after.',
  ],
  ['Phụ trách · bước {#1}', 'Owner · step {#1}'],
  ['Hạn chót · bước {#1}', 'Deadline · step {#1}'],
  ['cho chưa ai, hạn {0}', 'to nobody, due {0}'],
  ['cho chưa ai', 'to nobody'],
  ['cho {0}, hạn {1}', 'to {0}, due {1}'],
  ['cho {0}', 'to {0}'],
  [
    'Thùng rác của một dự án đã đầy ({#1} mục). Xóa vĩnh viễn bớt mục cũ.',
    'The trash of one project is full ({#1} items). Permanently delete some old items.',
  ],
  ['Chào buổi sáng, {0}.', 'Good morning, {0}.'],
  ['Chào buổi trưa, {0}.', 'Good afternoon, {0}.'],
  ['Chào buổi chiều, {0}.', 'Good afternoon, {0}.'],
  ['Chào buổi tối, {0}.', 'Good evening, {0}.'],
  ['Trong {#1} dự án', 'In {#1} projects'],
  ['Tiến độ {#1} %', 'Progress {#1} %'],
  ['Cao nhất: {0}', 'Highest: {0}'],
  ['Cần nhập: {t0}', 'Required: {t0}'],
  ['Upload thất bại: {0}', 'Upload failed: {0}'],
  // More specific patterns first: the first match wins, so '{0} bước' must not shadow this one.
  ['{t0} · {#1} bước', '{t0} · {#1} steps'],
  ['Nhập vào “{t0}”', 'Import into “{t0}”'],
  [
    'Kiểm tra {#1} bước. Sửa tên, cách thực hiện, gộp hoặc xóa trước khi áp dụng.',
    'Review {#1} steps. Edit names and instructions, merge or delete them before applying.',
  ],
  ['Áp dụng {#1} bước', 'Apply {#1} steps'],
  ['Đã nhập {#1} bước', 'Imported {#1} steps'],
  ['Nhập {#1} bước vào quy trình {0}', 'Imported {#1} steps into procedure {0}'],
  ['Dự án mới {#1}', 'New project {#1}'],
  ['({#1} cột ẩn)', '({#1} columns hidden)'],
  ['Đổi màu bước {#1}', 'Change color of step {#1}'],
  ['Màu của bước {#1}', 'Color of step {#1}'],
  ['{0} gốc · {1} con', '{0} root · {1} sub'],
  ['{0} dự án · {1} mẫu', '{0} projects · {1} samples'],
  ['{#0} dự án · A4', '{#0} projects · A4'],
  ['{0} công cụ hóa học', '{0} chemistry tools'],
  ['{0} biểu đồ', '{0} charts'],
  ['{0} phút trước', '{0} min ago'],
  ['{0} giờ trước', '{0} h ago'],
  ['{0} mẫu thử chưa có hiệu suất', '{0} samples without a yield'],
  ['{#1} tệp', '{#1} files'],
  ['Tối đa {#1} tệp cho mỗi kết quả', 'At most {#1} files per result'],
  ['Cập nhật {0}', 'Updated {0}'],
  [
    'Có {0} dự án con. Bạn vẫn có thể thêm mẫu tại đây.',
    'Has {0} sub-projects. You can still add samples here.',
  ],
  [
    'Toàn bộ mẫu và {0} dự án con trong dự án này sẽ bị xóa. Không thể hoàn tác.',
    'All samples and {0} sub-projects in this project will be deleted. This cannot be undone.',
  ],
  [
    'Toàn bộ mẫu trong dự án này sẽ bị xóa. Không thể hoàn tác.',
    'All samples in this project will be deleted. This cannot be undone.',
  ],
  ['Tạo dự án con {t0}', 'Created sub-project {t0}'],
  ['Tạo dự án {t0}', 'Created project {t0}'],
  ['Thêm mẫu {0} vào {t1}', 'Added sample {0} to {t1}'],
  ['Tải 1 tệp cho mẫu {0}', 'Uploaded 1 file for sample {0}'],
  ['Tải {0} tệp cho mẫu {1}', 'Uploaded {0} files for sample {1}'],
  ['Đánh dấu hoàn thành {t0}', 'Marked {t0} as completed'],
  ['Mở lại {t0}', 'Reopened {t0}'],
  ['Xóa biểu đồ “{t0}”', 'Delete chart “{t0}”'],
  ['Xóa biểu đồ “{t0}”?', 'Delete chart “{t0}”?'],
  ['Xóa “{t0}”', 'Delete “{t0}”'],
  ['Xóa “{t0}”?', 'Delete “{t0}”?'],
  ['Đã xóa biểu đồ “{0}”', 'Chart “{0}” deleted'],
  ['Đã xóa dự án “{0}”', 'Project “{0}” deleted'],
  ['Đã hoàn tác: {0}', 'Undone: {0}'],
  ['Đã làm lại: {0}', 'Redone: {0}'],
  ['Không thể hoàn tác: {0}', 'Cannot undo: {0}'],
  ['Upload thất bại: {0}', 'Upload failed: {0}'],
  ['Xuất từ MEMORY · Dữ liệu thuộc {t0}', 'Exported from MEMORY · Data belongs to {t0}'],
  ['Xuất {0}', 'Export {0}'],
  ['Nhà nghiên cứu · {0}', 'Researcher · {0}'],
  ['Mẫu {0}', 'Sample {0}'],
  ['Xem lịch sử mẫu {0}', 'View history for sample {0}'],
  ['Lịch sử chỉnh sửa mẫu {0}', 'Edit history of sample {0}'],
  ['Ngày thực hiện mẫu {0}', 'Run date of sample {0}'],
  ['Điều kiện · {0} / bước {1}', 'Conditions · {0} / step {1}'],
  ['Kết quả · {0} / bước {1}', 'Results · {0} / step {1}'],
  ['Hóa chất {0}', 'Chemical {0}'],
  ['+ Hóa chất {0}', '+ Chemical {0}'],
  ['Chuỗi {0}', 'Series {0}'],
  ['Nồng độ ({0})', 'Concentration ({0})'],
  ['Nồng độ {0} ({1})', 'Concentration of {0} ({1})'],
  ['Thời gian ({0})', 'Time ({0})'],
  ['Độ hấp thụ A ({0})', 'Absorbance A ({0})'],
  ['C đo ({0})', 'C measured ({0})'],
  ['Đường chuẩn {0}', 'Calibration curve {0}'],
  ['Chuẩn {0}', 'Standard {0}'],
  ['Động học bậc {0}', 'Order {0} kinetics'],
  ['Bậc {0}', 'Order {0}'],
  ['Tuần T-{0}', 'Week T-{0}'],
  ['{0} bước', '{0} steps'],
  ['Số {0} phân ly', 'Number of {0} dissociated'],
  ['nhập {t0}', 'enter {t0}'],
  ['Cần nhập: {0}', 'Required: {0}'],
  [
    'Dữ liệu phù hợp với bậc {0} hơn (R² cao hơn). Thử mẫu',
    'Data fits order {0} better (higher R²). Try the',
  ],
  ['Không nhận ra nguyên tố “{0}”.', 'Unrecognized element “{0}”.'],
  ['Không nhận ra nguyên tố "{0}".', 'Unrecognized element "{0}".'],
  [
    'Lấy {0} mL dung dịch gốc, thêm dung môi đến {1} mL (thêm ≈ {2} mL).',
    'Take {0} mL of stock solution and add solvent to {1} mL (add ≈ {2} mL).',
  ],
  ['{0} thành viên, {1} admin · {2}', '{0} members, {1} admins · {2}'],
  ['{0} thành viên', '{0} members'],
  ['MEMORY – {t0}', 'MEMORY – {t0}'],
  ['MEMORY · {t0}', 'MEMORY · {t0}'],
  ['{t0} | MEMORY', '{t0} | MEMORY'],
  ['Hết hạn {0}', 'Expires {0}'],
  ['Gói: {0}', 'Plan: {0}'],
  ['Quyền của bạn: {0}', 'Your permission: {0}'],
  ['Yêu cầu đang xử lý: {0}', 'Pending request: {0}'],
  ['Gửi liên kết này. Hết hạn sau {0} ngày:', 'Share this link. Expires in {0} days:'],
  // `{#0}` captures digits only, so user text ending in "mẫu" is never rewritten.
  ['{#0} mẫu', '{#0} samples'],
  ['{#0} ngày trước', '{#0} days ago'],
  ['{#0} dự án con', '{#0} sub-projects'],
  ['{#0}/{#1} xong', '{#0}/{#1} done'],
  ['{#0}/{#1} lần thử xong', '{#0}/{#1} trials done'],
  ['Đem mẫu sang ({#0})', 'Bring samples ({#0})'],
  ['Đem {0} vào bước này', 'Bring {0} to this step'],
  ['Thêm mẫu vào bước {#0}', 'Add sample to step {#0}'],
  ['Đã bỏ mẫu {0} khỏi bước {#1}', 'Removed sample {0} from step {#1}'],
  ['{#0} có số liệu', '{#0} with data'],
  ['Tên bước {#0}', 'Step name {#0}'],
  ['Kết quả phân tích ({#0})', 'Analysis results ({#0})'],
  ['Thêm kết quả phân tích', 'Add analysis result'],
  ['{#0} tệp', '{#0} files'],
  ['So sánh với {0} khác', 'Compare with other {0}'],
  ['Kết quả phân tích · {0} / bước {1}', 'Analysis results · {0} / step {1}'],
  ['Đã gỡ tệp {0}', 'Removed file {0}'],
  ['Không tải được {0} · tối đa 20 MB mỗi ảnh', 'Could not upload {0} · 20 MB maximum per image'],
  ['Không tải được {0}', 'Could not upload {0}'],
  ['Đã xóa kết quả {0}', 'Deleted result {0}'],
  ['Kết quả phân tích · {0} · {1}', 'Analysis results · {0} · {1}'],
  ['Kết quả phân tích · {0}', 'Analysis results · {0}'],
  ['Bước {#0}', 'Step {#0}'],
  ['Quá hạn {#0} ngày', 'Overdue {#0} days'],
  ['Chưa bắt đầu {#0}', 'Not started {#0}'],
  ['Đang làm {#0}', 'In progress {#0}'],
  ['Hoàn thành {#0}', 'Completed {#0}'],
  ['Quá hạn {#0}', 'Overdue {#0}'],
  ['Chưa bắt đầu {#0}/{#1}', 'Not started {#0}/{#1}'],
  ['Đang làm {#0}/{#1}', 'In progress {#0}/{#1}'],
  ['Hoàn thành {#0}/{#1}', 'Completed {#0}/{#1}'],
  ['Bỏ hoàn thành cả bước {#0} của {t1}', 'Undid completion of step {#0} in {t1}'],
  ['Hoàn thành cả bước {#0} của {t1}', 'Completed step {#0} in {t1}'],
  ['Còn {#0} ngày', '{#0} days left'],
  ['{#0} ngày', '{#0} days'],
  ['{0} ngày', '{0} days'],
  ['Dọn sạch ({#0})', 'Empty trash ({#0})'],
  ['+ {#0} việc nữa', '+ {#0} more'],
  ['Bước {#0} · {t1}', 'Step {#0} · {t1}'],
  ['Cách thực hiện bước {#0}', 'Instructions for step {#0}'],
  ['Xóa bước nhập {#0}', 'Delete imported step {#0}'],
  ['{t0} (bản sao)', '{t0} (copy)'],
  ['Kéo để đổi thứ tự bước {#0}', 'Drag to reorder step {#0}'],
  ['Xóa mẫu {0} (vào thùng rác)', 'Deleted sample {0} (moved to trash)'],
  ['Xóa quy trình {t0} (vào thùng rác)', 'Deleted procedure {t0} (moved to trash)'],
  ['Xóa sơ đồ {t0} (vào thùng rác)', 'Deleted flowchart {t0} (moved to trash)'],
  ['Hoàn thành bước {#0}', 'Complete step {#0}'],
  ['Nồng độ {t0}', 'Concentration of {t0}'],
  ['Sửa điều kiện: {t0}', 'Edit conditions: {t0}'],
  ['Sửa kết quả: {t0}', 'Edit results: {t0}'],
  ['Đặt hạn chót bước {#0}', 'Set deadline for step {#0}'],
  ['Đổi hạn chót bước {#0}', 'Change deadline for step {#0}'],
  ['Xem hạn chót bước {#0}', 'View deadline for step {#0}'],
  ['Đưa bước {#0} lên', 'Move step {#0} up'],
  ['Đưa bước {#0} xuống', 'Move step {#0} down'],
  ['Xóa bước {#0}', 'Delete step {#0}'],
  ['Xóa bước {#0}?', 'Delete step {#0}?'],
  ['{#0} lần thử', '{#0} trials'],
  ['hạn {0}', 'due {0}'],
  ['{0} · {1} / bước {#2}', '{0} · {1} / step {#2}'],
  ['{t0} (0 đến 1)', '{t0} (0 to 1)'],
  ['Khôi phục “{t0}”', 'Restore “{t0}”'],
  ['✓ {t0}', '✓ {t0}'],
  ['{0} · bước {#1}', '{0} · step {#1}'],
  // Generic joins last: they only change text whose parts are already known.
  ['{t0} · {t1}', '{t0} · {t1}'],
  ['{t0}, {t1}', '{t0}, {t1}'],
  ['{t0}: {1}', '{t0}: {1}'],
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type Pattern = { regex: RegExp; order: string[]; out: string };

function compilePattern(from: string, to: string): Pattern {
  const order: string[] = [];
  const source = from
    .split(/(\{[t#]?\d+\})/)
    .map((part) => {
      const token = /^\{([t#]?\d+)\}$/.exec(part);
      if (!token) return escapeRegExp(part);
      order.push(token[1]);
      return token[1].startsWith('#') ? '(\\d+)' : '(.+?)';
    })
    .join('');
  return { regex: new RegExp('^' + source + '$'), order, out: to };
}

const toEnPatterns = patternPairs.map(([vi, en]) => compilePattern(vi, en));
const toViPatterns = patternPairs.map(([vi, en]) => compilePattern(en, vi));

function applyPatterns(
  value: string,
  patterns: Pattern[],
  dict: Record<string, string>,
): string | undefined {
  for (const pattern of patterns) {
    const match = pattern.regex.exec(value);
    if (!match) continue;
    const captured: Record<string, string> = {};
    pattern.order.forEach((name, index) => {
      const raw = match[index + 1];
      captured[name.replace(/^[t#]/, '')] =
        name.startsWith('t') && !kept.has(raw)
          ? (lookup(raw, dict) ?? applyPatterns(raw, patterns, dict) ?? raw)
          : raw;
    });
    return pattern.out.replace(/\{[t#]?(\d+)\}/g, (_all, n: string) => captured[n] ?? '');
  }
  return undefined;
}

// Exact lookup, also trying a capitalised form so lower-cased labels still translate.
function lookup(value: string, dict: Record<string, string>): string | undefined {
  if (dict[value] !== undefined) return dict[value];
  const capital = value.charAt(0).toUpperCase() + value.slice(1);
  const hit = capital !== value ? dict[capital] : undefined;
  return hit === undefined ? undefined : hit.charAt(0).toLowerCase() + hit.slice(1);
}

function replacementOf(text: string): string | undefined {
  const english = currentLanguage === 'en';
  const dict = english ? translations : enToVi;
  return lookup(text, dict) ?? applyPatterns(text, english ? toEnPatterns : toViPatterns, dict);
}

/** `element` is the page element that holds the text; without it, text typed in a custom field is always kept. */
function translated(value: string, element?: Element | null): string {
  const trimmed = value.trim();
  if (!trimmed || (kept.has(trimmed) && !(element && marked.has(trimmed)))) return value;
  if (!found.has(trimmed)) found.set(trimmed, replacementOf(trimmed));
  const replacement = found.get(trimmed);
  // Last, because it walks up the page: only a text about to change needs it.
  if (replacement === undefined || element?.closest('[translate="no"]')) return value;
  return value.replace(trimmed, () => replacement);
}

export function locale(): string {
  return currentLanguage === 'en' ? 'en-GB' : 'vi-VN';
}

export function translateText(value: string): string {
  return withUserText(() => translated(value));
}

const TRANSLATED_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'data-label', 'alt'];

function translateTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE && root.nodeValue) {
    root.nodeValue = translated(root.nodeValue, root.parentElement);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue || '';
    const result = translated(value, node.parentElement);
    if (result !== value) node.nodeValue = result;
  }
  // translate="no" on an element covers its text and value; its own hints and labels are interface text.
  const translateAttributes = (element: Element) => {
    for (const attr of TRANSLATED_ATTRIBUTES) {
      const value = element.getAttribute(attr);
      const result = value && translated(value, element.parentElement);
      // Writing the same text back would make the observer run again for every label on the page.
      if (result && result !== value) element.setAttribute(attr, result);
    }
  };
  // The text of a field is its `value`, not a text node. Skip the field being typed in and password-like types.
  const TEXT_FIELDS = new Set(['text', 'search', '']);
  const translateField = (element: Element) => {
    if (!(element instanceof HTMLInputElement) || element === document.activeElement) return;
    if (!TEXT_FIELDS.has(element.type) || !element.value) return;
    const result = translated(element.value, element);
    if (result !== element.value) element.value = result;
  };
  if (root instanceof Element) {
    translateAttributes(root);
    translateField(root);
  }
  const elements = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  while ((node = elements.nextNode())) {
    if (node instanceof Element) {
      translateAttributes(node);
      translateField(node);
    }
  }
}

const STORAGE_KEY = 'memory.lang';

/** The language chosen in this browser, else the one the page is written in (`<html lang>`). */
export function storedLanguage(): Language {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage may be blocked */
  }
  return (stored ?? document.documentElement.lang) === 'en' ? 'en' : 'vi';
}

/** `remember: false` shows a language without making it this browser's choice. */
export function setLanguage(language: Language, remember = true): void {
  currentLanguage = language === 'en' ? 'en' : 'vi';
  try {
    if (remember) localStorage.setItem(STORAGE_KEY, currentLanguage);
  } catch {
    /* storage may be blocked */
  }
  document.documentElement.lang = currentLanguage;
  withUserText(() => {
    document.title = translated(document.title);
    translateTree(document.body);
  });
}

export function language(): Language {
  return currentLanguage;
}

export function installTranslations(): void {
  const observer = new MutationObserver((records) =>
    withUserText(() => {
      for (const record of records) {
        if (record.type === 'characterData' && record.target.nodeValue) {
          const original = record.target.nodeValue;
          const result = translated(original, record.target.parentElement);
          if (result !== original) record.target.nodeValue = result;
        }
        if (record.type === 'attributes' && record.target instanceof Element) {
          const name = record.attributeName!;
          const value = record.target.getAttribute(name);
          const result = value && translated(value, record.target.parentElement);
          if (result && result !== value) record.target.setAttribute(name, result);
        }
        record.addedNodes.forEach((node) => translateTree(node));
      }
    }),
  );
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    // A title set after the page is drawn (theme button, save badge) is translated too.
    attributeFilter: TRANSLATED_ATTRIBUTES,
  });
  withUserText(() => translateTree(document.body));
}
import '../ui/cookie-banner';
