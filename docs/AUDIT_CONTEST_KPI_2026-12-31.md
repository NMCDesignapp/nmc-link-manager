# Rà soát Thi đua / KPI — 31-12-2026

## Phạm vi và kết luận

Đọc luồng root Main App: Data Hub/Google → API/DB → AppDataContext → Thi đua trực tiếp / chương trình lưu / kết quả / xuất Excel; KPI và lịch Kế hoạch khung. Chạy toàn bộ kiểm thử repository bằng dữ liệu tổng hợp. Không thay dữ liệu, schema, nguồn đồng bộ hoặc cấu hình production; không chạy Data Hub trên máy quản trị.

**Chưa thể kết luận mọi chức năng và kết quả thực tế đều đúng.** Các phát hiện bên dưới có trước bản sửa này. Những lỗi ngoài yêu cầu sửa được giữ nguyên để chủ ứng dụng quyết định, tránh tự đổi quy tắc kinh doanh.

## Các điểm chưa đáp ứng quy tắc / bất nhất có bằng chứng

### 1. HĐ tồn thiếu ngày phát hành vẫn có thể lọt vào thi đua đang còn hạn

- `src/lib/contest-calculator.ts`, `filterContractsByContest`: chương trình còn hạn tự thay ngày phát hành trống bằng ngày hiệu lực **trước** khi `selectContestSourceRows` kiểm tra nguồn HĐ tồn.
- Mâu thuẫn quy tắc HĐ tồn không suy diễn ngày PH trong `AGENTS.md`.
- Tái hiện tổng hợp: một HĐ tồn `carryoverMonth=2026-10`, HL `2026-09-20`, PH trống; chương trình HL từ `2026-09-01` đến `2099-12-31`, PH từ `2026-09-01`: kết quả trả **1 dòng**, PH thành `2026-09-20`.
- Tác động: có thể cộng IP/AFYP/lượt và thưởng khi chứng từ chưa có ngày PH thật. Chưa sửa trong đợt này.

### 2. Ngưỡng IP riêng của TVV90 hiển thị nhưng không được dùng để loại HĐ

- UI Thi đua hiển thị `tvv90MinIP`. Trong calculator, `isTVV90Agent` nhận `_minIP` nhưng chỉ kiểm tra tuổi nghề; `isQualifyingActivityContract` so cột tính lượt với ngưỡng lượt thường.
- Tái hiện: TVV bắt đầu tháng trước, giá trị tính lượt 5 triệu, đặt `tvv90MinIP=100 triệu`, ngưỡng lượt thường 5 triệu → vẫn **1 lượt**.
- Bất nhất giữa điều kiện hiển thị và phép tính. Chưa tự chọn lại quy tắc TVV90.

### 3. Dữ liệu context rỗng có thể để lại kết quả Thi đua cũ

- `src/app/thi-dua-chau/page.tsx`, effect đồng bộ AppDataContext: chỉ `setContracts` khi mảng mới có phần tử; DS TVV cũng chỉ cập nhật khi `.length` khác 0.
- Do đó một lần tải **thành công nhưng rỗng** không xóa state đã có. Nút tải lại trực tiếp có đường riêng có thể cập nhật mảng rỗng; đây không phải hành vi đồng nhất giữa các luồng.
- `src/lib/app-data-context.tsx` còn quy lỗi/timeout endpoint thành `null`, rồi một số nguồn thành `[]`. Cần phân biệt “tải lỗi” với “rỗng hợp lệ” trước khi sửa để không xóa kết quả đúng do lỗi mạng.
- Phát hiện qua mã; chưa xác nhận có người dùng production gặp ca này.

### 4. Chương trình khóa chưa dùng cùng nguồn dữ liệu ở mọi bề mặt

- Trang Thi đua `handleLoadContest` đọc `lockedSnapshot` và thay dữ liệu tính bằng snapshot.
- `SavedContestInline` đọc hợp đồng/cấu trúc trực tiếp từ AppDataContext; nơi gọi ở Quản lý chỉ truyền `contest`, không truyền bộ dữ liệu snapshot. Component không đọc `lockedSnapshot`.
- Vì vậy có khả năng xem cùng chương trình khóa ở hai bề mặt cho kết quả khác nhau sau khi dữ liệu live thay đổi. Đây là kết luận truy vết nguồn mã, chưa đối chiếu một chương trình thật.

## Những phần đã sửa theo yêu cầu

1. **Lượt hoạt động thường:** mặc định 5 triệu. Giá trị cấu hình cũ đúng 3 triệu được diễn giải thành 5 triệu qua helper chung, áp dụng live/saved, điều kiện bổ sung, NTD và API lưu. Ngưỡng tùy chỉnh khác được giữ. Cột nguồn `tinhLuot3tr` giữ tên tương thích, không thay bằng IP/AFYP hoặc cộng nhiều HĐ dưới ngưỡng. Một mã TVV tối đa một lượt trong toàn kỳ vẫn giữ nguyên.
2. **Lượt HĐ chuẩn:** giữ mặc định 12 triệu và mọi ngưỡng riêng đã cấu hình. Không đổi quy tắc HĐ chuẩn.
3. **Lịch độc lập:** `calendarYear` riêng với năm KPI; đổi năm lịch không sửa URL/bộ lọc doanh số. Tải, tạo mới, số ngày và thứ trong lịch dùng năm lịch. Chặn response năm/tháng cũ ghi đè khi chuyển lịch nhanh.
4. **Tám nút KPI:** sáu nút chức năng dùng sáu màu đặc riêng; hai nút Tiến độ khu vực / Kế hoạch khung dùng xanh trời / xanh ngọc sáng, chữ tối. Áp dụng cả desktop và mobile. Không nhập lại thay đổi bộ lọc từ PR #301 chưa merge.

