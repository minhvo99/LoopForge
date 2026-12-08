import React, { useEffect, useState } from "react";
import HarnessIcon from "./HarnessIcon";
import { uiText } from "./display-copy.js";
import "./native-approval.css";

// The text the speaker is asked to approve, kept byte-for-byte as the server
// sent it: the server already redacted it, so reformatting could only leak or
// mislead.
export function approvalCommandText(input) {
  const command = input?.command ?? input?.cmd ?? input?.commands;
  if (typeof command === "string") return command;
  if (Array.isArray(command)) return command.map(String).join(" ");
  return JSON.stringify(input, null, 2);
}

export function hasHiddenFields(text) {
  return /\[redacted\]/.test(String(text || ""));
}

const repoWrites = {
  "Thao tác ghi qua GitHub CLI": "GitHub CLI write",
  "Yêu cầu ghi qua GitHub API": "GitHub API write",
  "Thao tác ghi qua GitLab CLI": "GitLab CLI write",
  "Yêu cầu ghi qua GitLab API": "GitLab API write",
  "Thao tác ghi qua Gitea CLI": "Gitea CLI write",
};
const releases = { "Phát hành gói phần mềm": "Publish package", "Đẩy image": "Push container image" };
// The server words every label of an external write in Chinese and appends a
// hidden-fields note to MCP write summaries. English mode rewords both; the
// names the user configured (MCP server and tool) stay as they were named.
const summaryLabels = {
  ...repoWrites,
  "Yêu cầu ghi HTTP": "HTTP write request",
  ...releases,
  "Thay đổi cụm hoặc hạ tầng": "Cluster or infrastructure change",
  "知识库写入操作：": "Knowledge base write: ",
};
const hiddenFieldsNote = /（(\d+) 个字段已隐藏：(.*)）$/;

export function localizedSummary(summary) {
  const text = String(summary || "").trim();
  const note = text.match(hiddenFieldsNote);
  const body = note ? text.slice(0, note.index) : text;
  const prefix = body.includes(" · ") ? undefined : Object.keys(summaryLabels).find((key) => body.startsWith(key));
  const count = note ? Number(note[1]) : 0;
  const translated = (prefix ? summaryLabels[prefix] + body.slice(prefix.length) : body)
    + (note ? ` (${count} hidden field${count === 1 ? "" : "s"}: ${note[2].split("、").join(", ")})` : "");
  return uiText(text, translated);
}

// The summary the server sends names the kind of external write; this only
// words it for the card. It never decides whether the write is allowed.
export function approvalKind(summary) {
  const text = String(summary || "").trim();
  const display = localizedSummary(text);
  if (text.includes(" · "))
    return { kind: uiText("Thao tác ghi qua MCP bên ngoài", "External MCP write"), risk: uiText("Ghi vào hệ thống bên thứ ba qua cổng nền tảng, ảnh hưởng đến dữ liệu trong dịch vụ MCP đó.", "Writes to a third-party system through the platform gateway.") };
  if (text.startsWith("git push"))
    return { kind: "git push", risk: uiText("Đẩy commit cục bộ lên kho mã từ xa. Sau khi đẩy, không thể hoàn tác trên nền tảng.", "Pushes the local commits to the remote repository. LoopForge cannot undo the push.") };
  if (Object.keys(repoWrites).some((prefix) => text.startsWith(prefix)))
    return {
      kind: display,
      summary: display,
      risk: uiText("Tạo hoặc sửa dữ liệu trên kho mã từ xa (PR, Issue, bình luận, Release…). Người khác có thể xem các thay đổi này.", "Creates or modifies records in the remote repository, where other people with access can see them."),
    };
  if (text.startsWith("Yêu cầu ghi HTTP"))
    return { kind: display, summary: display, risk: uiText("Gửi yêu cầu ghi tới dịch vụ bên ngoài, có thể thay đổi dữ liệu từ xa.", "Sends a write request to an external service and may change its data.") };
  if (Object.keys(releases).some((prefix) => text.startsWith(prefix)))
    return { kind: display, summary: display, risk: uiText("Phát hành sản phẩm lên kho bên ngoài hoặc kho image, thường không thể thu hồi.", "Publishes the artifact to an external package or container registry.") };
  if (text.startsWith("Thay đổi cụm hoặc hạ tầng"))
    return { kind: display, summary: display, risk: uiText("Thay đổi tài nguyên của cụm hoặc hạ tầng bên ngoài.", "Changes resources in an external cluster or infrastructure service.") };
  return { kind: uiText("Ghi ra hệ thống bên ngoài", "External write"), risk: uiText("Ghi vào hệ thống bên ngoài sandbox của cuộc trò chuyện này.", "Writes to a system outside this conversation's sandbox.") };
}

