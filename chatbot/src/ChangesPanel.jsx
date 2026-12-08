import { useEffect, useRef, useState } from "react";
import HarnessIcon from "./HarnessIcon";
import { IconButton } from "./ui";
import { branchCompareUrl } from "./changes";
import { isWorkflowDocument } from "./platform.js";
import { uiText } from "./display-copy.js";
import "./changes-panel.css";

// Rendering a huge generated file line by line is slower than it is useful.
const MAX_LINES = 2000;
const NO_FILES = [];

function diffRows(patch) {
  const rows = [];
  for (const hunk of patch?.hunks || []) {
    rows.push({ kind: "hunk", header: hunk.header, section: hunk.section });
    for (const line of hunk.lines || []) rows.push(line);
  }
  return rows;
}

function DiffLine({ line }) {
  return (
    <div className={`diff-line is-${line.kind}`}>
      <span className="diff-no" aria-hidden="true">
        {line.kind === "add" ? "" : line.oldNo || ""}
      </span>
      <span className="diff-no" aria-hidden="true">
        {line.kind === "del" ? "" : line.newNo || ""}
      </span>
      <span className="diff-mark" aria-hidden="true">
        {line.kind === "add" ? "+" : line.kind === "del" ? "-" : ""}
      </span>
      <span className="diff-text">{line.text || " "}</span>
    </div>
  );
}

function FileRow({ file, selected, onSelect }) {
  return (
    <button
      type="button"
      className={`change-row ${selected ? "is-selected" : ""}`}
      onClick={onSelect}
      data-i18n-skip-attrs="title"
      title={file.path}
      aria-current={selected ? "true" : undefined}
    >
      <span className={`change-status is-${file.status}`} aria-label={file.label}>
        {file.status}
      </span>
      <span className="change-copy">
        <strong data-i18n-skip="">{file.name}</strong>
        <small data-i18n-skip={file.dir || file.repository ? "" : undefined}>{file.dir || file.repository || "Thư mục gốc của không gian làm việc"}</small>
      </span>
      <span className="change-stat">
        {file.additions ? <i className="is-add">+{file.additions}</i> : null}
        {file.deletions ? <i className="is-del">−{file.deletions}</i> : null}
        {file.untracked ? <i className="is-new">Chưa theo dõi</i> : null}
      </span>
      <HarnessIcon name="chevron-right" size={13} className="change-row-arrow" />
    </button>
  );
}

