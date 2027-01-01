# Chuẩn hóa giao diện KPI — phạm vi và nghiệm thu

## Đã triển khai trong mã

- Trang KPI chính giữ sáu màu đặc riêng cho Chi tiết nhóm, Chính sách khuyến khích, Chi tiết tạm thu, Chính sách, CLB Sao Việt, Thi đua. Tiến độ khu vực / Kế hoạch khung dùng màu sáng, đặc.
- Bộ ba nút Công ty (lọc kỳ, Tạm thu, Phát hành) cùng kích thước: mobile cao 26px, desktop 30px; viền 1px, khoảng cách gọn. Không đổi phép tính hoặc lựa chọn năm/kỳ.
- Header nhúng dùng font hệ thống, nền navy đặc, cùng focus bàn phím và xử lý tiêu đề dài.
- Sửa trực tiếp lớp CSS cuối `kpi-table-runtime-v27.css`, không thêm file CSS phiên bản chồng tiếp: font hệ thống, số có độ rộng ổn định, cỡ chữ 12px desktop / 11px mobile, cùng bo góc/focus và bề mặt cuộn. Giữ nguyên màu hạng, đạt/chưa đạt, giá trị âm, công thức thưởng và tiêu đề nhiều tầng.
- Các popup CLB riêng (gia nhập TVV/TN/TTN, hậu kiểm, duy trì TVV/TN/TTN, xét danh hiệu, Top IP) được gắn hook thiết kế chung. Dùng chiều cao động `dvh` để vừa viewport mobile; không chạy thuật toán phân loại bảng legacy vào bảng CLB riêng.
- Không thay nghiệp vụ của bốn phát hiện trong báo cáo `AUDIT_CONTEST_KPI_2026-12-31.md`. Người dùng đã xác nhận áp dụng ngưỡng 5 triệu cho Thi đua, không cần bảo toàn ngưỡng 3 triệu của chương trình cũ; HĐ chuẩn giữ nguyên.

## Danh mục đã truy vết từ mã

| Luồng | Cách xử lý trong đợt này | Chưa xác minh runtime |
| --- | --- | --- |
| KPI chính → 6 nút chức năng | Màu đặc riêng, điều hướng giữ nguyên | Thao tác thật desktop/mobile |
| KPI → Tiến độ khu vực / Kế hoạch khung | Màu sáng; năm lịch đã tách ở commit trước | Mở/đóng, cuộn, quay lại với dữ liệu thật |
| Chính sách / Thi đua / CLB trong `quan-ly?from=kpi` | Dùng lớp typography/bảng/header chung; giữ layout poster, bộ lọc và sticky cũ | Cuộn hai trục, header nhiều tầng, dropdown, export |
| Chính sách khuyến khích (CSKK) | Wrapper bảng hiện có đã nằm trong bộ CSS chung | Các mốc thưởng và layout thật |
| Popup CLB chuyên biệt | Hook chung cho cả 8 component; cùng font/cỡ chữ/chiều cao viewport/focus | Các bộ lọc, chuyển tháng, đóng/mở, tải Excel |
| Thi đua trực tiếp/kết quả lưu | Font bảng chung; không thay phép tính ở đợt UI | Kết quả thực tế và snapshot khóa |
| Chi tiết nhóm / tạm thu / lịch | Không đổi logic hoặc nguồn lấy dữ liệu | Chưa đủ điều kiện chạy đầy đủ |

**Không tuyên bố đã hoàn tất nghiệm thu tất cả trang/nút:** thay đổi CSS dùng chung không thay thế việc mở từng chương trình và đối chiếu dữ liệu thực tế. Chưa đo Core Web Vitals / FPS thiết bị thật.

## Hiệu suất có bằng chứng

`measureNaturalRows` trước đây gọi `getBoundingClientRect` cho mọi hàng rồi mới cắt còn 30 hàng mẫu. Nay chỉ duyệt tối đa 60 hàng ứng viên, lấy tối đa 30 hàng nhìn thấy, rồi đo mẫu đó. Trong fixture 10.000 hàng nhìn thấy: tối đa 60 lần đọc layout thay vì khoảng 10.030. Trường hợp pha hàng ẩn/hiện: tối đa 90. Không tính đây là số liệu tốc độ trang production.

Giữ một MutationObserver của runtime v27; không thêm observer hoặc thư viện. Giữ cơ chế bỏ qua bảng mirror, bỏ đo lại nếu chưa resize, và thử lại được khi bảng đang ẩn được mở ra. Tắt backdrop-filter dư thừa của nút mobile và thu hẹp transition của header.

Sửa test harness KPI để truyền các phụ thuộc hiện hữu `calYear`, chế độ tính, dữ liệu HĐ tồn và setting theo năm. Đây là sửa harness để chạy logic thật, không đổi kết quả kỳ vọng để bỏ qua lỗi. Nhờ đó ba test KPI reconciliation vốn lỗi `calYear is not defined` đã chạy được.

## Kiểm tra

- Syntax JS runtime và `scripts/check-kpi-table-runtime-v27.cjs`: đạt.
- CSS được parse bằng PostCSS: đạt.
- Kiểm thử mới: bảng 10.000 hàng, bảng ẩn/hiện, hàng ẩn xen kẽ, resize và mirror; thực thi đúng hàm từ runtime nguồn, không chép lại thuật toán.
- Build Vercel local: đạt; lần build sau khi thêm hook CLB ghi trong PR.
- Kết quả cuối: **359 test, 341 đạt, 18 lỗi**. Năm ca đo bảng và ba ca KPI reconciliation đều đạt.
- Toàn bộ kiểm thử trước hook CLB: 358 test, 339 đạt, 19 lỗi. Lần kế tiếp: 358 test, 340 đạt, 18 lỗi. Một test phiên admin từng thất bại ở lần đầu, lần kế tiếp đạt; mã xác thực không thay đổi và chưa xác định được nguyên nhân bất ổn, không che giấu kết quả này.
- Hai lỗi lint `set-state-in-effect` trong CLB Top IP / xét danh hiệu có sẵn trên commit trước sửa (đã chạy lint stdin từ Git để đối chiếu); không phát sinh từ hook giao diện. Lint layout còn 28 cảnh báo link CSS có sẵn.

## Blocker nghiệm thu và kích hoạt

Đã mở được Preview bằng công cụ trình duyệt sau khi cấp quyền deployment. Tuy nhiên trang dừng ở loader. Log Preview xác nhận `POSTGRES_PRISMA_URL` rỗng (`You must provide a nonempty URL`), nên API không tải được dữ liệu. Cần người quản lý cấu hình **database thử nghiệm** cho môi trường Preview rồi redeploy. Không tự sao chép credential production hoặc đổi bảo vệ dự án.

Trình duyệt cũng thiếu font cho một số ký tự tiếng Việt trong ảnh loader; phần chữ đó chưa được kiểm chứng trực quan. Không sửa dữ liệu hoặc ngầm coi đây là lỗi font của ứng dụng.

Production vẫn theo quy trình PR → merge `main` → Vercel build. Phiên công cụ không có thao tác merge GitHub; không promote một Preview thiếu cấu hình database lên production để lách quy trình. PR tiếp tục để Draft cho đến khi kiểm thử UI và các lỗi CI cần thiết được xử lý. Chưa xác nhận Active.