function waitedSeconds(item, now) {
  const created = Date.parse(item?.createdAt);
  if (!Number.isFinite(created) || created <= 0) return null;
  const seconds = Math.floor((now - created) / 1000);
  return seconds >= 0 ? seconds : null;
}

// A paused external write, shown where the reply is. The data belongs to
// useNativeApprovals so the status line and the tool rows agree with it.
export default function NativeApprovalPanel({ approvals, onChange }) {
  const items = approvals?.items || [];
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!items.length) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [items.length]);
  const pendingIds = items.map((item) => item.id).join(",");
  useEffect(() => {
    onChange?.();
  }, [pendingIds]);
  const error = approvals?.error || "";
  const expired = approvals?.expired || "";
  const saving = approvals?.saving || "";
  const decide = approvals?.decide;
  if (!items.length && !error && !expired) return null;
  return (
    <section
      className="native-approvals"
      aria-label={uiText("Thao tác ghi bên ngoài chờ phê duyệt", "External writes awaiting approval")}
      aria-live="polite"
      data-count={items.length}
    >
      {items.map((item) => {
        const text = approvalCommandText(item.input);
        const { kind, risk, summary } = approvalKind(item.summary);
        const waited = waitedSeconds(item, now);
        return (
          <div className="native-approval" key={item.id} data-approval-id={item.id} data-tool={item.tool}>
            <div className="native-approval-head">
              <span className="native-approval-badge">{uiText("Chờ phê duyệt", "Awaiting approval")}</span>
              <strong className="native-approval-summary" data-i18n-skip="">{summary || localizedSummary(item.summary) || uiText("Ghi ra hệ thống bên ngoài", "External write")}</strong>
              <span className="native-approval-kind" data-i18n-skip="">{kind}</span>
            </div>
            <div className="native-approval-meta">
              <span className="native-approval-tool" data-i18n-skip="" title={item.tool}>
                {item.tool}
              </span>
              {waited !== null ? (
                <span className="native-approval-wait">{uiText(`已等待 ${waited} 秒`, `Waiting ${waited} ${waited === 1 ? "second" : "seconds"}`)}</span>
              ) : null}
            </div>
            <pre className="native-approval-input" data-i18n-skip="">{text}</pre>
            {hasHiddenFields(text) ? (
              <p className="native-approval-hidden">{uiText("包含已隐藏的敏感字段", "Contains redacted sensitive fields")}</p>
            ) : null}
            <p className="native-approval-risk">
              <HarnessIcon name="warning" size={13} aria-hidden="true" />
              {risk}
            </p>
            <div className="native-approval-actions">
              <button
                type="button"
                className="is-deny"
                disabled={saving === item.id}
                onClick={() => decide?.(item, "deny")}
              >
                {uiText("拒绝", "Reject")}
              </button>
              <button
                type="button"
                className="primary"
                disabled={saving === item.id}
                onClick={() => decide?.(item, "allow")}
              >
                {uiText("批准本次操作", "Approve this action")}
              </button>
            </div>
            <p className="native-approval-expiry">
              {uiText("停止回复、调用取消或等待超时后，本次审批会失效。", "This approval expires when the reply stops, the call is cancelled, or the wait times out.")}
            </p>
          </div>
        );
      })}
      {error ? (
        <p role="alert" className="native-approval-error">
          {error}
        </p>
      ) : null}
      {expired ? (
        <p role="status" className="native-approval-expired">
          {expired}
        </p>
      ) : null}
    </section>
  );
}
