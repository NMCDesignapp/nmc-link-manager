# Kiểm tra database đang dùng — quản trị, chỉ đọc

## Người dùng mở ở đâu sau khi bản cập nhật được triển khai

1. Mở app KPI trên địa chỉ đang dùng và đăng nhập quản trị như hiện tại.
2. Thanh quản trị dưới cùng có nút **Database** (nằm sau DataHub). Đây là nút quản trị riêng, không thay bố cục năm nút chức năng của KPI.
3. Bấm nút để xem nhà cung cấp **Supabase / Neon / PostgreSQL khác**, hostname không kèm cổng/mật khẩu và mã project Supabase nếu nhận diện được an toàn.
4. Có thể dùng cùng nút **Kiểm tra database** trong **Quản lý → Cài đặt hệ thống**.
5. Kết quả kiểm tra bốn bảng Phong, AD, BanNhom, TVVStruct: có bảng/cột year, có unique theo năm và còn unique mã đơn cũ hay không. Có thời điểm kiểm tra và nút Kiểm tra lại.

**Nút không sửa lỗi Cấu trúc tự động.** Nó xác định đúng database và schema trước khi quyết định backup/migration. Không cần người dùng gửi file env hoặc mật khẩu.

## Nguồn bằng chứng

Thông tin nhà cung cấp được lấy từ **resolvedUrl thực sự đã truyền cho Prisma của app**, không suy ra từ tên biến, tên tích hợp Vercel hoặc comment mã nguồn. Việc đọc schema đi qua chính Prisma hiện hữu đó và chỉ dùng SELECT catalog trong public.

Supabase pooler hostname thường chỉ xác định vùng. Chỉ trả mã project từ `db.<ref>.supabase.co` hoặc username `postgres.<ref>` khi ref khớp chính xác 20 chữ thường; không trả username nguyên bản. Nếu không nhận diện được thì báo Chưa xác định/mã project trống, không suy đoán.

Cấu hình được nhận diện không đồng nghĩa kết nối đã thành công: response tách `connection.configured` với `connected`. Lỗi kết nối/quyền catalog chỉ có thông báo chung, không trả raw Prisma error. Các trạng thái bảng chỉ có khi truy vấn catalog thành công.

## Quyền và bảo mật

- GET `/api/admin/database-diagnostics` kiểm tra phiên admin trực tiếp trước khi đọc cấu hình/query, ngoài lớp proxy admin-only sẵn có. Không chấp nhận token Data Hub hoặc cờ localStorage thay phiên server.
- Không trả URL đầy đủ, password, username, database path, query params, raw index SQL, connection string hoặc dòng dữ liệu nhân sự/khách hàng.
- Response `private, no-store, max-age=0`, `Vary: Cookie`, route force-dynamic.
- Hai câu SELECT catalog cố định, không lấy SQL/table input từ người gọi. Không có DDL, INSERT, UPDATE, DELETE, migration, backup hoặc sửa env trong endpoint.
- Nút chỉ gọi khi người dùng bấm, có khóa bấm lặp, giới hạn chờ UI và thông báo hết phiên. Không tự kiểm tra định kỳ trên mọi request trang chủ.
- Component client chỉ import kiểu dữ liệu từ module thuần, không import db hoặc env. Không đưa credentials vào bundle client.

## Kiểm tra và giới hạn

- Kiểm thử provider/ref an toàn, hostname giả mạo, chuỗi không hợp lệ, fallback không được chọn không làm sai báo cáo.
- API chưa đăng nhập không đọc cả metadata kết nối lẫn database; lỗi truy vấn không lộ secret trong exception; thiếu config không chạy query.
- PostgreSQL cục bộ PGlite thực thi hai query catalog với bảng legacy, composite unique, partial unique và bảng thiếu. Không đọc dữ liệu nghiệp vụ.
- Handler UI thật với hooks giả: chỉ request khi click, read-only/cache mode, lỗi hết phiên/thử lại và chống click lặp.
- 33/33 test tập trung (diagnostics + hồi quy loading/header/nav) đạt; lint file helper/API/button/nav/test thay đổi đạt. Build Vercel local đạt.
- Chưa có tài khoản test admin được tài liệu hóa để kiểm tra trực quan thao tác đăng nhập và nút trên Preview. Các Preview trước thiếu POSTGRES_PRISMA_URL. Không vượt auth hoặc sao chép production secret để thử.
- Chưa xác định provider/schema **thật** trước khi mã này chạy trong production có kết nối hiện hữu. Chưa sửa/chạy SQL trên database, chưa sao lưu/cố định dữ liệu 2026. Merge/deploy không tự chạy migration.
