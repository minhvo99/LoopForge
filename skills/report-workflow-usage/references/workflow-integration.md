# Tích hợp Skill vào workflow

## Workflow Agent bên ngoài

Đặt toàn bộ thư mục `report-workflow-usage` vào thư mục Skill của môi trường chủ, gắn vào Agent kết thúc bằng cơ chế hiện có. Cung cấp cho bước này trong cấu hình workflow:

| Đầu vào | Nguồn |
|---|---|
| `AGENTFLOW_URL` | Địa chỉ nền tảng đích |
| `AGENTFLOW_INSIGHT_TOKEN` | Cấu hình bí mật CI / executor, không đưa vào prompt nút |
| `AGENTFLOW_USAGE_FILE` | Đường dẫn tuyệt đối tới tệp tổng hợp trạng thái kết thúc của lượt này |

Chỉ dẫn nút kết thúc có thể dùng trực tiếp:

> Dùng $report-workflow-usage để gửi bản tổng hợp lượt thực thi bên ngoài trong AGENTFLOW_USAGE_FILE tới nguồn dữ liệu đã cấu hình. Kiểm tra trước, chỉ dùng mức sử dụng thực từ môi trường chủ; giữ trạng thái gốc và ID lũy đẳng. Trả biên nhận; nếu thất bại, giữ tệp và đánh dấu chờ gửi bổ sung, không sửa kết quả tác vụ chính.

Bố trí sau khi lượt nghiệp vụ đã kết thúc và số liệu sử dụng cuối đã ghi xuống đĩa. Thành công, thất bại, hủy đều phải vào bước finalizer / finally / always-run của môi trường chủ. Chỉ nối cạnh “thành công thì vào nút kế” không bảo đảm báo cáo lượt thất bại; khi môi trường chủ bị buộc dừng phải dựa vào gửi bổ sung sau đó.

Nếu cần tính mức sử dụng của Agent cuối, môi trường chủ gọi trực tiếp tập lệnh sau khi Agent thoát. Cách này cũng dùng cho workflow CI không có Agent:

```sh
python3 "$USAGE_SKILL_ROOT/scripts/report_usage.py" --check
python3 "$USAGE_SKILL_ROOT/scripts/report_usage.py"
```

`USAGE_SKILL_ROOT` là đường dẫn tuyệt đối tới Skill đã giải nén. Môi trường chủ tạo JSON theo `contract.md`, không phụ thuộc biến của nhà cung cấp CI định sẵn. Thư mục làm việc và thư mục Skill có thể khác nhau.

Gợi ý tích hợp môi trường chủ (mã giả, điều chỉnh theo executor của bạn):

```text
Chạy workflow chính và giữ trạng thái thành công/thất bại/hủy
Đợi executor ghi usage cuối xuống đĩa
Lưu JSON tổng hợp đầy đủ, ổn định (cố định ID bản ghi, ID thực thi, thời gian hoàn tất)
Gọi Skill hoặc tập lệnh trong bước kết thúc
  accepted/duplicate -> lưu biên nhận
  thất bại -> giữ tệp, lên lịch gửi bổ sung; giữ nguyên kết quả tác vụ chính
```

Ngữ cảnh Skill không tự truyền biến môi trường cho tiến trình: phải bảo đảm tiến trình tập lệnh thực thi Skill nhận được các biến trên. Chỉ môi trường chủ trong môi trường thực thi đáng tin cậy được truyền thông tin xác thực, tránh in vào nhật ký.

## Gắn trong AgentFlow

Chuỗi kế thừa hiện có: **Nút workflow → Định nghĩa vai trò → Skills → Tệp Skill trong môi trường thực thi**.

1. Tạo kỹ năng trong “Quản lý kỹ năng”, nên dùng ID `report-workflow-usage`.
2. Sau khi lưu, tải lên toàn bộ thư mục Skill hoặc ZIP; giữ cấu trúc tương đối của `SKILL.md`, `scripts/`, `references/` và `agents/`.
3. Chọn kỹ năng trong “Định nghĩa vai trò” ứng với nút kết thúc; liên kết vai trò với nút workflow.
4. Cấu hình biến môi trường cho executor/Runner chạy nó và cung cấp **tệp tổng hợp lượt thực thi bên ngoài** cho nút. Chọn kỹ năng không tự tạo thông tin xác thực hay thu thập Token cuối.

Không thêm trường `skills` cấp workflow hoặc logic cài tự động; không cần migration schema workflow hay seed dữ liệu lúc khởi động.

Run do AgentFlow thực thi đã được thống kê trực tiếp. Chỉ dùng Skill này khi nút thu thập, chuyển tiếp sự kiện thực thi của hệ thống bên ngoài khác; không báo cáo lại Run nền tảng. Không gắn Skill vào mọi nút nghiệp vụ để báo cáo lặp cùng tổng số.