**Lưu ý chương trình cũ/khóa:** việc diễn giải ngưỡng 3 → 5 thay đổi kết quả tính lại khi mở, không cập nhật hàng loạt DB hoặc chụp lại snapshot. Nếu cần giữ nguyên tuyệt đối thưởng lịch sử theo ngưỡng cũ, cần thống nhất thêm mốc hiệu lực / phiên bản quy tắc trước khi đưa bản sửa lên production.

## Phạm vi kiểm chứng đã thực hiện

| Nhóm | Kiểm chứng |
| --- | --- |
| Ngưỡng lượt | Dưới 5 triệu, đúng 5 triệu, chuẩn 12 triệu; không cộng hai HĐ 3 triệu thành một lượt; chuẩn hóa mã TVV và loại lượt trùng |
| Live / saved / điều kiện phụ | Cấu hình cũ, mặc định, ngưỡng riêng; tổng thưởng và tổng lượt của kết quả lưu; IP/AFYP vẫn cộng đủ |
| Ngày, kỳ, nguồn | Bộ test ngày HL/PH, hai giai đoạn, HĐ tồn riêng, khử trùng, nguồn doanh số, metadata và ánh xạ cấu trúc |
| Đối tượng | Bộ test TVV, TN/TTN/NTD, tuyển dụng, mục tiêu đăng ký, tuyển trực tiếp và điều kiện bổ sung |
| Thưởng và hiển thị | Bộ test loại thưởng, Top, thứ tự kết quả, Excel, tin truyền thông; xem các khoảng trống bên dưới |
| Lịch | Handler thực của nút năm; tạo lịch 2027 khi KPI 2026; tháng 2 năm nhuận; chặn response cũ |

### Kết quả lệnh kiểm tra

- Toàn bộ trước sửa: **346 test, 325 đạt, 21 lỗi**.
- Sau sửa và cập nhật fixture cho ngưỡng mới: **354 test, 333 đạt, 21 lỗi**. Không phát sinh tên ca lỗi mới so với baseline.
- Nhóm tập trung (ngưỡng, lịch, ma trận Excel, điều kiện phụ): **38/38 đạt**.
- ESLint các file TS/TSX thay đổi: **0 lỗi**, 7 cảnh báo KPI đã có trước.
- Lint toàn repository: **121 lỗi, 51 cảnh báo**, chưa đạt; không được coi build đạt là toàn bộ kiểm chứng đã đạt.
- `npm run build:vercel`: đạt. Preview sẽ ghi trong PR; không mặc định production đã nhận mã.

### 21 ca lỗi có trước, chưa được bỏ qua hay đổi kỳ vọng để làm xanh

- 4 test `carryover-sync`: harness thiếu dependency `@/lib/business-year`.
- 4 test `contest-option-audit`: harness thiếu `topEligibilityContractIPMin` / `useTopRanking`.
- 6 test KPI tính tổng / xuất Excel: harness thiếu `calYear`.
- 2 test xuất chi tiết TTN: harness tạo hàm đồng bộ chứa `await`.
- 1 test TVV90: kỳ vọng tuổi nghề dùng ngày thực tại lúc chạy; cần cố định thời gian để đánh giá lịch sử ổn định.
- 1 test schema số HĐ rỗng: schema hiện tại không khớp yêu cầu test `String? @unique`; cần xác minh cách nhập dòng không số HĐ và migration thực tế, không tự sửa DB.
- 3 test nhãn/tích hợp: ảnh truyền thông, nội dung tin, bảng chính sách quý không khớp kỳ vọng hiện có. Chưa có đủ bằng chứng kết luận từng ca là lỗi UI hay test đã lạc hậu.

## Trường hợp nghiệp vụ còn cần xác nhận

- Tuổi nghề TVVm/TVV90 hiện lấy **ngày đang xem**, không phải ngày cuối kỳ thi đua. Chương trình lịch sử/khóa có thể thay kết quả theo thời gian; chưa có yêu cầu rõ mốc tuổi nghề cần dùng.
- Ngưỡng 5 triệu có hồi tố toàn bộ chương trình cũ/khóa hay chỉ áp dụng từ mốc mới? Bản sửa hiện diễn giải ngưỡng cũ 3 triệu thành 5 triệu; không thay ngưỡng tùy chỉnh khác.
- Chưa đối chiếu dữ liệu khách hàng, file Excel thật, thưởng đã duyệt hoặc tình trạng Data Hub local. Các kiểm thử tổng hợp không bảo đảm toàn bộ kết quả production.
- Kiểm tra giao diện bằng trình duyệt Preview đang bị giới hạn quyền truy cập; không có xác minh trực quan hoặc ảnh chụp để khẳng định responsive đã đúng.
