# Sửa chỉ mục Cấu trúc và xác nhận kế hoạch

## Bằng chứng lỗi và nguyên nhân

Production ngày 01-01-2027 có POST `/api/structure/phong` trả 409; Prisma báo unique constraint trên riêng `maPhong`. Mã ứng dụng đã dùng `year_maPhong` nhưng DB vẫn chặn cùng mã giữa hai năm.

Migration tạo Cấu trúc cũ dùng `CREATE UNIQUE INDEX`. Migration tách năm 18-12-2026 chỉ dùng `DROP CONSTRAINT`, không xóa được standalone index. Do đó deploy code không đủ để sửa dữ liệu/schema đang chạy. Cần kiểm tra catalog thật; không khẳng định trạng thái `_prisma_migrations` khi chưa đọc được DB.

## Migration sửa có phạm vi

File: `prisma/migrations/20270101030000_drop_legacy_structure_code_indexes/migration.sql`.

- Chỉ bốn bảng Phong, AD, BanNhom, TVVStruct.
- Tạo/bảo đảm chỉ mục duy nhất `(year, mã)` **trước** khi bỏ chỉ mục/constraint mã đơn.
- Xử lý cả hai trường hợp constraint và standalone index.
- Transaction nguyên khối, lock timeout 5 giây; nếu dữ liệu không hợp lệ hoặc không lấy được lock thì rollback.
- Không INSERT/UPDATE/DELETE dữ liệu, không đổi cột `year`, không xóa mã năm 2026, không đổi mã để né xung đột.
- Kiểm thử PostgreSQL cục bộ bằng PGlite: giữ nguyên hàng 2026; tạo cùng mã năm 2027 thành công; trùng mã trong cùng năm vẫn bị chặn; chạy lặp an toàn; dữ liệu trùng theo năm khiến migration dừng và giữ bảo vệ cũ.

## Trình tự cho người vận hành database

Phiên Agent chưa có kết nối DB được hỗ trợ để chạy thao tác này. Không lấy credential production ra chat/sandbox, không chạy DDL trong GET/POST của người xem, không tự chạy migration trong build Vercel.

1. Xác nhận đúng database hiện hành của ứng dụng, sao lưu và xác minh khả năng khôi phục. Kiểm tra số lượng từng bảng theo năm; lưu baseline 2026. Không coi một commit backup cũ là bằng chứng backup đủ/đúng nguồn.
2. Kiểm tra catalog và dữ liệu chỉ đọc:

```sql
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename IN ('Phong','AD','BanNhom','TVVStruct')
ORDER BY tablename, indexname;
SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid IN ('"Phong"'::regclass,'"AD"'::regclass,'"BanNhom"'::regclass,'"TVVStruct"'::regclass);
SELECT year, count(*) FROM "Phong" GROUP BY year;
SELECT year, count(*) FROM "AD" GROUP BY year;
SELECT year, count(*) FROM "BanNhom" GROUP BY year;
SELECT year, count(*) FROM "TVVStruct" GROUP BY year;
```

3. Người có quyền DB chạy file SQL sửa trong cửa sổ bảo trì phù hợp. Nếu dùng Prisma migrations, kiểm tra lịch sử migration đang áp dụng trước, không đánh dấu migration thành công thủ công khi chưa kiểm tra schema. Không sửa/xóa migration cũ đã áp dụng.
4. Kiểm tra lại chỉ mục: không còn các unique index riêng mã của bốn bảng; vẫn có `(year,mã)`. Đối chiếu số lượng và dữ liệu năm 2026 không đổi.
5. Đăng nhập admin app, chọn năm 2027 và tạo dữ liệu người dùng thực sự yêu cầu; đối chiếu read-back năm 2027 và bản 2026. Không tạo dữ liệu rác trên production chỉ để thử.

