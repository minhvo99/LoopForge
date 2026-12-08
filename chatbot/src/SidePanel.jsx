import React, { useEffect, useState, useSyncExternalStore } from "react";
import HarnessIcon from "./HarnessIcon";
import SlidingTabs from "./SlidingTabs";
import HarnessSelect from "./HarnessSelect";
import { api, write, collectArtifacts } from "./api";
import { ArtifactPreview, download } from "./RichContent";
import { IconButton } from "./ui";
import { loopRunStatusLabel } from "./runs.js";
import { displayCopy, uiText } from "./display-copy.js";
import {
  actionName,
  definitionTarget,
  projectEntryTarget,
} from "./platform.js";
import {
  operationSummary,
  operationValidation,
  repositoryIds,
  operationError,
  operationReferenceLookups,
  operationReferenceProject,
  operationTargetReference,
} from "./operations.js";

const File = (props) => <HarnessIcon name="artifact" {...props} />;
const FileImage = (props) => <HarnessIcon name="image" {...props} />;
const GitBranch = (props) => <HarnessIcon name="workflow" {...props} />;
const ChevronRight = (props) => <HarnessIcon name="chevron-right" {...props} />;
const RefreshCw = (props) => <HarnessIcon name="refresh" {...props} />;
const X = (props) => <HarnessIcon name="close" {...props} />;
const Download = (props) => <HarnessIcon name="download" {...props} />;
const Folder = (props) => <HarnessIcon name="folder" {...props} />;
const Check = (props) => <HarnessIcon name="check" {...props} />;
const Play = (props) => <HarnessIcon name="play" {...props} />;
const UserRound = (props) => <HarnessIcon name="user" {...props} />;
const ExternalLink = (props) => (
  <HarnessIcon name="preview-expand" {...props} />
);

