# AGENTS.md — NMC Link Manager

Tài liệu này là chỉ dẫn bắt buộc cho Codex khi làm việc trong repository `NMCDesignapp/nmc-link-manager`.

## 1. Bắt đầu mỗi phiên làm việc

Trước khi sửa mã:

1. Đọc `docs/CODEX_HANDOFF.md` và `docs/CODEX_OPERATIONS.md`.
2. Chạy `git status`, xác định branch hiện tại và kiểm tra thay đổi chưa commit.
3. Đọc đúng file đang điều khiển tính năng; không suy đoán từ README cũ.
4. Xác định thay đổi có ảnh hưởng ứng dụng Render, module KPI /kpi, Data Hub hay dữ liệu production hay không.
5. Với yêu cầu giao diện, giữ nguyên logic dữ liệu trừ khi người dùng yêu cầu thay đổi logic.

Trao đổi với người dùng bằng tiếng Việt, trực tiếp, nêu rõ phần đã sửa, phần đã kiểm tra và điều chưa thể xác minh.

## 2. Vai trò của các bản triển khai

- Repository: `NMCDesignapp/nmc-link-manager`.
- Ứng dụng production duy nhất: `https://nmc-link-manager-wcxi.onrender.com`.
- Render Web Service: `nmc-link-manager`, branch `main`, root directory repository, Dockerfile `./Dockerfile`.
- Render tự deploy khi có commit mới trên `main`.
- Runtime production là Next.js app ở root repository: `src/app`, `src/lib`, `src/components`, `public`, `prisma`.
- KPI là một phần của cùng ứng dụng tại `/kpi`; không có KPI standalone.
- Không tạo, duy trì hoặc triển khai bản Vercel, Cloudflare Workers hay Netlify cho dự án này.
- Không xóa hoặc thay đổi Render service, database production, biến môi trường hay URL nếu chưa có yêu cầu riêng.

Khi người dùng nói “chỉnh KPI”, chỉ sửa nguồn trong `src/app/kpi` và các component/lib dùng chung của ứng dụng root. Không đồng bộ sang một project KPI riêng.

## 3. Nguồn dữ liệu và database

Production dùng Supabase PostgreSQL thông qua biến `POSTGRES_PRISMA_URL`. `DATABASE_URL` và `DIRECT_URL` chỉ là fallback. Không mặc định production đang dùng Neon dù README cũ hoặc một số comment còn nhắc Neon.

File chuẩn: `src/lib/db.ts`.

Luồng dữ liệu chính:

```text
Excel trên máy quản trị
  -> NMC Data Hub chạy local
  -> API ghi của Main App
  -> Supabase PostgreSQL
  -> API đọc / AppDataContext
  -> ứng dụng Render
```

Google Sheets là nguồn thay thế, không phải nguồn chạy song song. Nguồn tự động hiện được điều khiển bởi Setting `nmc-sync-source` với hai giá trị:

- `data-hub`
- `google`

File chuẩn: `src/lib/sync-source.ts`.

Không tạo cơ chế cho Data Hub và Google cùng ghi một tập dữ liệu. API ghi phải kiểm tra đúng nguồn được chọn.

## 4. NMC Data Hub

Data Hub nằm trong `data-hub/` nhưng chạy trên máy quản trị. Nó:

- đọc Excel/CSV;
- tính checksum;
- chỉ gửi nguồn thay đổi;
- gửi heartbeat và kết quả đồng bộ;
- dừng ghi khi Google đang là nguồn được chọn;
- dùng header token `x-nmc-data-hub-token`.

Các nguồn mẫu trong `data-hub/data-hub.config.example.json`:

- doanh số tháng hiện tại từ `NEW_BC02.xlsx` qua phép biến đổi `bc02-sheet4`;
- doanh số lịch sử từ `NEW_KPI04_<năm>.xlsx`, phân tháng theo Ngày phát hành từ tháng 1 đến tháng liền trước tháng hiện tại;
- cấu trúc TVV, DS TN, DS TTN, thành viên CLB, TTN tuyển ngang từ workbook cấu trúc;
- Sao Việt cá nhân, TN KTM, TN tuyển dụng từ workbook Sao Việt.

Không commit:

- `data-hub.config.json` thật;
- `.nmc-data-hub-state.json`;
- token;
- file Excel khách hàng;
- đường dẫn máy cá nhân nếu không cần thiết.

Repository này là public. Tuyệt đối không đưa secret, connection string, dữ liệu khách hàng, số hợp đồng, số điện thoại hoặc thông tin nhận dạng cá nhân vào commit, issue, PR hay tài liệu.

