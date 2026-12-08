import React, { useEffect, useState } from "react";
import HarnessIcon from "./HarnessIcon";
import { api } from "./api";
import { uiText } from "./display-copy.js";
import { Dialog } from "./ui";
export function issueHref(id, projectId) {
  return `/?projectId=${encodeURIComponent(projectId)}&issueId=${encodeURIComponent(id)}#/issues`;
}
export default function IssueContext({
  chat,
  open: controlledOpen,
  onClose,
  hideTrigger = false,
}) {
  const [issue, setIssue] = useState(null),
    [lookupUnavailable, setLookupUnavailable] = useState(false),
    [internalOpen, setInternalOpen] = useState(false),
    [query, setQuery] = useState(""),
    [rows, setRows] = useState([]),
    [next, setNext] = useState(0),
    [loading, setLoading] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const open = controlledOpen ?? internalOpen;
  const issueUnavailable =
    (!!chat.session?.issueUnavailable &&
      (!chat.activeId || chat.session?.id === chat.activeId)) ||
    lookupUnavailable;
  const unavailable =
    !chat.projectId ||
    chat.busy ||
    (chat.activeId && !chat.session) ||
    chat.session?.shared ||
    chat.readOnly;
  function close() {
    setInternalOpen(false);
    setQuery("");
    onClose?.();
  }
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  useEffect(() => {
    let current = true;
    setIssue(null);
    setLookupUnavailable(false);
    if (chat.issueId && !chat.session?.issueUnavailable && (open || !hideTrigger))
      api(`/api/issues/${encodeURIComponent(chat.issueId)}`)
        .then((data) => {
          if (current) setIssue(data.issue || data);
        })
        .catch((err) => {
          if (current && (err?.status === 404 || err?.status === 403))
            setLookupUnavailable(true);
        });
    return () => {
      current = false;
    };
  }, [chat.issueId, chat.activeId, chat.session?.issueUnavailable, open, hideTrigger]);
  useEffect(() => {
    if (!open || unavailable) return;
    let current = true;
    setRows([]);
    setError("");
    setNext(0);
    setLoading(true);
    const timer = setTimeout(() => {
      api(
        "/api/assistant/references?" +
          new URLSearchParams({
            projectId: chat.projectId,
            type: "issue",
            q: query,
          }),
      )
        .then((data) => {
          if (current) {
            setRows(data.items || data);
            setNext(data.nextOffset || 0);
          }
        })
        .catch((e) => {
          if (current) setError(e.message);
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, chat.projectId, query, unavailable]);
  async function choose(id) {
    if (unavailable || saving) return;
    setSaving(true);
    try {
      if (await chat.linkIssue(id)) {
        close();
        setQuery("");
      }
    } finally {
      setSaving(false);
    }
  }
  async function more() {
    if (unavailable || loading) return;
    setLoading(true);
    try {
      const data = await api(
        "/api/assistant/references?" +
          new URLSearchParams({
            projectId: chat.projectId,
            type: "issue",
            q: query,
            offset: String(next),
          }),
      );
      setRows((old) => [...old, ...(data.items || data)]);
      setNext(data.nextOffset || 0);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      {!hideTrigger ? (
        <>
          <button
            type="button"
            className={`context-pill issue-context${issueUnavailable ? " is-unavailable" : ""}`}
            title={
              chat.session?.shared
                ? uiText("Yêu cầu liên quan đến lần chạy hiện tại", "Requirement linked by this run")
                : issueUnavailable
                  ? uiText("原关联需求不可用，点击重新关联或解除关联", "Linked requirement unavailable; click to relink or unlink")
                  : uiText("Gắn với yêu cầu chính của phiên họp hiện tại; các tài liệu tham khảo @ khác chỉ áp dụng cho tin nhắn hiện tại", "Link a primary requirement to this conversation; other @mentions apply only to one message")
            }
            disabled={unavailable}
            onClick={() => setInternalOpen(true)}
          >
            <HarnessIcon name={issueUnavailable ? "warning" : "doc"} size={14} />
            <span data-i18n-skip={chat.issueId && !issueUnavailable ? "" : undefined}>
              {issueUnavailable ? "关联需求不可用" : chat.issueId ? issue?.title || chat.issueId : "Yêu cầu liên kết"}
            </span>
          </button>
          {chat.issueId && !issueUnavailable ? (
            <a
              className="issue-open"
              href={issueHref(chat.issueId, chat.projectId)}
              target="_blank"
              rel="noreferrer"
              title={uiText("Mở các yêu cầu liên quan", "Open linked requirement")}
              aria-label={uiText("Mở các yêu cầu liên quan", "Open linked requirement")}
            >
              <HarnessIcon name="preview-expand" size={13} />
            </a>
          ) : null}
        </>
      ) : null}
      {open ? (
        <Dialog title="Yêu cầu chính của phiên" onClose={close}>
          <div className="issue-selector">
            <p className="issue-selector-desc">
              主需求可选。关联后，对话会读取该需求的最新内容。
            </p>
            {issueUnavailable ? (
              <div className="issue-current-card is-unavailable">
                <div className="issue-current-main">
                  <span className="issue-current-icon" aria-hidden="true">
                    <HarnessIcon name="warning" size={14} interactive={false} />
                  </span>
                  <p role="status">原关联需求已不可用。可解除关联，也可选择其他需求。</p>
                </div>
                <button
                  type="button"
                  className="quiet-button issue-unlink-btn"
                  disabled={unavailable || saving}
                  onClick={() => choose("")}
                >
                  {saving ? "解除中…" : "Tách rời"}
                </button>
              </div>
            ) : chat.issueId ? (
              <div className="issue-current-card">
                <div className="issue-current-main">
                  <span className="issue-current-icon" aria-hidden="true">
                    <HarnessIcon name="doc" size={14} interactive={false} />
                  </span>
                  <div className="issue-current-meta">
                    <span className="issue-current-label">已关联</span>
                    <a
                      className="issue-current-link"
                      href={issueHref(chat.issueId, chat.projectId)}
                      target="_blank"
                      rel="noreferrer"
                      data-i18n-skip=""
                    >
                      <span>{issue?.title || chat.issueId}</span>
                      <HarnessIcon name="preview-expand" size={12} interactive={false} aria-hidden="true" />
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  className="quiet-button issue-unlink-btn"
                  disabled={unavailable || saving}
                  onClick={() => choose("")}
                >
                  {saving ? "解除中…" : "Tách rời"}
                </button>
              </div>
            ) : null}
            <div className="dialog-search issue-search-box">
              <HarnessIcon name="search" size={16} interactive={false} aria-hidden="true" />
              <input
                autoFocus
                aria-label={uiText("Tìm kiếm yêu cầu liên quan", "Search requirements")}
                placeholder={uiText("Tìm kiếm yêu cầu cho dự án hiện tại…", "Search requirements in this project…")}
                value={query}
                disabled={unavailable || saving}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className="issue-search-clear"
                  aria-label="Xóa tìm kiếm"
                  title="Xóa tìm kiếm"
                  disabled={unavailable || saving}
                  onClick={() => setQuery("")}
                >
                  <HarnessIcon name="close" size={13} interactive={false} />
                </button>
              ) : null}
            </div>
            {rows.length ? (
              <div className="issue-options">
                {rows.map((row) => {
                  const selected = chat.issueId === row.id && !issueUnavailable;
                  return (
                    <button
                      type="button"
                      key={row.id}
                      className={selected ? "is-selected" : undefined}
                      disabled={unavailable || saving}
                      onClick={() => choose(row.id)}
                      aria-pressed={selected}
                    >
                      <span className="issue-option-icon" aria-hidden="true">
                        <HarnessIcon name="doc" size={15} interactive={false} />
                      </span>
                      <span data-i18n-skip="">
                        <strong>{row.name}</strong>
                        <small>{row.id}</small>
                      </span>
                      {selected ? (
                        <span className="issue-option-badge">
                          <HarnessIcon name="check" size={12} interactive={false} />
                          已关联
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {loading ? (
              <p className="issue-selector-status" role="status">
                <HarnessIcon name="arc-spinner" size={14} motion="busy" interactive={false} aria-hidden="true" />
                <span>正在查找…</span>
              </p>
            ) : null}
            {!loading && !rows.length && !error ? (
              <p className="issue-selector-empty">没有匹配的需求；可先在聊天中创建或导入。</p>
            ) : null}
            {error ? <p className="chat-error issue-selector-error" role="alert">{error}</p> : null}
            {next ? (
              <button
                type="button"
                className="quiet-button issue-load-more"
                disabled={loading || unavailable || saving}
                onClick={more}
              >
                Tải thêm
              </button>
            ) : null}
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
