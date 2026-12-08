# LoopForge platform

Preserve the platform architecture; keep deployment-specific adapters isolated. Detailed source synchronization records are maintained locally and are not required for community changes. The original local workflow runtime lives in `local/`; follow `local/AGENTS.md` there. Never copy private deployment files, credentials, staff data, or internal infrastructure into this repository.

# AGENTS.md

Tài liệu này dành cho mọi AI agent và người đóng góp làm việc trong kho mã, quy định cấu trúc tầng repo và handler.
Mã mới phải tuân thủ; khi phát hiện sai lệch cũ, hãy đưa về đúng cấu trúc trước khi tiếp tục.

## Tầng repo (`internal/repo`)

Mỗi miền có một Repo; mỗi tệp và phương thức chỉ thuộc một miền:

| Repo miền | Sở hữu |
|---|---|
| `CatalogRepo` | agents/rules/skills/MCP servers/executors/sandboxes (docker nhúng Dockerfile, native chỉ có biến môi trường)/workflows/repositories/sync config/schedule jobs/definition revisions/generic templates |
| `ProjectsRepo` | projects, project members |
| `IssuesRepo` | issues, issue comments |
| `TasksRepo` | tasks (bản ghi bảo đảm tính lũy đẳng giữa các instance) |
| `UsersRepo` | users, credentials (gồm CodeBuddy Key dùng chung của nền tảng), platform admins |
| `TokensRepo` | API tokens |
| `AssistantRepo` | Phiên trợ lý Studio, prompts theo lịch |
| `RunsRepo` | runs và tài nguyên con, run leases, workflow metrics, run evals |
| `RunnersRepo` | Danh bạ CLI runner, runner tasks/events |
| `DeliveryRepo` | Trạng thái và khóa MR delivery |
| `AnalyticsRepo` | Khung nhìn phân tích vận hành chỉ đọc |
| `PreviewsRepo` | run previews |
| `EngineInstancesRepo` | engine instances |
| `EvolutionRepo` | 资产进化：evo policies/findings/proposals/replays/signals/samples、asset versions、run asset pins |

Quy tắc:

1. **Không thêm phương thức miền vào `Store`.** `Store` (`repo.go`) chỉ làm hai việc:
   - Kết hợp các Repo miền (nhúng ẩn danh) và quản lý vòng đời kết nối (`Open`/`Close`);
   - Các khung nhìn bắt buộc phải hợp nhất nhiều miền (hiện đã chuyển hết xuống Repo miền, chẳng hạn
     `CatalogRepo.Workflow`/`Workflows` hợp nhất generic_templates).
   - Hợp đồng hành vi của khung nhìn hợp nhất: `CatalogRepo.Workflows` sắp xếp các hàng trong bảng
     workflows theo `UpdatedAt` trước, luôn nối mẫu generic ở cuối (không trộn vào phần sắp xếp);
     `Workflow(id)` ưu tiên mẫu generic hơn hàng vật lý có cùng ID; đường ghi
     (`PutWorkflow`/`DeleteWorkflow`) đi qua `storedWorkflow` và chỉ xét bảng vật lý.
2. Với thực thể mới, trước tiên tìm Repo miền sở hữu; nếu thực sự chưa có thì tạo `XxxRepo` và lắp ráp
   trong `newStore`. Các miền cộng tác bằng cách tiêm con trỏ tường minh trong `newStore` (ví dụ `RunsRepo`
   giữ `issues`/`catalog`); không cho phép phụ thuộc vòng.
3. Phụ thuộc dùng chung của Repo miền chỉ gồm handle gorm (`deps`); không thêm thứ khác vào `deps`.
4. Một tệp có receiver thuộc nhiều miền là dấu hiệu cấu trúc kém; phương thức cùng miền có thể nằm trong nhiều tệp
   (ví dụ `runs.go`/`run_evals.go` đều thuộc `RunsRepo`), nhưng tệp không được định nghĩa phương thức cho miền khác.

## Migration và seed (`migrations/`)

1. **Mã không thực hiện migration hay seed.** `repo.Open()` chỉ kết nối và chạy DDL bổ sung của gorm
   AutoMigrate (bổ sung bảng/cột/chỉ mục còn thiếu). Schema nền, migration dữ liệu
   (sửa dữ liệu, xóa hàng, xóa cột) và dữ liệu seed đều phải viết thành tập lệnh SQL trong `migrations/`.
   Khi cài đặt hoặc nâng cấp Compose chính thức, chạy SQL được chỉ định trong tài liệu triển khai.
   Migration 041 do `./start.sh pull` thực hiện trước khi khởi động phiên bản mới, sau khi xác nhận image đích tương thích
   và cơ sở dữ liệu vẫn có các bảng tài nguyên cũ. Các migration khác cần vận hành xử lý phải chạy thủ công theo ghi chú phát hành.