// What the empty state has to explain: this view only reads the working tree,
// so a session that committed or pushed still shows nothing here. Naming the
// branches and linking to the code host keeps that case from looking like a broken panel.
function BranchEntry({ repository }) {
  const compareUrl = branchCompareUrl(repository);
  if (!repository?.workBranch) return null;
  return (
    <>
      <small className="changes-branch">
        {uiText("工作分支 ", "Work branch ")}<code data-i18n-skip="">{repository.workBranch}</code>
        {repository.baseBranch && repository.baseBranch !== repository.workBranch ? (
          <>
            {uiText("，基线 ", ", base ")}<code data-i18n-skip="">{repository.baseBranch}</code>
          </>
        ) : null}
      </small>
      {compareUrl ? (
        <a
          className="changes-branch-link"
          href={compareUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <HarnessIcon name="preview-expand" size={13} />
          Kiểm tra sự thay đổi của nhánh này trong kho mã
        </a>
      ) : null}
    </>
  );
}

function EmptyChanges({ repository }) {
  return (
    <div className="changes-empty">
      <HarnessIcon name="git" size={24} />
      <p>Không gian làm việc không có thay đổi chưa commit.</p>
      {repository?.workBranch ? null : (
        <small>Các tệp do trợ lý viết hoặc được sửa đổi bằng lệnh sẽ xuất hiện ở đây, với số liệu thống kê theo thời gian thực liên quan đến HEAD.</small>
      )}
      <small>Các thay đổi đã commit hoặc được đẩy không được tính ở đây.</small>
      <BranchEntry repository={repository} />
    </div>
  );
}

// The "改动" view of the conversation side panel: every file the agent touched
// in the workspace, with a line-by-line diff. The workspace git state is the
// source of truth, so files changed by shell commands show up too.
export default function ChangesPanel({ changes, onPrepareWorkflowDraft }) {
  const [selectedPath, setSelectedPath] = useState("");
  const [patches, setPatches] = useState({});
  const [loadingPath, setLoadingPath] = useState("");
  const [error, setError] = useState("");
  const inflight = useRef(new Set());
  const files = changes?.files || NO_FILES;
  const selected = files.find((file) => file.path === selectedPath) || null;
  const loadFile = changes?.loadFile;
  // The run records its own branches; the workspace payload only carries names.
  const repository = changes?.repositories?.[0] || null;

  useEffect(() => {
    if (selectedPath && !selected) setSelectedPath("");
  }, [selectedPath, selected]);

  useEffect(() => {
    if (!selected || selected.patch || patches[selected.path]) return;
    if (inflight.current.has(selected.path)) return;
    if (!loadFile) return;
    inflight.current.add(selected.path);
    setLoadingPath(selected.path);
    setError("");
    loadFile(selected)
      .then((patch) => {
        setPatches((previous) => ({ ...previous, [selected.path]: patch }));
      })
      .catch((reason) => setError(reason.message))
      .finally(() => {
        inflight.current.delete(selected.path);
        setLoadingPath("");
      });
  }, [selected, patches, loadFile]);

  const status = changes?.status || "idle";
  const toolbar = (
    <div className="changes-toolbar">
      <span className="changes-summary">
        {files.length ? (
          <>
            <strong>{files.length}</strong>{uiText(" 个文件", files.length === 1 ? " file" : " files")}
            <i className="is-add">+{changes.additions || 0}</i>
            <i className="is-del">−{changes.deletions || 0}</i>
          </>
        ) : (
          "So với HEAD"
        )}
      </span>
      <IconButton label="Làm mới các thay đổi" onClick={changes?.refresh}>
        <HarnessIcon name="refresh" size={14} />
      </IconButton>
    </div>
  );

  if (selected) {
    const patch = selected.patch || patches[selected.path] || null;
    const rows = diffRows(patch);
    const shown = rows.length > MAX_LINES ? rows.slice(0, MAX_LINES) : rows;
    return (
      <div className="changes-panel is-detail">
        <div className="changes-detail-bar">
          <button
            type="button"
            className="changes-back"
            onClick={() => setSelectedPath("")}
          >
            <HarnessIcon name="chevron-left" size={13} />
            <span>Quay lại danh sách thay đổi</span>
          </button>
          <span className="changes-detail-path" data-i18n-skip="" title={selected.path}>
            {selected.path}
          </span>
          {onPrepareWorkflowDraft && patch && !patch.binary && selected.status !== "D" && isWorkflowDocument(selected.path) ? (
            <button type="button" className="changes-back" onClick={() => onPrepareWorkflowDraft({ workspacePath: selected.path })}>
              <HarnessIcon name="workflow" size={13} />
              <span>存为流程草稿</span>
            </button>
          ) : null}
        </div>
        <div className="changes-diff">
          {loadingPath === selected.path ? (
            <p className="changes-note">Đọc thay đổi...</p>
          ) : error ? (
            <p className="changes-note is-error" role="alert">
              {error}
            </p>
          ) : !patch ? (
            <p className="changes-note">
              Tệp này không có thay đổi văn bản hiển thị (có thể tệp nhị phân quá lớn hoặc nội dung quá lớn).
            </p>
          ) : patch.binary ? (
            <p className="changes-note">File nhị phân, không thể hiển thị từng dòng.</p>
          ) : rows.length ? (
            <>
              {selected.untracked ? (
                <p className="changes-note">
                  File này chưa được tích hợp vào git, bên dưới là nội dung đầy đủ của nó.
                </p>
              ) : null}
              <div className="diff-body" data-i18n-skip="">
                {shown.map((row, index) =>
                  row.kind === "hunk" ? (
                    <div className="diff-hunk" key={`h${index}`}>
                      <span>{row.header}</span>
                      {row.section ? <em>{row.section}</em> : null}
                    </div>
                  ) : (
                    <DiffLine key={`l${index}`} line={row} />
                  ),
                )}
              </div>
              {rows.length > shown.length ? (
                <p className="changes-note">
                  {uiText(`改动较大，仅展示前 ${MAX_LINES} 行（共 ${rows.length} 行）。`, `Showing the first ${MAX_LINES} of ${rows.length} lines.`)}
                </p>
              ) : null}
            </>
          ) : (
            <p className="changes-note">Tệp này không có sự khác biệt về nội dung.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="changes-panel">
      {toolbar}
      {changes?.warning ? (
        <p className="changes-note is-error" role="alert">
          {changes.warning}
        </p>
      ) : null}
      {status === "loading" ? (
        <p className="changes-note">Đọc các thay đổi của không gian làm việc...</p>
      ) : status === "unavailable" || status === "error" ? (
        <div className="changes-empty">
          <HarnessIcon name="git" size={24} />
          <p>{changes?.reason || "Không gian làm việc không khả dụng."}</p>
          <small>Sau khi có không gian làm việc, những thay đổi cho phiên này sẽ được hiển thị tại đây.</small>
          {status === "unavailable" ? <BranchEntry repository={repository} /> : null}
        </div>
      ) : status === "idle" ? (
        <div className="changes-empty">
          <HarnessIcon name="git" size={24} />
          <p>Chưa có không gian làm việc cho phiên này.</p>
          <small>Sau khi trợ lý bắt đầu thay đổi mã, các thay đổi sẽ xuất hiện ở đây.</small>
        </div>
      ) : files.length ? (
        <div className="changes-list" role="list">
          {files.map((file) => (
            <FileRow
              key={file.path}
              file={file}
              selected={file.path === selectedPath}
              onSelect={() => setSelectedPath(file.path)}
            />
          ))}
        </div>
      ) : changes?.gitUnavailable ? null : (
        <EmptyChanges repository={repository} />
      )}
      {changes?.truncated ? (
        <p className="changes-note">
          Nội dung được sửa đổi vượt quá giới hạn xem trước và số liệu thống kê số dòng của một số tệp có thể không đầy đủ.
        </p>
      ) : null}
      <p className="changes-footnote">
        Chỉ tính các thay đổi chưa commit liên quan đến HEAD, bao gồm các tệp được sửa đổi bằng lệnh; vui lòng kiểm tra từng mục trước khi gửi MR.
      </p>
    </div>
  );
}