function useCountdown(expiresAt) {
  const deadline = expiresAt ? Date.parse(expiresAt) : NaN;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (Number.isNaN(deadline)) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  if (Number.isNaN(deadline)) return null;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function formatCountdown(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Display names for the IDs a confirmation card shows (LOOP, repositories,
// target). Looked up one ID at a time so a project with many issues or runs
// is not listed in full; cached briefly so re-rendered cards do not refetch.
// Only found names are kept, and a saved draft drops the name of the object it
// wrote: a conversation often saves an object and acts on it in the next card
// (create a requirement, then dispatch it), which must name it as it is now.
// Cards already on screen (the save and the dispatch can arrive in one reply)
// look their names up again when a save drops one.
const REFERENCE_NAME_TTL = 60_000;
const referenceNames = new Map();
let referenceNamesVersion = 0;
const referenceNameListeners = new Set();
const subscribeReferenceNames = (listener) => {
  referenceNameListeners.add(listener);
  return () => referenceNameListeners.delete(listener);
};
const referenceNamesSnapshot = () => referenceNamesVersion;
function forgetReferenceName(key) {
  referenceNames.delete(key);
  referenceNamesVersion += 1;
  for (const listener of referenceNameListeners) listener();
}
const referenceNameKey = (projectId, { type, id }) =>
  JSON.stringify([projectId, type, id]);
function lookupReferenceName(projectId, { type, id }) {
  const key = referenceNameKey(projectId, { type, id });
  const hit = referenceNames.get(key);
  if (hit && Date.now() - hit.at < REFERENCE_NAME_TTL) return hit.promise;
  const entry = { at: Date.now() };
  const forget = () => {
    if (referenceNames.get(key) === entry) referenceNames.delete(key);
    return null;
  };
  entry.promise = api(
    "/api/assistant/references?" +
      new URLSearchParams({ projectId, type, q: id }),
  )
    .then((rows) => {
      const match = (Array.isArray(rows) ? rows : rows?.items || []).find(
        (row) => row.id === id && (!row.type || row.type === type),
      );
      return match?.name ? { type, id, name: match.name } : forget();
    })
    .catch(forget);
  referenceNames.set(key, entry);
  return entry.promise;
}
function useOperationReferences(draft, contextProjectId, runs = [], projects = []) {
  const projectId = operationReferenceProject(draft, contextProjectId, projects);
  const written = draft?.saved && projectId ? operationTargetReference(draft) : null;
  const writtenKey = written ? referenceNameKey(projectId, written) : "";
  useEffect(() => {
    if (writtenKey) forgetReferenceName(writtenKey);
  }, [writtenKey]);
  const version = useSyncExternalStore(
    subscribeReferenceNames,
    referenceNamesSnapshot,
    referenceNamesSnapshot,
  );
  // The conversation's own runs are already loaded with their LOOP names.
  const lookups = projectId
    ? operationReferenceLookups(draft).filter(
        (r) => r.type !== "run" || !runs.some((run) => run?.id === r.id),
      )
    : [];
  const key = JSON.stringify([projectId, lookups]);
  const [state, setState] = useState({ key: "", references: [] });
  useEffect(() => {
    if (!lookups.length) return undefined;
    let current = true;
    Promise.all(lookups.map((lookup) => lookupReferenceName(projectId, lookup))).then(
      (rows) => {
        if (current) setState({ key, references: rows.filter(Boolean) });
      },
    );
    return () => {
      current = false;
    };
    // `key` covers projectId and every looked-up ID; `version` changes when a
    // save drops a cached name, so a card already shown picks up the new one.
  }, [key, version]);
  return state.key === key ? state.references : [];
}

export function DraftCard({
  artifact,
  onApply,
  onDecide,
  onPreview,
  context = {},
}) {
  const [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState("");
  const draft = artifact.draft;
  const declined = ["declined", "muted", "expired", "rejected"].includes(draft.decision);
  const answerable =
    !!draft.proposal &&
    !draft.inherited &&
    !draft.saved &&
    !draft.decision &&
    !!onDecide;
  const remaining = useCountdown(
    answerable && draft.proposal.timing === "start"
      ? draft.proposal.expiresAt
      : "",
  );
  const decide = async (decision) => {
    setBusy(true);
    setError("");
    try {
      await onDecide(artifact.messageIndex, artifact.draftIndex, decision);
    } catch (e) {
      setError(operationError(e));
    } finally {
      setBusy(false);
    }
  };
  const [repositories, setRepositories] = useState([]),
    [selectedRepositories, setSelectedRepositories] = useState(null),
    [repositoryError, setRepositoryError] = useState(""),
    [loadingRepositories, setLoadingRepositories] = useState(false);
  const isImport =
    draft.tool === "issues_import_tapd" && !draft.saved && !draft.inherited;
  const projectId = draft.body?.projectId || "";
  useEffect(() => {
    let current = true;
    setRepositories([]);
    setSelectedRepositories(null);
    setRepositoryError("");
    setLoadingRepositories(isImport && !!projectId);
    if (isImport && projectId)
      api(
        "/api/assistant/references?" +
          new URLSearchParams({ projectId, type: "repository" }),
      )
        .then((rows) => {
          if (current)
            setRepositories(Array.isArray(rows) ? rows : rows.items || []);
        })
        .catch((e) => {
          if (current) setRepositoryError(operationError(e));
        })
        .finally(() => {
          if (current) setLoadingRepositories(false);
        });
    return () => {
      current = false;
    };
  }, [artifact.id, isImport, projectId]);
  const sharedSelection = context.repositorySelections?.[artifact.id];
  const selection = isImport
    ? sharedSelection?.projectId === projectId
      ? sharedSelection.ids
      : selectedRepositories
    : null;
  const ids = selection ?? repositoryIds(draft.body);
  const bodyPatch =
    selection === null ? null : { repositoryIds: ids, repositoryId: "" };
  const reviewed = bodyPatch
    ? { ...draft, body: { ...draft.body, ...bodyPatch } }
    : draft;
  const named = useOperationReferences(
    draft,
    context.projectId || "",
    context.runs,
    context.projects,
  );
  const summary = operationSummary(reviewed, {
    ...context,
    references: [...repositories, ...named, ...(context.references || [])],
  });
  const validation = operationValidation(reviewed);
  const savedIssue =
    draft.saved && ["issues_save", "issues_import_tapd"].includes(draft.tool)
      ? draft.savedResult?.data || draft.savedResult
      : null;
  const target = definitionTarget(artifact);
  const entry = projectEntryTarget(draft, context.projectId);
  const Title = target ? "a" : "button";
  const Icon =
    artifact.kind === "role"
      ? UserRound
      : artifact.kind === "sop"
        ? GitBranch
        : Check;
  return (
    <div className="draft-card">
      <Title
        className="draft-title"
        {...(target
          ? { href: target.href, target: "_blank", rel: "noopener noreferrer" }
          : { onClick: () => onPreview(artifact) })}
      >
        <Icon size={17} />
        <span>
          {/* A name the draft supplied stays as written; a generated action heading is product copy. */}
          <strong data-i18n-skip={artifact.name === actionName(draft.tool) ? undefined : ""}>{artifact.name}</strong>
          <small>
            {artifact.name !== actionName(draft.tool)
              ? `${actionName(draft.tool)} · `
              : ""}
            {declined
              ? draft.decision === "muted"
                ? uiText("Không chấp nhận; không đề xuất lại trong cuộc trò chuyện này", "Dismissed; won’t suggest again in this chat")
                : draft.decision === "expired"
                  ? uiText("Đã hết thời gian", "Timed out")
                  : draft.decision === "rejected"
                    ? uiText("AI bị từ chối", "Rejected by AI")
                    : uiText("Không chấp nhận", "Declined")
              : draft.saved
              ? uiText("Đã thực hiện", "Applied")
              : draft.resolved
                ? uiText("Đã hoàn thành", "Completed")
                : draft.inherited
                  ? uiText("Lịch sử kế thừa", "Inherited from earlier")
                  : draft.proposal
                    ? uiText("Gợi ý từ trợ lý AI", "AI suggestion")
                    : uiText("Cần xem xét lại", "Pending confirmation")}
          </small>
        </span>
        {target ? <ExternalLink size={16} /> : <ChevronRight size={16} />}
      </Title>
      <div className="operation-summary">
        {draft.proposal?.reason ? (
          <p className="proposal-reason">
            {draft.proposal.timing !== "start"
              ? uiText("Công việc tiếp theo tùy chọn", "Optional follow-up")
              : uiText("Khuyến nghị toàn bộ mọi việc phải được thực hiện theo LOOP", "Suggested LOOP")}
            {uiText("：", ": ")}{draft.proposal.reason}
          </p>
        ) : null}
        {remaining !== null ? (
          <p className="proposal-countdown" role="timer">
            {remaining > 0
              ? uiText(`${formatCountdown(remaining)} Nếu không được xác nhận thì trợ lý AI sẽ trực tiếp thực hiện`, `AI will run automatically in ${formatCountdown(remaining)} if not confirmed`)
              : uiText("Hết thời gian, trợ lý AI chuẩn bị thực thi trực tiếp", "Timed out; AI is executing automatically")}
          </p>
        ) : null}
        {draft.review ? (
          <p className="muted">{uiText(`帮我批准 · ${draft.review.model || "AI 审查"}：`, `Assisted approval · ${draft.review.model || "AI review"}: `)}{draft.review.rationale}</p>
        ) : null}
        <p>{summary.effect}</p>
        {summary.fields.length ? (
          <dl>
            {summary.fields.map(([label, value]) => (
              <React.Fragment key={label}>
                <dt>{label}</dt>
                <dd>{String(value)}</dd>
              </React.Fragment>
            ))}
          </dl>
        ) : null}
        {isImport ? (
          <fieldset className="operation-repositories">
            <legend>Kho mã liên kết (bắt buộc)</legend>
            {repositories.map((repository) => (
              <label key={repository.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(repository.id)}
                  disabled={busy || uncertain}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...ids, repository.id]
                      : ids.filter((id) => id !== repository.id);
                    if (context.onRepositorySelection)
                      context.onRepositorySelection(
                        artifact.id,
                        next,
                        projectId,
                      );
                    else setSelectedRepositories(next);
                  }}
                />
                <span data-i18n-skip="">{repository.name || repository.id}</span>
              </label>
            ))}
            {!repositories.length ? (
              <p className="muted">
                {loadingRepositories
                  ? uiText("Đọc kho mã...", "Loading repositories…")
                  : repositoryError ||
                    uiText("Chưa có kho tùy chọn, vui lòng kiểm tra cấu hình kho của dự án mục tiêu.", "No repositories available. Check repository settings for the target project.")}
              </p>
            ) : null}
          </fieldset>
        ) : null}
        {!draft.saved && !draft.resolved && validation ? (
          <p className="warning" role="status">
            {validation}
          </p>
        ) : null}
        <details className="operation-parameters">
          <summary>Xem thông số vận hành đầy đủ</summary>
          <pre className="artifact-source">
            {JSON.stringify(
              {
                tool: draft.tool,
                path: draft.path,
                query: draft.query,
                body: reviewed.body,
              },
              null,
              2,
            )}
          </pre>
        </details>
      </div>
      {entry ? (
        <a className="quiet-button project-entry" href={entry.href} target="_top">
          {entry.label}
        </a>
      ) : null}
      {draft.warnings?.map((w) => (
        <p className="warning" key={w}>
          {w}
        </p>
      ))}
      {error ? <p className="error">{error}</p> : null}
      {draft.decision === "expired" && !draft.inherited ? (
        <button type="button" className="quiet-button" disabled>
          Hết thời gian, trợ lý AI thực hiện trực tiếp
        </button>
      ) : null}
      {!draft.inherited && !target && onApply && !declined ? (
        <button
          className={draft.saved ? "quiet-button" : "primary-button"}
          disabled={
            busy || uncertain || draft.saved || draft.resolved || !!validation
          }
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onApply(artifact.messageIndex, artifact.draftIndex, {
                expected: {
                  tool: draft.tool,
                  path: draft.path,
                  query: draft.query,
                  body: draft.body,
                },
                bodyPatch,
              });
            } catch (e) {
              setError(operationError(e));
              if (e.executed) setUncertain(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {draft.resolved ? (
            "Đã hoàn thành"
          ) : draft.saved ? (
            <>
              <Check size={14} />
              Đã thực hiện
            </>
          ) : busy ? (
            "Đang chạy…"
          ) : draft.proposal ? (
            draft.tool === "issues_save" ? "Tạo yêu cầu và tuân theo LOOP" : "Thực hiện theo LOOP"
          ) : (
            uiText(`Xác nhận${summary.title}`, displayCopy(summary.title))
          )}
        </button>
      ) : null}
      {answerable ? (
        <div className="proposal-actions">
          <button
            type="button"
            className="quiet-button"
            disabled={busy}
            onClick={() => decide("declined")}
          >
            {draft.proposal.timing === "start" ? "Hãy để trợ lý AI tự làm việc đó" : "Không cần"}
          </button>
          <button
            type="button"
            className="proposal-mute"
            disabled={busy}
            onClick={() => decide("muted")}
          >
            Không đề xuất lại trong cuộc trò chuyện này
          </button>
        </div>
      ) : null}
      {savedIssue?.id &&
      context.onLinkIssue &&
      !context.runId &&
      (savedIssue.projectId || draft.body?.projectId) === context.projectId ? (
        <button
          type="button"
          className="quiet-button"
          disabled={context.issueId === savedIssue.id || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await context.onLinkIssue(savedIssue.id);
            } finally {
              setBusy(false);
            }
          }}
        >
          {context.issueId === savedIssue.id
            ? uiText("Đã được liên kết với phiên hiện tại", "Linked to this conversation")
            : uiText("liên kết với phiên hiện tại", "Link to this conversation")}
        </button>
      ) : null}
    </div>
  );
}
export default function SidePanel({
  chat,
  tab,
  setTab,
  selected,
  setSelected,
  onClose,
}) {
  const [workflows, setWorkflows] = useState([]),
    [runs, setRuns] = useState([]),
    [workflowId, setWorkflowId] = useState(""),
    [name, setName] = useState(""),
    [detail, setDetail] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [openRun, setOpenRun] = useState(null);
  const artifacts = collectArtifacts(chat.session);
  const projectId = chat.session?.projectId || chat.projectId;
  async function load() {
    if (!projectId) {
      setWorkflows([]);
      setRuns([]);
      return;
    }
    try {
      const [w, r] = await Promise.all([
        api(`/api/workflows?projectId=${encodeURIComponent(projectId)}&includeShared=true`),
        api(`/api/runs?projectId=${encodeURIComponent(projectId)}`),
      ]);
      setWorkflows(w || []);
      setRuns(r || []);
      setWorkflowId((current) =>
        w.some((x) => x.id === current) ? current : w[0]?.id || "",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [projectId]);
  useEffect(() => {
    if (
      !runs.some(
        (r) =>
          !["succeeded", "failed", "canceled", "cancelled"].includes(r.status),
      )
    )
      return;
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [
    projectId,
    runs.some(
      (r) =>
        !["succeeded", "failed", "canceled", "cancelled"].includes(r.status),
    ),
  ]);
  async function action(kind) {
    setError("");
    if (!projectId) {
      setError(uiText("Vui lòng nhấp vào tên dự án ở góc trên bên phải để chọn hoặc liên kết dự án.", "Select or bind a project from the top right first."));
      return;
    }
    if (!workflowId || !name.trim()) {
      setError(uiText("Vui lòng điền tên và chọn mẫu quy trình.", "Enter a name and select a LOOP template."));
      return;
    }
    setBusy(true);
    try {
      if (kind === "clone") {
        const source = workflows.find((w) => w.id === workflowId);
        const id = "chat-sop-" + Date.now().toString(36);
        const response = await write("/mcp", {
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: {
            name: "workflows_clone",
            arguments: {
              path: { id: source.id },
              body: { id, name: name.trim(), projectId },
            },
          },
        });
        if (response.error || response.result?.isError)
          throw Error(
            response.error?.message ||
              response.result?.content?.[0]?.text ||
              uiText("Tạo thất bại", "Creation failed"),
          );
        setWorkflowId(id);
      } else {
        const issue = await write("/api/issues", {
          projectId,
          workflowId,
          title: name.trim(),
          description: detail,
        });
        await write(`/api/issues/${encodeURIComponent(issue.id)}/dispatch`, {
          workflowId,
        });
      }
      setName("");
      setDetail("");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function selectRun(run) {
    try {
      const stored = await api(`/api/runs/${encodeURIComponent(run.id)}`);
      setOpenRun(stored);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <aside className="side-panel" aria-label="Sản phẩm và LOOP">
      <header className="panel-tabs">
        <SlidingTabs aria-label="Bảng bên phải">
          <button
            role="tab"
            aria-selected={tab === "files"}
            onClick={() => {
              setTab("files");
              setSelected(null);
            }}
          >
            <Folder size={14} />
            Hiện vật
            {artifacts.length ? (
              <span className="count">{artifacts.length}</span>
            ) : null}
          </button>
          <button
            role="tab"
            aria-selected={tab === "sop"}
            onClick={() => {
              setTab("sop");
              setSelected(null);
            }}
          >
            <GitBranch size={14} />
            LOOP
          </button>
        </SlidingTabs>
        <IconButton label="Đóng thanh bên" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </header>
      <div className="panel-content">
        {selected ? (
          <>
            <button className="back-link" onClick={() => setSelected(null)}>
              ← Tất cả sản phẩm
            </button>
            <ArtifactPreview
              artifact={selected}
              knowledgeReads={selected.knowledgeReads || []}
              attempt={selected.attempt}
            />
            {selected.draft ? (
              <DraftCard
                artifact={selected}
                onApply={chat.readOnly ? null : chat.applyDraft}
                onPreview={() => {}}
              />
            ) : null}
          </>
        ) : tab === "files" ? (
          <>
            <div className="panel-heading">
              <h2>Sản phẩm phiên</h2>
              <small>
                {chat.projects.find((p) => p.id === projectId)?.name ||
                  "Trò chuyện riêng tư"}
              </small>
            </div>
            {!artifacts.length ? (
              <div className="panel-empty">
                <File size={28} />
                <h3>Sản phẩm sẽ được hiển thị tại đây</h3>
                <p>
                  Ảnh, tệp, biểu đồ, mã nguồn và bản nháp LOOP trong cuộc trò chuyện được tự động tập hợp tại đây. Nhấn để xem.
                </p>
              </div>
            ) : (
              <div className="artifact-list">
                {artifacts.map((artifact) => (
                  <button
                    className="artifact-row"
                    key={artifact.id}
                    onClick={() => setSelected(artifact)}
                  >
                    {artifact.mimeType?.startsWith("image/") ? (
                      <FileImage size={19} />
                    ) : artifact.kind === "sop" ? (
                      <GitBranch size={19} />
                    ) : (
                      <File size={19} />
                    )}
                    <span>
                      <strong data-i18n-skip="">{artifact.name}</strong>
                      <small>
                        {artifact.source}
                        {artifact.size
                          ? ` · ${(artifact.size / 1024).toFixed(0)} KB`
                          : ""}
                      </small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="panel-heading">
              <h2>LOOP</h2>
              <IconButton label="Làm mới LOOP và lượt chạy" onClick={() => void load()}>
                <RefreshCw size={16} />
              </IconButton>
            </div>
            <label className="field">
              Dự án
              <div className="project-static">
                <Folder size={14} />
                {chat.projects.find((p) => p.id === projectId)?.name ||
                  uiText("Chưa liên kết dự án", "No project bound")}
              </div>
            </label>
            <label className="field">
              Tên
              <input
                placeholder={uiText("Quy trình mới hoặc việc cần làm lần này", "New LOOP or task name")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field">
              Mô tả
              <textarea
                rows={3}
                placeholder={uiText("Sẽ trở thành mô tả yêu cầu khi được phân phối", "Used as the requirement description when dispatched")}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
              />
            </label>
            <label className="field">
              Mẫu quy trình
              <HarnessSelect
                value={workflowId}
                ariaLabel="Mẫu quy trình"
                onChange={(e) => setWorkflowId(e.target.value)}
                options={workflows.map((w) => ({ value: w.id, label: w.name, asTyped: true }))}
              />
            </label>
            {workflowId ? (
              <button
                className="definition-link"
                onClick={() =>
                  setSelected({
                    id: "workflow-" + workflowId,
                    name:
                      workflows.find((w) => w.id === workflowId)?.name ||
                      uiText("Định nghĩa LOOP", "LOOP definition"),
                    kind: "sop",
                    content: JSON.stringify(
                      workflows.find((w) => w.id === workflowId),
                      null,
                      2,
                    ),
                    source: "LOOP dự án",
                  })
                }
              >
                <ChevronRight size={14} />
                Xem định nghĩa LOOP
              </button>
            ) : null}
            <div className="button-row">
              <button
                disabled={busy}
                className="quiet-button"
                onClick={() => action("clone")}
              >
                Tạo LOOP
              </button>
              <button
                disabled={busy}
                className="primary-button"
                onClick={() => action("dispatch")}
              >
                <Play size={13} />
                {busy ? "Đang xử lý…" : "LOOP điều phối"}
              </button>
            </div>
            {error ? (
              <p role="alert" className="error">
                {error}
              </p>
            ) : null}
            <section className="panel-section">
              <h3>Bản nháp hành động được tạo bởi cuộc trò chuyện</h3>
              {artifacts
                .filter((a) => a.kind === "sop")
                .map((a) => (
                  <DraftCard
                    key={a.id}
                    artifact={a}
                    onApply={async (...args) => {
                      const result = await chat.applyDraft(...args);
                      await load();
                      return result;
                    }}
                    onPreview={setSelected}
                  />
                ))}
              {!artifacts.some((a) => a.kind === "sop") ? (
                <p className="muted">
                  Mô tả LOOP bạn muốn tạo hoặc gửi trong cuộc trò chuyện, nơi bản nháp sẽ chờ xác nhận.
                </p>
              ) : null}
            </section>
            <section className="panel-section">
              <h3>Các lượt chạy của dự án</h3>
              {runs.map((run) => (
                <button
                  className="run-row"
                  key={run.id}
                  onClick={() => selectRun(run)}
                >
                  <span>
                    {run.workflowSnapshot?.name ||
                      workflows.find((w) => w.id === run.workflowId)?.name ||
                      run.workflowId}
                  </span>
                  <small className={`run-status ${run.status}`}>
                    {loopRunStatusLabel(run)}
                  </small>
                </button>
              ))}
              {!runs.length ? (
                <p className="muted">Dự án chưa có lượt chạy nào.</p>
              ) : null}
            </section>
            {openRun ? (
              <section className="panel-section">
                <h3 data-i18n-skip="">{openRun.workflowSnapshot?.name || openRun.id}</h3>
                <p className="muted">{openRun.input}</p>
                {Object.entries(openRun.nodes || {}).map(([id, node]) => (
                  <details key={id}>
                    <summary>
                      {openRun.workflowSnapshot?.nodes?.find((n) => n.id === id)
                        ?.name || id}
                      <small>{loopRunStatusLabel(node, { step: true })}</small>
                    </summary>
                    <pre>{node.output || "Chưa có đầu ra"}</pre>
                  </details>
                ))}
                {openRun.artifacts?.map((a) => (
                  <button
                    key={a.id}
                    className="artifact-row"
                    onClick={() =>
                      setSelected({
                        ...a,
                        mimeType: a.mediaType,
                        kind: a.mediaType === "image/svg+xml" ? "svg" : "code",
                        source: uiText("Sản phẩm đầu ra của lượt chạy LOOP", "LOOP run artifact"),
                        url: `/api/runs/${encodeURIComponent(openRun.id)}/artifacts/${encodeURIComponent(a.id)}`,
                      })
                    }
                  >
                    <File size={16} />
                    {a.name || a.path}
                  </button>
                ))}
              </section>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
