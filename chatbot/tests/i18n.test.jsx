import React from "react";
import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

afterEach(cleanup);

test("Vietnamese UI follows React updates while preserving conversation content", async () => {
  localStorage.setItem("loopforge.lang", "vi");
  await import("../../web/boot.js");
  await import("../../web/i18n-vi.js");
  await import("../../web/i18n.js");
  function Panel({ busy = false }) {
    return <><button>{busy ? "停止" : "发送"}</button><span>添加一个执行器即可开始对话</span><div className="user-bubble">保存</div><div className="markdown">保存</div></>;
  }
  const view = render(<Panel />);
  await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("Gửi"));
  await waitFor(() => expect(screen.getByText("Thêm trình thực thi để bắt đầu trò chuyện")).toBeInTheDocument());
  view.rerender(<Panel busy />);
  await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("Dừng"));
  expect(view.container.querySelector(".user-bubble")).toHaveTextContent("保存");
  expect(view.container.querySelector(".markdown")).toHaveTextContent("Lưu");
  view.unmount();
  localStorage.removeItem("loopforge.lang");
});

test("Vietnamese also reaches the scheduled prompt editor inside its shadow root", async () => {
  localStorage.setItem("loopforge.lang", "vi");
  await import("../../web/boot.js");
  await import("../../web/i18n-vi.js");
  await import("../../web/i18n.js");
  const { mountPromptEditor } = await import("../src/prompt-editor-entry.jsx");
  const host = document.createElement("div");
  document.body.append(host);
  const editor = mountPromptEditor(host, { value: { projectId: "", text: "用户自己的提示词", references: [] }, onChange() {}, onError() {} });
  try {
    await waitFor(() => expect(host.shadowRoot.querySelector("label").textContent).not.toMatch(/[\u3400-\u9fff]/));
    expect(host.shadowRoot.querySelector("textarea").value).toBe("用户自己的提示词");
    expect(host.shadowRoot.querySelector("textarea").placeholder).not.toMatch(/[\u3400-\u9fff]/);
    editor.setValue({ projectId: "", text: "用户自己的提示词", references: [], readOnly: true });
    await waitFor(() => expect(host.shadowRoot.querySelector("footer").textContent).not.toMatch(/[\u3400-\u9fff]/));
  } finally {
    editor.destroy();
    host.remove();
  }
});


test("Vietnamese assistant prose is localized while code and copied source retain their contents", async () => {
  localStorage.setItem("loopforge.lang", "vi");
  await import("../../web/boot.js");
  await import("../../web/i18n-vi.js");
  await import("../../web/i18n.js");
  const { RichContent } = await import("../src/RichContent.jsx");
  const source = "请先登录后使用 AI 助手\n\n`保存`\n\n```sh\necho 保存\n```";
  const view = render(<RichContent message={source} />);
  await waitFor(() => expect(view.container.querySelector("p").textContent).not.toMatch(/[\u3400-\u9fff]/));
  expect(view.container.querySelector("code")).toHaveTextContent("保存");
  expect(view.container.querySelector("pre")).toHaveTextContent("echo 保存");
});
