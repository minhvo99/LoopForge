import { uiText } from "./display-copy.js";

export const isWorkflowDocument = (name) => /\.(?:md|markdown|txt|ya?ml|json)$/i.test(name || "");

export const actionNames = {
  runs_start: "Bắt đầu LOOP",
  runs_approve: "Nút phê duyệt",
  runs_reject: "Nút trả về",
  runs_retry: "Nút thử lại",
  runs_cancel: "Hủy chạy",
  runs_pause: "Tạm dừng chạy",
  runs_resume: "Tiếp tục chạy",
  issues_dispatch: "LOOP điều phối",
  issues_save: "Lưu yêu cầu",
  issues_import_tapd: "Yêu cầu TAPD nhập khẩu",
  issues_chat_clarify: "Bắt đầu làm rõ các yêu cầu về AI",
  issues_clarification_save: "Lưu và viết lại yêu cầu làm rõ",
  issues_delete: "Xóa yêu cầu",
  issues_comments_add: "Thêm chú thích yêu cầu",
  issues_reopen: "Mở lại nhu cầu",
  workflows_save: "Lưu LOOP",
  workflows_clone: "Sao chép LOOP",
  workflows_publish: "Công bố LOOP",
  agents_save: "Lưu vai trò",
  assistant_tasks_save: "Lưu công việc",
};
const entities = {
  agents: "Vai trò",
  workflows: "LOOP",
  projects: "Dự án",
  repositories: "Kho mã nguồn",
  rules: "Quy tắc",
  skills: "Kỹ năng",
  mcp_servers: "Dịch vụ MCP",
  schedule_jobs: "Công việc theo lịch trình của nền tảng",
  assistant_tasks: "Trợ lý theo lịch công việc",
  runs: "Lượt chạy",
  issues: "Yêu cầu",
  sandboxes: "Sandbox",
  executors: "Trình thực thi",
};
const verbs = {
  save: "Lưu",
  delete: "Xóa",
  publish: "Xuất bản",
  clone: "Sao chép",
  start: "Bắt đầu",
  cancel: "Hủy",
  retry: "Thử lại",
  pause: "Tạm dừng",
  resume: "cho",
  run: "Chạy",
  import: "Nhập khẩu",
  restore: "Khôi phục",
};
export const actionName = (tool) => {
  if (actionNames[tool]) return actionNames[tool];
  const match = tool?.match(/^(.*)_([^_]+)$/);
  return match && entities[match[1]] && verbs[match[2]]
    ? verbs[match[2]] + entities[match[1]]
    : tool
      ? `Chạy ${tool}`
      : "Không có thao tác nào được chỉ định";
};
// The name a draft saves. A requirement's name is its title: an issue has no
// name field, so a "name" a model adds to an issues_* body is never stored.
export const draftName = (draft) => {
  const body = draft?.body || {};
  return draft?.tool?.startsWith("issues_") ? body.title : body.name || body.title;
};
export const visibleSidebarArtifact = (a) =>
  !a.draft ||
  !!definitionTarget(a) ||
  (!a.draft.saved &&
    !a.draft.resolved &&
    !a.draft.inherited &&
    a.draft.decision !== "rejected");

export function definitionTarget(artifact, projectId = "") {
  if (!["sop", "role"].includes(artifact?.kind)) return null;
  if (artifact.draft && !artifact.draft.saved) return null;
  const saved =
    artifact.draft?.savedResult?.data || artifact.draft?.savedResult;
  const asset = artifact.asset || saved;
  if (!asset?.id) return null;
  const project =
    asset.projectId || artifact.draft?.body?.projectId || projectId;
  return {
    id: asset.id,
    href: `/${project ? `?projectId=${encodeURIComponent(project)}` : ""}#/${artifact.kind === "sop" ? "flow" : "agents"}/${encodeURIComponent(asset.id)}`,
    label: artifact.kind === "sop" ? uiText("Sắp xếp LOOP mở", "Open the LOOP designer") : uiText("Định nghĩa vai trò mở", "Open the role definition"),
  };
}

// After a new project is created from a chat the user wants to keep working in
// it, but the chat stays bound to its own project and the assistant cannot
// switch it. Link to the Studio with the new project selected.
export function projectEntryTarget(draft, currentProjectId = "") {
  if (draft?.tool !== "projects_save" || !draft.saved) return null;
  const saved = draft.savedResult?.data || draft.savedResult || {};
  const id = saved.id || draft.body?.id;
  if (!id || id === currentProjectId) return null;
  return {
    href: `/?projectId=${encodeURIComponent(id)}#/collaboration`,
    label: uiText(`Enter project "${saved.name || draft.body?.name || id}"Tiếp tục cuộc trò chuyện`, `Open project “${saved.name || draft.body?.name || id}” to continue chatting`),
  };
}

// A historical approval draft may already have been approved in a later turn.
// Derive its current display state without rewriting its execution receipt.
export function reconcileOperation(artifact, runs) {
  const draft = artifact.draft;
  if (!draft || draft.saved || draft.inherited || draft.tool !== "runs_approve")
    return artifact;
  const run = runs.find((r) => r.id === draft.path?.id);
  const node = run?.nodes?.[draft.body?.nodeId];
  if (!["succeeded", "skipped"].includes(node?.status)) return artifact;
  return { ...artifact, source: "Đã hoàn thành", draft: { ...draft, resolved: true } };
}
