# Đặc tả cấu hình dạng cây cho trang Thi đua

Tài liệu này là hợp đồng giao diện và tính toán cho việc tái cấu trúc trang
`/thi-dua-chau`. Mục tiêu là sắp xếp lại giao diện mà không thay đổi các quy
tắc đang được áp dụng cho các chương trình hiện có.

## Nguyên tắc bất biến

- Một chương trình có một điều kiện chính và tối đa một điều kiện bổ sung ở
  phiên bản đầu tiên.
- Điều kiện bổ sung `count_qualified_tvv` có cấu hình con độc lập để xác định
  một TVV đủ điều kiện được đếm.
- Bảng kết quả, xuất Excel, chương trình đã lưu và mục Thi đua trong KPI phải
  đọc cùng một cấu hình chuẩn và dùng cùng bộ tính toán.
- Trường không liên quan không được hiển thị; trường chưa đủ dữ liệu không cho
  lưu.
- Các mã cũ trong database (`conditionType`, `targetType`, các trường
  `secondary*`) được giữ để đọc chương trình cũ trong giai đoạn chuyển tiếp.

## Cây cấu hình

```text
Thông tin chương trình
├─ Tên chương trình
├─ Thời gian hiệu lực
└─ Thời gian phát hành

Loại hình thi đua
├─ Doanh số
│  ├─ Điều kiện chính
│  └─ Điều kiện bổ sung (tùy chọn)
├─ Đếm TVV đạt
├─ Hai giai đoạn
├─ Tuyển dụng
├─ Xét Top
└─ Dữ liệu kế hoạch

Đối tượng thi đua
├─ TVV / Banca
├─ TVVm
├─ Trưởng nhóm
├─ Nhóm
└─ NTD

Điều kiện chính
└─ Chỉ tiêu phù hợp với loại hình và đối tượng

Điều kiện bổ sung
└─ Tiêu chí đủ điều kiện của đối tượng con

Thưởng
└─ Bậc thưởng / giai đoạn / hạng Top
```

## Điều kiện con: đếm TVV đạt

Khi điều kiện bổ sung là đếm TVV đạt, cấu hình chuẩn phải thể hiện được:

- `minimumCount`: số TVV tối thiểu cần đạt.
- `source`: `recruited_by_subject`, `group_members` hoặc `reference_contest`.
- `population`: tất cả TVV, TVVm hoặc TVV theo khoảng ngày bắt đầu làm việc.
- `qualification`: một trong các tiêu chí IP từng hợp đồng, tổng IP, AFYP
  từng hợp đồng, tổng AFYP, số hợp đồng, lượt HĐ hoặc lượt HĐ chuẩn.
- Ngưỡng và khoảng ngày của tiêu chí con.
- Cờ bao gồm kết quả cá nhân của TTN/trưởng nhóm khi quy tắc hiện tại yêu cầu.

Ví dụ cấu hình chuẩn:

```json
{
  "type": "count_qualified_tvv",
  "minimumCount": 5,
  "source": "recruited_by_subject",
  "population": "date_range",
  "dateFrom": "2026-10-01",
  "dateTo": "2026-10-31",
  "qualification": {
    "type": "total_ip",
    "minimum": 10000000
  }
}
```

## Quy tắc hiển thị kết quả

Khi có điều kiện con, bảng kết quả phải hiển thị tối thiểu:

- Chỉ tiêu chính.
- Số TVV đạt.
- Số TVV yêu cầu.
- Trạng thái điều kiện chính.
- Trạng thái điều kiện bổ sung.
- Thưởng cuối cùng.

Chi tiết TVV phải cho biết lý do đạt hoặc không đạt theo đúng tiêu chí con.

## Ma trận kiểm thử bắt buộc

- Tổng IP + đếm TVV theo tổng IP.
- Tổng IP + đếm TVV theo IP từng hợp đồng.
- Tổng AFYP + đếm TVV theo tổng AFYP.
- Nhóm + TVV thuộc nhóm.
- TTN/NTD + TVV do người đó tuyển.
- TVVm + khoảng ngày bắt đầu làm việc.
- Điều kiện có/không cộng cá nhân trưởng nhóm.
- Chương trình hai giai đoạn.
- Chương trình tham chiếu.
- Kết quả trang Thi đua khớp với KPI và Excel.
