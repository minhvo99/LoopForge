// LOOP designer surface of the chatbot. The LOOP canvas (web/orchestrate.js)
// embeds /chatbot/?surface=sop-designer in its side panel. The canvas owns the
// graph and its build animation; this surface owns the conversation and talks
// to the canvas only through the window messages below.
import { parseReply } from "./api.js";
import { uiText } from "./display-copy.js";

export const SURFACE = "sop-designer";
export const MODEL_KEY = "agentflow.orchestratorModel";

// Canvas → chat
export const CONTEXT = "agentflow-sop-designer-context"; // {projectId, workflowId}
export const BEGUN = "agentflow-sop-designer-begun"; // {requestId, ok, error, canvas, projectId, workflowId}
export const NEW_CONVERSATION = "agentflow-sop-designer-new";
// Chat → canvas
export const READY = "agentflow-sop-designer-ready";
export const BEGIN = "agentflow-sop-designer-begin"; // {requestId}
export const DRAFT = "agentflow-sop-designer-draft"; // {buffer}
export const REPLY = "agentflow-sop-designer-reply"; // {generationId, message, draft}
export const END = "agentflow-sop-designer-end"; // {error}
export const CONFIGURE_ROLE = "agentflow-sop-designer-role";
export const PLACE = "agentflow-sop-designer-place"; // {draft}
export const RESET = "agentflow-sop-designer-reset";

export const SCENARIOS = [
  ["Giao yêu cầu · làm rõ để phát hành", "Xây dựng SOP phân phối yêu cầu: làm rõ, thiết kế giải pháp, triển khai, đánh giá mã và phát hành con người theo trình tự"],
  ["Sửa lỗi · định vị để xác nhận", "Xây dựng SOP sửa lỗi: xác định vấn đề, thay đổi mã, chạy thử nghiệm đơn vị và tìm lỗi mã nguồn, sau đó phê duyệt bởi con người"],
  ["Kiểm tra trước khi phát hành · nhật ký thay đổi", "Xây dựng quy trình kiểm tra trước khi phát hành: biên soạn ghi chú phát hành, chạy kiểm tra hồi quy, sau đó phê duyệt phát hành của con người"],
  ["Xét duyệt PR · Xét duyệt trước tự động", "Xây dựng SOP đánh giá PR: đọc các thay đổi, đánh giá trước AI tạo ra danh sách vấn đề, sau đó đánh giá con người"],
  ["Giao diện song song & phụ trợ", "Xây dựng SOP: sau khi chia nhỏ yêu cầu, triển khai song song front-end và back-end, sau đó hợp nhất để thử nghiệm tích hợp và sự chấp nhận của con người"],
  ["Đánh giá thiết kế", "Xây dựng SOP thiết kế kỹ thuật: nghiên cứu trạng thái hiện tại, viết tài liệu thiết kế, đánh giá kiến trúc, sau đó phê duyệt của con người"],
  ["Khám nghiệm tử thi sự cố", "Xây dựng SOP khám nghiệm tử thi: thu thập nhật ký và dòng thời gian, phân tích nguyên nhân cốt lõi, tổng hợp các mục hành động, sau đó phê duyệt của con người"],
  ["Tài liệu & chèn lấp bài kiểm tra", "Xây dựng SOP: đọc mã, thêm bài kiểm tra đơn vị, thêm tài liệu API, sau đó xem lại"],
];

export function scenarioPage(page, size = 4) {
  const pages = Math.ceil(SCENARIOS.length / size);
  const start = (((page % pages) + pages) % pages) * size;
  return SCENARIOS.slice(start, start + size);
}

export function designerParams(search) {
  const params = new URLSearchParams(search || "");
  return {
    surface: params.get("surface") || "",
    projectId: params.get("projectId") || "",
    workflowId: params.get("workflowId") || "",
  };
}

export const isDesignerSurface = (search) => designerParams(search).surface === SURFACE;

// The newest conversation of this LOOP continues; the list is sorted by the
// server, newest first, but sort again so a cached list cannot reorder it.
export function latestSession(rows, projectId, workflowId) {
  return (rows || [])
    .filter((row) => row.projectId === projectId && row.workflowId === workflowId)
    .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0))[0] || null;
}

// The LOOP or role draft, with its body as an object.
export function replyDraft(message) {
  const reply = parseReply(message || { content: "" });
  const draft = (reply.drafts || []).find((item) => ["workflows_save", "agents_save"].includes(item?.tool) && item.body);
  if (!draft) return null;
  let body = draft.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  if (!body || typeof body !== "object") return null;
  return { tool: draft.tool, body, warnings: draft.warnings || [] };
}

export function draftSummary(draft) {
  if (draft.tool === "agents_save") return uiText("Character Draft · " + draft.body.name, "Role draft · " + draft.body.name);
  const nodes = Array.isArray(draft?.body?.nodes) ? draft.body.nodes.length : 0;
  const edges = Array.isArray(draft?.body?.edges) ? draft.body.edges.length : 0;
  return uiText(
    `${draft?.body?.name || "Dự thảo LOOP"} · ${nodes} bước · ${edges} connections`,
    `${draft?.body?.name || "LOOP draft"} · ${nodes} ${nodes === 1 ? "step" : "steps"} · ${edges} ${edges === 1 ? "edge" : "edges"}`,
  );
}

export function requestId() {
  return `begin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Ask the canvas to prepare a build and hand over its current graph. Without
// a canvas (the page opened on its own) the turn runs without a snapshot.
export function beginOnCanvas(target, self = window, timeout = 3000) {
  if (!target || target === self) return Promise.resolve({ ok: true, canvas: null });
  const id = requestId();
  return new Promise((resolve) => {
    const done = (value) => {
      clearTimeout(timer);
      self.removeEventListener("message", onMessage);
      resolve(value);
    };
    const onMessage = (event) => {
      if (event.source !== target || event.origin !== self.location.origin) return;
      if (event.data?.type === BEGUN && event.data.requestId === id) done(event.data);
    };
    const timer = setTimeout(() => done({ ok: false, error: "Canvas không phản hồi, vui lòng làm mới trang và thử lại." }), timeout);
    self.addEventListener("message", onMessage);
    target.postMessage({ type: BEGIN, requestId: id }, self.location.origin);
  });
}

export function postToCanvas(type, payload = {}, target = window.parent, self = window) {
  if (!target || target === self) return;
  target.postMessage({ type, ...payload }, self.location.origin);
}