2. Mỗi nhánh mang theo tập lệnh migration riêng, không sinh tự động (không có công cụ kiểu seedgen).
   Đặt tên tập lệnh `NNN_mô_tả.sql`, tăng dần theo số thứ tự.
3. Không thêm logic tự sửa khi khởi động như `ensureXxx`/`migrateXxx`/`seedXxx` ghi vào đường chạy production.
   Dữ liệu mặc định chỉ dành cho kiểm thử chỉ được đặt trong `internal/repo/opentest.go`
   (`OpenTest`, chỉ kiểm thử gọi; mã production không được tham chiếu).

## Tầng handler (`internal/httpapi`)

1. Mỗi miền có một struct handler (`authHandlers`, `usersHandlers`,
   `catalogHandlers`, `issuesHandlers`, `tasksHandlers`, `runsHandlers`,
   `previewsHandlers`, `streamHandlers`, `runnersHandlers`,
   `scheduleHandlers`, `tokenHandlers`, `syncHandlers`,
   `assistantHandlers`, `mcpHandlers`,
   `marketHandlers`, `evolutionHandlers`…), được lắp ráp bằng con trỏ trong `Server` của `server.go`.
2. **Miền mới phải tạo struct handler riêng**, không gắn phương thức vào handler miền hiện có
   hoặc vào `Server`.
3. Một miền có thể có nhiều tệp (`run_eval.go`/`run_workspace.go` thuộc
   `runsHandlers`), nhưng một tệp không được định nghĩa phương thức cho handler miền khác.
   Helper cấp package thuần dùng chung (không có receiver) có thể đặt trong tệp helper riêng.
4. `Server` chỉ giữ endpoint cấp dịch vụ và phần lắp ráp đầu vào (`health`, `capabilities`,
   `openAPI`, `bootstrap`, `observabilitySpec`, `otel`, v.v.).
5. Cộng tác giữa các miền dùng tiêm phụ thuộc tường minh (ví dụ `issuesHandlers` giữ `tasks`/`stream`),
   tương tự cấu trúc tầng repo.

## Tham chiếu thiết kế giao diện (`chatbot/`, `web/`)

1. Trước khi sửa giao diện, đọc `design.md` ở thư mục gốc và tuân theo quy ước bố cục, biểu tượng, chuyển động và bàn giao trong đó.
2. Tham khảo Grasp cho cấu trúc và bố cục trực quan (MIT, giấy phép tại `chatbot/src/assets/provider-logos/LICENSE.grasp`).
3. Tham khảo Harness UI cho ngôn ngữ thiết kế biểu tượng, chuyển động và component (MIT, giấy phép tại `web/app/harness-ui-LICENSE.txt`).
4. Khi đưa tài nguyên hoặc mã upstream vào, giữ giấy phép MIT và ghi nguồn; vị trí tệp giấy phép được nêu
   tại phần “Tham chiếu thiết kế” trong `design.md`.

## Lịch sử chỉnh lý

- 2026-09: Toàn bộ `platform_admin.go` được nhập vào `UsersRepo`; CRUD mẫu của `generic_store.go`
  được nhập vào `CatalogRepo`; tách `previewsHandlers` khỏi `run_preview.go`
  (endpoint tải lên phía runner trả về `runners.go`); phương thức miền của `agent_tool_native.go`
  trả về `assistant.go`/`clarify_mcp.go`, chỉ giữ helper cấp package;
  khung nhìn hợp nhất `Workflow`/`Workflows` chuyển xuống `CatalogRepo` (đường ghi đi qua
  `storedWorkflow`, chỉ xét bảng vật lý); xóa toàn bộ seed/migration dữ liệu trong mã
  (`seed`/`ensureGenericDockerDefaults`/`ensurePlatformAdmins`/
  `migrateLegacyProjectTapd`); `Open` chỉ giữ kết nối + gorm AutoMigrate;
  `migrations/` trở thành thư mục tập lệnh SQL thủ công; dữ liệu mặc định cho kiểm thử chuyển vào
  `internal/repo/opentest.go`.