## 5. Cơ chế làm mới giao diện

`src/lib/app-data-context.tsx` là bộ tải dữ liệu toàn cục:

- cache session khoảng 60 giây;
- tự tải lại dữ liệu nền mỗi 60 giây khi tab đang hiển thị;
- làm mới khi focus/visibility thay đổi;
- Setting mở/khóa đăng ký mục tiêu được kiểm tra nhẹ mỗi 4 giây;
- nếu `nmc-sync-source=google`, AppDataContext có thể gọi đồng bộ Sao Việt Google trước khi đọc DB;
- doanh số không được fallback về Google khi đã chuyển sang Data Hub.

Phân biệt rõ:

- “giao diện tự làm mới từ DB” không đồng nghĩa “file Excel đang tự đồng bộ lên DB”;
- việc đồng bộ Excel cần Data Hub local đang chạy, được cấu hình đúng và gửi heartbeat.

## 6. Quy tắc thay đổi dữ liệu

Trước mọi thao tác có thể xóa/thay thế dữ liệu production:

1. Đọc route API thực tế.
2. Xác nhận nguồn đang active.
3. Kiểm tra dữ liệu đầu vào không rỗng và không lỗi header.
4. Hiểu phạm vi xóa: tháng hiện tại, các tháng lịch sử hay toàn bộ collection.
5. Không chạy lệnh phá hủy chỉ để “thử”.
6. Không thay đổi schema production nếu chưa có kế hoạch migration và rollback.

Data Hub dùng kiểu mirror/replace cho nhiều nguồn. Không chuyển thành cộng dồn nếu chưa hiểu nghiệp vụ.

## 7. Yêu cầu nghiệp vụ quan trọng

### KPI

- KPI là module của ứng dụng Render duy nhất tại đường dẫn `/kpi`; không có ứng dụng KPI standalone.
- Giao diện và logic KPI nằm trong `src/app/kpi` cùng các component/lib dùng chung.
- Mobile phải ưu tiên bố cục cố định, không tràn ngang, không che nội dung.
- Phần tiêu đề + chọn kỳ + băng thông báo trên màn hình chính mobile hiện được ghim khi cuộn.
- Nền băng thông báo hiện dùng vàng rõ hơn; không làm nhạt lại nếu không có yêu cầu mới.
- Khi sửa responsive, kiểm tra desktop và mobile; không dùng thay đổi toàn cục để chữa riêng mobile.

### Thi đua

- Với chương trình `pass_count_contracts` chọn đối tượng nhận thưởng là TTN, "TVV của TTN" là TVV có `maTVVTuyendung` trong Cấu trúc trùng đúng mã TTN; không dùng nhóm kinh doanh/`maBanNhom` và không ghép TTN theo tên nhóm. Từng TVV chỉ đạt khi đủ số HĐ riêng biệt và mỗi HĐ đồng thời đạt ngưỡng IP + AFYP đã cấu hình. Kết quả trực tiếp, chương trình lưu và Excel phải dùng cùng phép ánh xạ này.

- Bảng mục tiêu Excel: Nhóm/Mã số/Họ tên/Mục tiêu đăng ký là bốn cột bắt buộc; STT/Chức vụ không bắt buộc, Phân loại tùy chọn (thiếu cột thì mặc định 1). Không hiện Chức vụ. FYP lũy kế đến 30/09/2026 = Sao Việt toàn chặng ca-nhan theo mã TVV (mã TN khi bảng nhóm) trừ IP doanh số thường tháng 10/2026 của cùng cá nhân, theo tháng nguồn Tamthu/Doanhso ưu tiên ngày PH rồi ngày HL, không dùng HĐ tồn hoặc bộ lọc thi đua. Nguồn thiếu/trùng mã phải hiện chưa có dữ liệu, không gán 0; giữ nguyên hiệu số âm để đối chiếu.

- Thi đua mục tiêu đăng ký Excel dùng payload participants kind registered-target-v1; giữ tương thích mảng mã cũ. TVV cộng theo mã TVV, Nhóm cộng theo mã nhóm (maNhom; fallback Cấu trúc khi trống), không ghép theo tên. Mã nhóm chỉ dùng tính toán; bảng preview/kết quả/Excel hiển thị mã/họ tên/chức vụ TN từ Cấu trúc, không dùng mã nhóm thay mã TN. Excel có cột Phân loại 1/2/3, mỗi loại có bộ mức thưởng độc lập; kết quả chỉ phân biệt bằng màu nền cả dòng, không hiện cột Phân loại trong app/Excel kết quả. Mục tiêu/thực hiện/thưởng bằng đồng; so tỷ lệ chưa làm tròn, chọn mức thưởng cao nhất đạt. Dùng chung component kết quả Main/saved/KPI.

