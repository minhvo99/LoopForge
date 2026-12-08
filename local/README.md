# LoopForge Local

> **计划下线（仅限 Local 版）。** LoopForge Local（`loopforge-cli`）已计划下线，后续不再维护（不再新增功能或发布新版本）；自主部署的 **LoopForge 平台版** 不受影响。已发布的 `loopforge-cli` 版本仍可按固定版本安装，平台项目和 LOOP 请通过 [LoopForge MCP](https://github.com/Tencent/LoopForge/blob/main/docs/local/usage.zh-CN.md#通过-mcp-连接-loopforge) 接入。
>
> **Deprecated — planned sunset (Local only).** LoopForge Local (`loopforge-cli`) is planned to be sunset and is no longer actively maintained (no new features or releases are planned); the self-hosted **LoopForge platform** is unaffected. Previously published versions of `loopforge-cli` remain available. To work with platform projects and LOOPs, [connect to LoopForge over MCP](https://github.com/Tencent/LoopForge/blob/main/docs/local/usage.md#connect-to-loopforge-with-mcp).

Thành phần quy trình cục bộ của LoopForge, dùng trong CodeBuddy, Codex, Cursor, Claude Code, Pi, DeepSeek Harness hoặc Hermes Agent, không cần khởi động nền tảng.

Local workflows for LoopForge, running inside an existing coding assistant without the platform server.

Requires **Node.js 20+ and Python 3.8+**, plus a supported coding assistant. This npm package installs Local workflows, not the Docker platform.

Cần **Node.js 20+, Python 3.8+** và trợ lý lập trình được hỗ trợ. Gói npm này cài đặt quy trình cục bộ, không cài đặt nền tảng Docker.

Classic workflows configure agent execution permissions and hooks. Review the generated configuration before use; only install into projects you trust and back up existing settings. See the [security policy](https://github.com/Tencent/LoopForge/blob/main/SECURITY.md).

Quy trình Classic cấu hình quyền thực thi của Agent và Hook. Hãy kiểm tra cấu hình trước khi dùng, chỉ cài vào dự án đáng tin cậy và sao lưu thiết lập hiện có; xem giới hạn quyền tại [Chính sách bảo mật](https://github.com/Tencent/LoopForge/blob/main/SECURITY.zh-CN.md)。

```bash
# Run in the project where you want to install the workflow.
# Chạy trong dự án đích cần sử dụng quy trình.
# Replace X.Y.Z with the published version for your setup.
# Thay X.Y.Z bằng phiên bản đã phát hành phù hợp với môi trường của bạn.
npx -y loopforge-cli@X.Y.Z install claude
npx -y loopforge-cli@X.Y.Z status claude
```

Start with `/start-devflow "<request>"` in Claude Code. Replace `claude` with `codebuddy`, `codex`, or `cursor` when installing for another host; use `skills install pi`, `skills install dsh`, or `skills install hermes` for Portable hosts. DSH uses `/devflow "<request>"` after installing the Skill, and the optional DSH plugin adds `/loopforge` task controls. Hermes loads the project skill after `hermes skills trust .`; its optional native plugin adds the same `/loopforge` controls.

Trong Claude Code, bắt đầu bằng `/start-devflow "<yêu cầu>"`. Xem tài liệu chung để biết lệnh cài đặt, điểm truy cập của ứng dụng chủ khác và cách dùng Portable.

- [Hướng dẫn sử dụng](https://github.com/Tencent/LoopForge/blob/main/docs/local/usage.zh-CN.md) · [Usage guide](https://github.com/Tencent/LoopForge/blob/main/docs/local/usage.md)
- [Classic / Portable](https://github.com/Tencent/LoopForge/blob/main/docs/local/editions.md)
- [Trang chủ dự án / Project](https://github.com/Tencent/LoopForge) · [Đóng góp / Contributing](https://github.com/Tencent/LoopForge/blob/main/CONTRIBUTING.md)

Các tên gói hiện có `loopforge-cli`, `devflow-workflow` và lệnh `loopforge` vẫn tương thích.

Existing package names and commands remain compatible.

Third-party notices are maintained at the repository root. Packaging generates a local notice and includes it with `LICENSE` in npm, Python and release archives. Project policies and release history are shared at the repository root.
