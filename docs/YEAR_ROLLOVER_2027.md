# Chuyển năm 2026 → 2027: trạng thái và điều kiện thực hiện

## Kết luận kiểm tra mã

Chưa có bằng chứng thực thi chuyển năm trong database production hoặc trên máy Data Hub. Bản PR không đồng nghĩa production đã đổi. Không đọc/lưu dữ liệu khách hàng vào Git.

| Phần | Quan sát từ nguồn | Kết luận |
| --- | --- | --- |
| Năm nghiệp vụ | `business-year.ts` dùng Asia/Bangkok; ngày 01-01-2027 mặc định 2027 | Mặc định năm đã tự chuyển, chưa chứng minh dữ liệu 2027 đã tồn tại |
| KPI / Quản lý | API cấu trúc, hợp đồng và doanh số lọc `where: { year }`; UI gọi `?year=dataYear` | Có tách 2026/2027 ở các luồng này |
| Thi đua | Context tải bộ năm hiện tại; chương trình có mốc HL/PH riêng | Nguồn mặc định hiện là năm 2027, không tự biến chương trình cũ thành chương trình 2027 |
| Chính sách thường | Có `dataYear`; riêng `policyYear` và một số mốc dùng năm của máy tại lúc xem | Chưa đồng nhất tuyệt đối khi xem năm lịch sử |
| Chính sách khuyến khích | `cskk-2026.ts` cố định `const year = 2026`; có bảng tham chiếu thưởng quý 2026 và poster 2026 | Chưa có chính sách khuyến khích 2027 hoàn chỉnh; không tự đổi nhãn/năm rồi dùng lại quy định 2026 |
| CLB Sao Việt | API nhận năm/tháng xét, cửa sổ 3 tháng có thể đi qua 2026; nhiều truy vấn Cấu trúc thiếu `where.year` | Có nguy cơ trộn cấu trúc hai năm sau khi sao chép; không được tuyên bố đã lấy đúng toàn bộ dữ liệu 2027 |
| HĐ tồn trong context | `/api/quan-ly/all` chỉ đưa snapshot vào response khi `year === 2026` | HĐ tồn 2027 chưa được cung cấp bởi luồng này |
| Data Hub cấu trúc | Server resolve năm mặc định hiện tại, chỉ replace đúng `year`; kiểm tra AD của cùng năm | Bản 2026 không bị thay thế bởi sync 2027 trong endpoint này; nhưng cần bộ Phòng/AD/Nhóm năm 2027 trước khi nhập TVV |
| Data Hub cache | Trước sửa: skip dựa nội dung file, không có năm trong dấu nhận diện | File APM01 không đổi có thể bị skip khi qua năm |
| Nguồn file local | Installer/config mẫu vẫn nhắc KPI04_2026 và SaoViet2026 | Không thể suy ra config trên máy quản trị đã đổi sang file 2027 |
| Backup bot | Nhánh db-backups có commit 20261231_235604 | Chỉ xác nhận metadata commit; chưa xác minh dữ liệu bên trong, nguồn DB hoặc đầy đủ của backup Supabase hiện dùng |

## Sửa trong PR

Data Hub v2.6.1-20270101:
- Chụp năm đích cấu trúc theo Asia/Bangkok tại đầu mỗi lần import, gửi `year` tường minh.
- Bao gồm năm đích trong dấu nhận diện nội dung đối với cấu trúc có năm, để cùng một file vẫn được gửi lại khi chuyển 2026 → 2027.
- Chỉ ghi trạng thái đồng bộ khi server xác nhận đúng năm; giữ state cũ nếu server trả sai năm.
- Không gán năm hoặc nhân bản danh sách thành viên CLB vì bảng này dùng chung, không có scope năm.
- Đây không phải tính năng sao lưu file APM01 hoặc copy database. Deploy Vercel không cập nhật process Data Hub trên Windows.

Kiểm thử dùng workbook tổng hợp và fetch giả, không gọi production: ranh giới 16:59:59Z/17:00:00Z ngày 31-12-2026, resend 2027, skip lần tiếp theo cùng năm, server trả sai năm không lưu state, CLB dùng chung không bị nhân bản. Syntax và 5 test Data Hub chuyển năm/carryover/nguồn G đạt.

## Thứ tự an toàn cần làm trên môi trường có quyền

1. Giữ nguyên bảng ghi `year=2026`. Sao lưu database thật và file APM01/Cấu trúc cuối 2026 ra nơi riêng có kiểm soát truy cập; ghi timestamp và số lượng theo bảng/năm. Không dùng ngày commit của backup bot thay cho kiểm tra dữ liệu.
2. Đối chiếu số lượng và các mã duy nhất của TVV, TN, TTN, tuyển ngang, Phòng, AD, Ban/Nhóm năm 2026. Không tự gán dữ liệu trống thành bản sao hợp lệ.
3. Khởi tạo cấu trúc Phòng/AD/Ban-Nhóm 2027 từ bản 2026 đã đối chiếu nếu đó là bộ khung được chốt; chỉ ghi vào năm đích đang trống, không xóa/ghi đè một bộ 2027 đã có. Giữ ghi chú TVV theo năm và mọi khóa kế hoạch riêng.
4. Cập nhật source Data Hub trên máy quản trị bằng bản mới, kiểm tra config thật và các đường dẫn file 2027. Không đổi file năm 2026 thành tên 2027 nếu nội dung chưa đúng năm.
5. Chạy đồng bộ 2027 sau khi backup/khung đích xác minh xong; kiểm tra response `year=2027`, số dòng nhận, heartbeat/version, và số dòng năm 2026 không đổi.
6. Kiểm tra lại Chính sách / Thi đua / CLB bằng dữ liệu thật sau khi xử lý các điểm chưa tách năm ở bảng trên. CLB xét tháng 1/2027 vẫn có thể cần doanh số tháng 10–12/2026 theo quy tắc cửa sổ, không ép mọi dòng nguồn phải có năm 2027.

## Blocker trong phiên

Không có thao tác merge PR GitHub, không có kết nối database production hỗ trợ, không có filesystem/process của máy Data Hub. Vì vậy chưa merge main, chưa sao chép APM01 thật, chưa tạo/đếm/xác minh bản lưu 2026, chưa cập nhật process đang chạy và chưa xác nhận Active. Không lách bằng promote Preview hoặc lấy credential production ra sandbox.
