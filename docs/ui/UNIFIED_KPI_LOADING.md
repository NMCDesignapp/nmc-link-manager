# Chuẩn loading và chuyển trang dùng chung theo KPI

## Mục tiêu

KPI, Quản lý, Thi đua, NC-Link và popup mở nội dung cùng một ngôn ngữ loading: logo KPI, nền navy, viền xanh nhẹ, thanh tải vô định. Không dùng phần trăm ước lượng, splash kim loại NMC/Main App cũ hoặc đợi hiệu ứng hoàn tất sau khi dữ liệu sẵn sàng.

## Những đường hiển thị đã thay trong mã

| Điểm vào | Thành phần |
| --- | --- |
| KPI đầu trang; Quản lý trước mounted; Suspense Thi đua | AppLoader → LoadingSurface |
| Server route đang chuyển (kể cả kiểm tra phiên Quản lý/NC-Link) | app/loading.tsx → AppLoader |
| Chuyển sheet Quản lý và popup kết quả Thi đua | ProgramLoading → LoadingSurface compact |
| KPI mở Chính sách / Thi đua / CLB trong iframe | LoadingSurface compact, vẫn đợi tín hiệu ready thực của iframe |
| Mở chương trình chi tiết từ bảng nhúng | Observer giữ cơ chế chọn đúng chương trình nhưng dùng cùng CSS logo/thanh tải |
| NC-Link mở link iframe | LoadingSurface compact, vẫn dùng onLoad/onError của iframe |
| MainSplashGate legacy (hiện không thấy nơi mount trong route) | Adapter giữ API, bỏ ECG và animation tính tiến độ; không tính đây là cải thiện tốc độ route hiện hành |

Giữ logo/nội dung KPI người dùng đang dùng, không thay logo bằng ảnh tham khảo khác. Dùng một CSS chung được import ở root layout, không thêm thư viện/MutationObserver.

## Các điểm cải thiện có căn cứ

1. **Bỏ thời gian chờ giả:** AppLoader cũ giữ 450ms ở trạng thái complete rồi thêm 600ms trước khi unmount. Bản mới unmount theo `show=false` thực tế, lỗi vẫn giữ nút thử lại. Tránh bug loader đã `done` không hiện lại khi có request mới. Không có interval cập nhật % mỗi 80ms, không có requestAnimationFrame tính ECG/lấy tọa độ SVG trong legacy gate.
2. **Điều hướng mềm:** admin-bottom-nav dùng Next Link thay anchor tải lại document. AppDataProvider ở root layout được giữ khi chuyển route, giảm việc khởi tạo lại context từ đầu. Tắt prefetch tự động cho các route quản trị lớn, tránh tải hàng loạt khi tab mở. Không bỏ kiểm tra phiên server; nav chỉ hiện khi session đã xác nhận.
3. **Observer theo route:** EmbeddedProgramDataLoader trước chỉ kiểm tra pathname khi root layout mount. Nay effect phụ thuộc usePathname, có cleanup timer/observer/overlay khi rời Quản lý; cần thiết khi chuyển route không reload document.
4. **Không chờ 420ms chỉ để trưng loader:** loadSheet vẫn có hai frame để UI báo đang tải trước khi nạp, nhưng dừng ngay khi request hiện tại hoàn tất. Response cũ không tắt loader của request mới. Không đổi tập endpoint/freshness/TTL dữ liệu. Observer chương trình bỏ minimum dwell 420ms nhưng giữ grace cho dữ liệu trống/timeout dự phòng như cũ.
5. **Chuyển cảnh KPI nhẹ:** fade opacity 160ms thay slide transform 400ms ở màn hình KPI, không đẩy chữ/sticky header trong lúc đổi view. Có prefers-reduced-motion cho fade và thanh tải; nội dung không nhấp nháy theo %.
6. **Phản hồi điều hướng:** mục đang xem có aria-current và nền chọn; useLinkStatus (đã đối chiếu types của Next đang cài) đổi nhãn sang Đang mở ngay khi điều hướng pending. Giữ tên đích trong title, không chỉ dựa vào animation. Không giành focus, không chặn thao tác bằng một loader đã hoàn tất.