- Mỗi mã TVV chỉ tính tối đa 1 lượt hoạt động trong toàn kỳ xét của chương trình, kể cả HĐ tồn và hai giai đoạn. HĐ đủ chuẩn sớm nhất nhận lượt; chuẩn hóa mã trim/uppercase, không đếm mã rỗng. IP/AFYP vẫn cộng các HĐ hợp lệ.

- Kết quả phải có toàn bộ TVV đủ điều kiện, kể cả chưa có doanh số/0 doanh số, trừ khi bật “ẩn TVV chưa đạt”.
- TVV PA có kết quả 0 phải xếp sau TVV không phải PA có kết quả 0.
- Mã cấu trúc PA thực tế đã có trường hợp `U104101014`; đừng suy đoán PA chỉ từ nhãn hiển thị.
- Logic hiện tại nằm chủ yếu trong `src/app/thi-dua-chau/page.tsx`, `src/lib/contest-calculator.ts` và `src/components/saved-contest-inline.tsx`.

### Quay số và sự kiện

Khi chạm vào module quay số/danh sách sự kiện:

- vòng quay phải dừng đúng tâm tên người thắng, không dừng giữa hai tên;
- chuyển động phải mượt, tăng tốc/giảm tốc tự nhiên;
- giao diện ở zoom 100% phải căn giữa;
- danh sách cuộn tự động không giật;
- không tạo hành vi khiến người xem nghi ngờ kết quả được sắp đặt;
- remote phải cập nhật tức thời;
- thay đổi export Excel phải giữ đúng mẫu nghiệp vụ.

### Dữ liệu và trạng thái nguồn

Người dùng cần biết rõ dữ liệu đến từ đâu và có tự động hay không. Khi báo trạng thái:

- không khẳng định Data Hub local đang chạy nếu chưa có heartbeat hoặc bằng chứng trên máy;
- nêu rõ timestamp và nguồn kiểm tra;
- trạng thái DB mới không chứng minh file Excel local đang được theo dõi;
- thay đổi file trên máy không có tác dụng nếu Data Hub không chạy hoặc nguồn Google đang active.

## 8. Quy trình sửa mã

Quy trình production duy nhất:

```text
main mới nhất
  -> feature branch
  -> thay đổi tối thiểu
  -> lint/build/test
  -> xem diff
  -> PR
  -> merge main
  -> Render tự deploy
  -> xác minh https://nmc-link-manager-wcxi.onrender.com
```

Không force-push `main`. Không ghi đè thay đổi chưa rõ nguồn gốc. Không sửa file generated/build artifact nếu source tương ứng tồn tại.

Lệnh kiểm tra cơ bản:

```bash
npm ci
npm run lint
npm run build
```

Dockerfile production ở root dùng Node 22, build bằng `npm run build`, sau đó chạy Next standalone bằng `node server.js`. Mọi thay đổi phải tương thích Dockerfile này. Không chạy lệnh deploy Vercel/Cloudflare/Netlify.

### Xác thực API (proxy.ts + src/lib/api-write-guard.ts)

Mọi request tới `/api/*` đi qua `proxy.ts` (middleware Next 16 chạy trên Node runtime; `middleware.ts` cũ sẽ bị đóng gói cho Edge và không đọc được biến môi trường lúc chạy) với thứ tự:

- GET/HEAD/OPTIONS công khai cho người xem, trừ nhóm chỉ admin được đọc: `/api/admin/*` (không gồm `/api/admin/session`), `/api/import-csv`, `/api/proxy`.
- Cookie phiên quản trị `nmc_contest_admin` (do `/api/admin/session` cấp) mở mọi route. Đây là cách KPI lưu Kế hoạch khung (`/api/kpi-target-registrations`) sau khi người dùng nhập mật khẩu.
- Token Data Hub (`x-nmc-data-hub-token`) chỉ được chấp nhận trên `/api/sync`, `/api/structure/sync`, `/api/saoviet-data/sync`, `/api/tamthu-detail`, `/api/data-hub/*`, `/api/sync-source`.
- Nhóm ghi dùng chung chỉ cần cùng origin: `/api/calendar`, `/api/saoviet-data/sync(-all)` (AppDataContext khi nguồn Google), `/api/contests` (trang Thi đua lưu chương trình; dấu duyệt vẫn do admin kiểm tra).
- Còn lại trả 401 `Cần đăng nhập quản trị`; thiếu/cross-origin trả 403.

