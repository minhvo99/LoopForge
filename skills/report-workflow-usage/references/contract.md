# Hợp đồng tổng hợp thực thi

`POST {AGENTFLOW_URL}/api/insights/v1/ingest`, đặt Bearer Authorization bằng Token nguồn dữ liệu trong biến môi trường. Dùng tập lệnh đi kèm để gửi, không tự mở rộng Token bằng tay.

## Cấu trúc tệp

Ví dụ sau minh họa định dạng, không phải mức sử dụng thực tế. ID thực thi, thời gian và số đo phải do môi trường chủ cung cấp:

```json
{
  "id": "build-123:completed",
  "type": "workflow_execution",
  "externalExecutionId": "build-123",
  "workflow": {"id": "code-review", "name": "Đánh giá mã"},
  "externalUserId": "zhangsan",
  "url": "https://ci.example.com/build/123",
  "startedAt": "2026-10-09T02:00:00Z",
  "finishedAt": "2026-10-09T02:03:00Z",
  "executionDurationMs": 150000,
  "status": "succeeded",
  "usage": [{
    "provider": "example-provider",
    "model": "example-model",
    "inputTokens": 12000,
    "outputTokens": 3000,
    "cacheReadTokens": 2000,
    "cacheWriteTokens": 0,
    "reasoningTokens": 1000,
    "costUsd": null,
    "costStatus": "unknown"
  }]
}
```

- `id/externalExecutionId/workflow.id/workflow.name`: bắt buộc, mỗi mục tối đa 256 byte UTF-8; một lượt chạy lại dùng ID thực thi mới, thử lại báo cáo dùng lại ID cũ.
- `type` cố định là `workflow_execution`. `status` chỉ hỗ trợ `succeeded/failed/cancelled`.
- Thời gian dùng RFC3339 kèm múi giờ; bắt đầu không trước năm 2000, kết thúc không trước bắt đầu và không vượt hiện tại quá 5 phút. Thống kê theo thời gian hoàn tất; máy chủ tạo thời gian nhận.
- `externalUserId` tùy chọn (tối đa 128 byte), phải được ánh xạ sẵn tới thành viên dự án trong nguồn dữ liệu; không có người phụ trách thì bỏ qua.
- `url` tùy chọn (tối đa 2048 byte), là liên kết thực thi HTTP(S) của hệ thống gốc, không chứa tên người dùng/mật khẩu.
- `executionDurationMs` tùy chọn, số nguyên không âm, tối đa 315360000000, là tổng thời gian các nút hoạt động; không biết thì bỏ qua, không thay bằng thời gian theo đồng hồ.
- `usage` phải có 1–64 mục, mỗi provider/model chỉ một mục. Nguồn và tên mô hình thực tế là bắt buộc, mỗi mục không quá 128 byte. Tổng hợp các lần gọi cùng mô hình trước, tránh cộng dồn snapshot lũy kế của nhà cung cấp.
- Token đầu vào/đầu ra phải là số đo thực, số nguyên không âm, mỗi mục không quá 10^12. Đầu vào **bao gồm** đọc/ghi cache, đầu ra **bao gồm** suy luận; máy chủ tính tổng bằng đầu vào cộng đầu ra. Nếu đầu vào nhà cung cấp chưa gồm cache, cộng cache vào trước; đã gồm thì không cộng lại. Tổng đọc/ghi cache không vượt đầu vào, suy luận không vượt đầu ra.
- Chi tiết cache/suy luận có thể bỏ qua, nghĩa là chưa cung cấp, không ảnh hưởng tổng đầu vào/đầu ra thực. Tiền đều tính bằng USD; `reported/estimated` cần số tiền không âm được báo cáo thực hoặc ước lượng có thể truy nguồn, tối đa 10^9; `unknown` dùng `costUsd: null`. Không mặc định chi phí bằng không khi thiếu giá trị.
- Không điền `projectId/sourceId/responsibleUserId/totalTokens`; máy chủ xác định chủ sở hữu và tổng; không gửi prompt, mã nguồn hoặc nhật ký đầy đủ.

Tệp tối đa 1 MiB. Máy chủ ràng buộc ID bản ghi và ID thực thi riêng theo nguồn; không ghi đè bản ghi đã nhận: 201 accepted và 200 duplicate đều thành công; 409 nghĩa là xung đột sự kiện đã có, cần người đối chiếu để sửa; phiên bản này không có API ghi đè. Không tự thử lại HTTP 4xx (trừ 429).