Đây là thay đổi công việc render/vòng đời trong mã, **không phải** số đo FPS, Core Web Vitals hoặc thời gian mở trang production. Không khẳng định trang nhanh hơn một tỷ lệ cụ thể.

## Giới hạn và nghiệm thu cần làm

- Quản lý/NC-Link yêu cầu cookie admin của ứng dụng; công cụ trình duyệt bắt đầu chưa đăng nhập, không có test account/bypass được tài liệu hóa. Không vượt xác thực hoặc sao chép secret.
- Các Preview trước có POSTGRES_PRISMA_URL rỗng; không có bộ dữ liệu để mở bảng/thử luồng KPI đầy đủ. Khi chưa có môi trường test hợp lệ, chỉ kiểm tra được hình ảnh loader đang chờ, không xem đó là nghiệm thu hết thao tác.
- Không thay API auth, DB/schema, dữ liệu 2026/2027, cách tính KPI, nguồn đồng bộ hoặc alias/domain.
- Màu/hình học riêng từng bảng chính sách, CLB và trang quản trị chưa bị viết lại toàn bộ trong đợt này. Thay loader không thay thế kiểm tra từng màn hình.

### Checklist khi Preview có database thử nghiệm + tài khoản admin

- Desktop 1280×800, mobile 390×844: KPI → Quản lý → NC-Link → Thi đua → KPI; dùng back/forward và tab bàn phím.
- Cache nóng/lạnh, request nhanh/chậm/lỗi: loader biến mất đúng khi sẵn sàng, thử lại được, không báo 100% giả hoặc giữ splash sau khi tải xong.
- Chuyển sheet liên tục và mở/đóng chương trình trong KPI: chỉ một loader theo tầng đang nạp; response cũ không tắt tầng mới; observer không còn hoạt động thừa khi rời route.
- Quay về KPI: dữ liệu context được giữ nhưng vẫn refresh theo cơ chế hiện có; kiểm tra overlay iframe hiện/ẩn theo tín hiệu ready.
- Mở link NC-Link và kết quả Thi đua: close/back/download vẫn hoạt động, không bị loader chiếm thao tác sau onLoad/onError.
- Bật reduced-motion: không có chuyển động lặp; văn bản trạng thái vẫn rõ. Chỉ đo FPS/LCP/INP sau khi có môi trường đủ điều kiện, không suy ra từ build.

## Kiểm chứng trong phiên

- 47/47 test tập trung đạt: rendering loader default/KPI/route fallback, lỗi/thử lại, show→hide→show không kẹt, message/overlay, nav client/active/ẩn khi chưa có phiên, callback loadSheet hoàn tất ngay và chống stale response, NC-Link iframe onLoad/onError và nút Back nằm trên loader; thêm hồi quy sticky/header/nav/KPI/bảng/Excel.
- Build Vercel local đạt sau thay đổi cuối, CSS parse và diff whitespace đạt. Script build vẫn tự đổi background-position template không liên quan; đã loại phần đó khỏi commit.
- Lint các component loader/observer/nav mới, fallback và test đạt. IframeModal có 1 lỗi set-state-in-effect đã xác nhận trên Git trước sửa; không thêm/sửa effect đó trong đợt này. Không tuyên bố lint toàn repository hoặc mọi chức năng đã đạt.
- Chưa đo runtime với dataset/admin thực; trạng thái Preview cụ thể được ghi ở PR.


### Cơ sở framework

[Next.js Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating) xác nhận Link chuyển phía client và giữ shared layout; loading.tsx cung cấp fallback khi server route đang chờ. Tài liệu cũng nêu trade-off: prefetch=false chỉ bắt đầu tải khi click, nên nhãn pending được dùng để phản hồi thao tác ngay thay vì ngầm hứa luôn chuyển tức thì. Không bật các tùy chọn prefetch mới khi types Next 16.1.3 hiện cài chỉ hỗ trợ boolean/auto/null.
