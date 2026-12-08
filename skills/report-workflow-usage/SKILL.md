---
name: report-workflow-usage
description: Báo cáo mức sử dụng mô hình thực tế của lượt thực thi workflow bên ngoài đã kết thúc vào phân tích sử dụng AgentFlow. Dành cho nút báo cáo cuối workflow, gửi bổ sung hoặc thử lại; hỗ trợ tổng hợp nhiều mô hình và thông tin xác thực giới hạn theo dự án; không báo cáo lại lượt thực thi đã được AgentFlow thống kê trực tiếp.
---

# Báo cáo mức sử dụng workflow bên ngoài

Đọc bản tổng hợp thực thi đầy đủ do môi trường chủ cung cấp, kiểm tra rồi gọi tập lệnh của Skill để báo cáo. Mặc định chỉ xử lý lượt thực thi được workflow hiện tại chỉ định rõ.

## Đầu vào workflow

- `AGENTFLOW_URL`: địa chỉ gốc của AgentFlow đích.
- `AGENTFLOW_INSIGHT_TOKEN`: Token nguồn dữ liệu được môi trường chủ truyền qua biến môi trường bí mật; không đưa Token vào prompt, tham số lệnh, sản phẩm hay nhật ký, và không in biến môi trường.
- `AGENTFLOW_USAGE_FILE`: đường dẫn tệp JSON tổng hợp trạng thái kết thúc đã được môi trường chủ tạo; cũng có thể truyền tham số tệp tường minh.
- Python 3: tập lệnh chỉ dùng thư viện chuẩn.

Khi gắn vào workflow, xem [Tích hợp workflow](references/workflow-integration.md). Khi tạo hoặc chuyển đổi đầu vào lần đầu, đọc [Hợp đồng báo cáo](references/contract.md).

## Thực thi

1. Xác nhận bản tổng hợp thuộc lượt thực thi bên ngoài được chỉ định lần này, có trạng thái `succeeded`, `failed` hoặc `cancelled`. Không tạo thêm một “lượt thực thi nghiệp vụ” cho nút kết thúc, cũng không đổi báo cáo thành công thành nghiệp vụ thành công.
2. Dùng mức sử dụng mô hình thực tế do executor/API trả về. Nếu môi trường chủ đã cung cấp tệp đúng hợp đồng, dùng trực tiếp; nếu ở định dạng khác, chỉ chuyển đổi theo ý nghĩa trường đã biết. Không ước lượng Token, đọc phiên cục bộ không liên quan hay điền số không cho mức sử dụng chưa biết. Khi thiếu số liệu thực, dừng báo cáo và nêu dữ liệu cần từ môi trường chủ; chi phí chưa biết có thể dùng `null` / `unknown`.
3. Gọi tập lệnh sau từ thư mục gốc Skill này. Đường dẫn tập lệnh tính từ thư mục gốc Skill, đường dẫn tệp đầu vào tính từ thư mục làm việc; hai thư mục có thể khác nhau.

```sh
python3 /absolute/path/to/report-workflow-usage/scripts/report_usage.py --check
python3 /absolute/path/to/report-workflow-usage/scripts/report_usage.py
```

Khi dùng, thay đường dẫn bằng thư mục gốc của Skill đang được nạp. Nếu chưa đặt `AGENTFLOW_USAGE_FILE`, truyền đường dẫn tệp JSON do môi trường chủ cung cấp sau tập lệnh. `--check` chỉ kiểm tra tệp, không truy cập mạng, không cần Token.

4. `accepted` hoặc `duplicate` là biên nhận thành công đã được lưu bền vững. Trả về trạng thái báo cáo, ID bản ghi và ID thực thi; không khẳng định lượt nghiệp vụ vì thế thành công. Khi thất bại giữ tệp gốc, nêu có thể gửi bổ sung.

## Thử lại và giới hạn

- Cùng nguồn, cùng ID bản ghi và cùng nội dung có thể thử lại an toàn. Cố định ID bản ghi và ID thực thi trước lần báo cáo đầu; khi thử lại không cập nhật thời gian, ID hoặc dùng Token nguồn dữ liệu khác.
- Với lỗi mạng, 429, 5xx, mặc định tập lệnh thử tối đa 5 lần; hết lượt thì dừng báo cáo này và giao cho chiến lược thử lại của môi trường chủ. Không tự thử lại 400, 401, 403, 409, 413; với 409 phải đối chiếu sự kiện gốc, không tạo ID mới để vượt cơ chế chống trùng.
- Không tạo nguồn dữ liệu, mở rộng ánh xạ người dùng hay sửa kết quả tác vụ chính. Khi tích hợp, xác định rõ nguồn dữ liệu của dự án nào; khi người dùng gọi Skill tường minh hoặc môi trường chủ cấu hình bước báo cáo rõ ràng, thực thi theo cấu hình hiện có mà không cần xác nhận lặp lại.
- Mỗi lượt thực thi chỉ được một nguồn báo cáo. Run gốc của AgentFlow đã được thống kê; không báo cáo lại cùng Run dưới dạng lượt thực thi bên ngoài.
- Token cuối cùng của Agent thường chỉ đầy đủ sau khi Agent thoát. Nếu cần tính cả mức sử dụng của Agent kết thúc, môi trường chủ phải gọi tập lệnh sau khi phiên kết thúc, không được khẳng định đã báo cáo đầy đủ khi Agent vẫn đang chạy.