Rollback: transaction thất bại tự không công bố thay đổi. Sau khi đã tạo cùng mã ở hai năm, **không** tạo lại index mã đơn như rollback mù; index đó không còn hợp lệ. Giữ composite uniqueness và lập kế hoạch khôi phục từ backup nếu cần.

## Thay đổi giao diện/API

- Form thêm Phòng/AD/Nhóm/TVV hiển thị lỗi inline, giữ nội dung khi thất bại, có trạng thái Đang lưu, chống bấm lặp. Chỉ đóng form sau response thành công.
- API Phòng/AD/Nhóm phân biệt P2002 trên mã đơn (503, cần migration) với trùng mã hợp lệ trong cùng năm (409). Không âm thầm thay mã, không tự sửa DB từ request.
- Cài đặt KH chuyển từ PUT mỗi phím sang bản nháp và nút **Xác nhận lưu kế hoạch**: gửi các ô của đúng năm trong một request `/api/settings` (endpoint hiện có transaction). Chỉ báo thành công sau response OK; lỗi giữ nháp. Đổi năm có cảnh báo bỏ nháp; khóa đổi năm khi đang ghi.
- Năm 2027 trở đi có lựa chọn AFYP / **Lượt HĐ (5tr)** trong mục Kế hoạch. Lượt là số nguyên không âm, nhập 12 tháng/AD và tổng năm/Nhóm; tổng Phòng/Công ty tự cộng. Key lượt `nmc-kh-luot-*` tách AFYP `nmc-kh-*`, thêm prefix `nmc-year-2027:` theo cơ chế năm hiện có. Không tự sao chép hay sửa kế hoạch 2026.
- Ô AFYP/lượt trong Cài đặt hệ thống đọc tổng từ mục Kế hoạch thay vì ghi vào key không được sử dụng. Chỉ tiêu HĐ chuẩn có thể xác nhận lưu riêng theo năm; ngưỡng tính HĐ chuẩn không đổi (12 triệu).
- Lượt thực tế và quy tắc nguồn không thay. Đây là thêm **kế hoạch mục tiêu**, không sửa thuật toán tính lượt.
- Tạm thu/Phát hành active nền xanh đặc sáng hơn, có quầng sáng nền nhẹ, không thêm ring/viền trạng thái; bàn phím vẫn có focus.

## Chưa thực hiện

Chưa chạy SQL trên production, chưa sao lưu database thật, chưa kiểm chứng form admin ở deployment bằng phiên đăng nhập thực. Preview trước thiếu database và không có tài khoản test admin được tài liệu hóa; không dùng thủ thuật vượt đăng nhập. Merge/deploy code không thay thế bước migration.

## Kết quả kiểm tra mã

- 20/20 test tập trung đạt: migration PostgreSQL cục bộ, rollback/idempotency, lỗi API theo loại ràng buộc, giữ form, chống bấm lặp, xác nhận lưu và tách key kế hoạch 2026/2027/AFYP/lượt.
- Toàn repository: 385 test, 367 đạt, 18 chưa đạt. Không coi bộ test tổng đã xanh.
- Lint các helper, API và test mới: không lỗi. Trang Quản lý còn 4 lỗi effect/13 cảnh báo, cùng vị trí mã lỗi gốc đã đối chiếu với main.
- Typecheck toàn repo: 50 lỗi, đối chiếu checkout main cũng 50 lỗi với cùng chữ ký chẩn đoán (bỏ qua số dòng thay đổi). Không tuyên bố typecheck đạt; không sửa tắt các lỗi nền.
- Build Vercel local đạt; build bỏ qua typecheck theo cấu hình hiện hữu của repository, không thay cấu hình đó để làm xanh.
- UI Cấu trúc/Cài đặt kế hoạch cần phiên admin ứng dụng; chưa có tài khoản test hoặc bypass được tài liệu hóa. Chưa kiểm chứng thao tác ghi dữ liệu trên Preview/production, không thử tạo bản ghi thật.