Khi thêm route ghi mới, mặc định route đó cần phiên quản trị; chỉ đưa vào danh sách dùng chung trong `api-write-guard.ts` khi người xem thường thật sự phải ghi. Kiểm tra bằng `npm run test:api-guard`.

## 9. Khi tài liệu và mã không khớp

Thứ tự tin cậy:

1. Mã trên branch/commit đang làm việc.
2. Schema và route API hiện tại.
3. `docs/CODEX_HANDOFF.md`.
4. `data-hub/README.md`.
5. README gốc và comment lịch sử.

Nếu thấy mâu thuẫn, không tự “sửa cho hợp lý”. Ghi lại mâu thuẫn, kiểm tra runtime/production rồi cập nhật tài liệu cùng commit.

## 10. Hoàn tất một nhiệm vụ

Báo cáo phải có:

- file đã sửa;
- logic đã thay đổi;
- lệnh kiểm tra đã chạy và kết quả;
- Main App/KPI tách có bị ảnh hưởng không;
- deployment nào đã xác minh;
- điều gì chưa thể xác minh trên máy local hoặc production.

Không nói đã deploy, đã đồng bộ, đã active hoặc đã sửa dữ liệu nếu chưa có bằng chứng trực tiếp.

### HĐ tồn tháng trước (bổ sung 2026-10-20)

- Doanh số tháng hiện tại = BC02 sheet 4; lịch sử = KPI04 phân tuyệt đối theo Ngày phát hành, không phân lại theo tháng Ngày hiệu lực. Ví dụ HĐ hiệu lực 12/2025 nhưng phát hành 01/2026 vẫn thuộc doanh số 01/2026.
- Tổng Công ty của mỗi kỳ phải cộng đủ mọi HĐ thuộc kỳ, kể cả HĐ chưa ánh xạ được AD. AD chỉ dùng phân bổ doanh số xuống từng AD; AD trống không được làm giảm tổng Công ty.
- KPI04 chỉ nhận HĐ có IP > 0. Nguồn riêng HĐ tồn tháng trước tiếp tục lọc Ngày phát hành trong tháng hiện tại và Ngày hiệu lực đúng tháng T-1; không đối chiếu loại theo BC02. Lưu snapshot theo tháng trong Setting nmc-carryover-contracts:YYYY-MM. Không ghi vào Contract/MonthlyRevenue hoặc cộng vào KPI/doanh thu/chính sách CLB.
- Với lịch sử phát hành từ tháng 1 đến tháng 10/2026, `Doanhso.xlsx` chỉ là bảng tham chiếu AD dự phòng theo đúng Số hợp đồng khi KPI04/APM01/Cautruc chưa có AD. Không lấy hợp đồng, IP, AFYP, tháng hoặc mã tuyển dụng từ Doanhso. HĐ KPI04 có IP <= 0 vẫn bị loại trước khi tính lại lượt. Từ lịch sử tháng 11/2026 trở đi không tự lấy AD từ Doanhso; thiếu AD để trống chờ người dùng chỉ định.
- Chỉ dùng HĐ tồn tại trang Thi đua và chương trình lưu khi có issueDate hoặc issueEndDate. Vẫn lọc ngày HL, ngày PH, đối tượng và các điều kiện khác; không suy diễn ngày PH. HĐ trùng Số HĐ giữa hai nguồn chỉ tính một lần sau lọc; nhận cả SO_HD_GOC.
- Data Hub tự thêm nguồn revenue-carryover từ cấu hình revenue-history KPI04 và tự đổi tháng theo Bangkok. Cloud deploy không cập nhật process Data Hub trên Windows.
- APM01 là nguồn tự bổ sung Ban/Nhóm mới cho Cấu trúc và Kế hoạch: lấy Mã Ban/Nhóm, Tên nhóm và Mã AD ở cuối cột O (ADO) của Kênh Đại lý. Chỉ thêm khi Mã AD đã tồn tại trong Cấu trúc; AD lạ hoặc mapping mâu thuẫn ngay trong APM01 phải dừng an toàn. Không xóa nhóm cũ, không ghi đè mapping nhóm đã có; chênh lệch với mapping cũ chỉ ghi nhận để đối chiếu. Không suy đoán nhóm đối tác/Banca.
