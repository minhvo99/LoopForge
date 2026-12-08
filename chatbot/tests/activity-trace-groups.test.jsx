import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import ActivityTrace, { ReplyTimeline } from "../src/ActivityTrace.jsx";
import { SubagentSession } from "../src/SubagentSession.jsx";
import { collectSubagents, mergeActivity } from "../src/activity.js";

const start = "2026-01-01T00:00:00Z";
const finish = "2026-01-01T00:01:05Z";
const tool = (id, detail, extra = {}) => ({
  id,
  kind: "tool",
  tool: "Bash",
  detail,
  startedAt: start,
  finishedAt: finish,
  ...extra,
});

describe("Codex-style activity trace", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("loads deferred steps on open and as the reader approaches the end of a page", async () => {
    const user = userEvent.setup();
    const observe = vi.fn();
    const disconnect = vi.fn();
    let nextPage;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback) { nextPage = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    const child = { kind: "tool", tool: "Agent", id: "agent" };
    const completed = { kind: "toolDone", id: "agent", outcome: "completed" };
    const loadActivity = vi.fn()
      .mockRejectedValueOnce(Error("读取失败"))
      .mockResolvedValueOnce({ events: [child, { kind: "tool", id: "one", tool: "Bash", detail: "first command" }], next: 1 })
      .mockResolvedValueOnce({ events: [completed, { kind: "tool", id: "two", tool: "Bash", detail: "second command" }] });
    const steps = mergeActivity([], [{ data: child }, { data: completed }]);
    const view = render(<ReplyTimeline steps={steps} startedAt={start} finishedAt={finish}
      deferredActivity={{ sessionId: "s1", index: 42, activityRef: "saved", loadActivity }} />);
    expect(loadActivity).not.toHaveBeenCalled();
    await user.click(view.container.querySelector("summary"));
    expect(await screen.findByRole("alert")).toHaveTextContent("读取失败");
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(loadActivity).toHaveBeenCalledTimes(2);
    expect(loadActivity).toHaveBeenLastCalledWith("s1", 42, "saved", 0, undefined);
    expect(await screen.findByText("first command")).toBeInTheDocument();
    expect(observe).toHaveBeenCalledTimes(1);
    act(() => nextPage([{ isIntersecting: false }]));
    expect(loadActivity).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("second command")).toBeNull();
    expect(screen.getByText("已完成", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("已中断", { exact: true })).toBeNull();
    act(() => nextPage([{ isIntersecting: true }]));
    expect(loadActivity).toHaveBeenLastCalledWith("s1", 42, "saved", 1, undefined);
    expect(await screen.findByText("second command")).toBeInTheDocument();
    expect(screen.getByText("first command")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "加载更多执行过程" })).toBeNull();
  });

  test("a subagent loads only its dispatch pages and shows the archived report", async () => {
    let nextPage;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback) { nextPage = callback; }
      observe() {}
      disconnect() {}
    });
    const child = { kind: "tool", tool: "Agent", id: "agent", detail: "Assignment" };
    const completed = { kind: "toolDone", id: "agent", outcome: "completed" };
    const [agent] = collectSubagents([{role: "assistant", activityRef: "r", activity: [child, completed]}]);
    const loadActivity = vi.fn()
      .mockResolvedValueOnce({ events: [child, { kind: "agentText", parent: "agent", text: "Checking the files" }], next: 5 })
      .mockResolvedValueOnce({ events: [{ ...completed, output: "Full archived report" }] });
    render(<SubagentSession agent={agent} sessionId="s" loadActivity={loadActivity} />);
    expect(await screen.findByText("Assignment")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "子 Agent 汇报" })).toBeNull();
    act(() => nextPage([{ isIntersecting: true }]));
    expect(await screen.findByText("Full archived report")).toBeInTheDocument();
    expect(loadActivity.mock.calls).toEqual([["s", 0, "r", 0, "agent"], ["s", 0, "r", 5, "agent"]]);
  });

  test("Docker build progress updates one visible row and settles on completion", () => {
    const build = { kind: "tool", tool: "workspace_docker_build", id: "build", at: start };
    let detail = "Đọc thông tin image cơ sở";
    let steps = mergeActivity([], [{ data: { ...build, detail } }]);
    const view = render(<ReplyTimeline steps={steps} startedAt={start} live />);
    expect(screen.getByText("Xây dựng hình ảnh Docker")).toBeVisible();
    expect(screen.getByText(detail)).toBeVisible();

    for (const stage of ["mcp__server", "agentflow__runtime"]) {
      const nextDetail = `执行 Dockerfile 阶段 ${stage} 的第 2/2 步`;
      steps = mergeActivity(steps, [{ data: { ...build, detail: nextDetail } }]);
      view.rerender(<ReplyTimeline steps={steps} startedAt={start} live />);
      expect(screen.getAllByText("Xây dựng hình ảnh Docker")).toHaveLength(1);
      expect(screen.getByText(nextDetail)).toBeVisible();
      expect(screen.queryByText(detail)).toBeNull();
      detail = nextDetail;
    }

    const done = mergeActivity(steps, [{ data: { kind: "toolDone", id: "build", at: finish } }]);
    view.rerender(<ReplyTimeline steps={done} startedAt={start} live />);
    expect(screen.getByText("Hình ảnh Docker được xây dựng")).toBeVisible();
  });

  test("the running round lists every step and folds once it finishes", async () => {
    const steps = [
      { id: "t1", kind: "text", text: "Trước tiên kiểm tra mã giao diện của bảng làm rõ yêu cầu." },
      tool("a", "grep -rn ModelPicker src"),
      tool("b", "npm test", { finishedAt: null }),
    ];
    const view = render(
      <ReplyTimeline steps={steps} startedAt={start} finishedAt={finish} live />,
    );
    // The progress note sits in the conversation, not inside a fold.
    expect(screen.getByText("Trước tiên kiểm tra mã giao diện của bảng làm rõ yêu cầu.")).toBeVisible();
    // Like Codex, the running round has no title; its steps scroll in a box
    // that follows the newest one.
    expect(screen.queryByText("Đang chạy lệnh")).toBeNull();
    expect(screen.getByText("grep -rn ModelPicker src")).toBeInTheDocument();
    expect(screen.getByText("Đang chạy")).toBeInTheDocument();
    expect(
      view.container.querySelector('.execution-scroll[data-follow="true"]'),
    ).not.toBeNull();
    // A finished command that took a while says so in its row.
    expect(screen.getByText("Đã chạy trong 1 phút 5 giây")).toBeInTheDocument();

    const done = [
      ...steps.slice(0, 2),
      tool("b", "npm test", { failed: true }),
      { id: "t2", kind: "text", text: "Kết luận" },
    ];
    view.rerender(
      <ReplyTimeline steps={done} startedAt={start} finishedAt={finish} />,
    );
    // A finished reply folds the whole process into its elapsed time.
    expect(screen.getByText(/已处理 /)).toBeInTheDocument();
    expect(screen.queryByText("Trước tiên kiểm tra mã giao diện của bảng làm rõ yêu cầu.")).toBeNull();
    expect(screen.queryByText("grep -rn ModelPicker src")).toBeNull();

    // Opening it shows every note and step, each round expanded.
    const user = userEvent.setup();
    await user.click(screen.getByText(/已处理 /));
    expect(screen.getByText("Trước tiên kiểm tra mã giao diện của bảng làm rõ yêu cầu.")).toBeInTheDocument();
    expect(screen.getByText("Đã chạy lệnh")).toBeInTheDocument();
    expect(screen.getByText("grep -rn ModelPicker src")).toBeInTheDocument();
    expect(screen.getByText("npm test")).toBeInTheDocument();
    // An opened round scrolls inside a fixed height, without following.
    expect(
      view.container.querySelector(".execution-group-body .execution-scroll"),
    ).not.toBeNull();

    // Folding a round keeps its failures visible.
    await user.click(screen.getByText("Đã chạy lệnh"));
    expect(screen.queryByText("grep -rn ModelPicker src")).toBeNull();
    expect(screen.getByText("1 bước thất bại")).toBeInTheDocument();
    expect(screen.getByText("npm test")).toBeInTheDocument();
  });

  test("a new paragraph closes the previous round while still streaming", () => {
    const steps = [
      { id: "t1", kind: "text", text: "Bước thứ nhất" },
      tool("a", "pwd"),
      tool("b", "ls"),
      { id: "t2", kind: "text", text: "Bước thứ hai" },
      tool("c", "cat a.js", { finishedAt: null }),
    ];
    render(<ReplyTimeline steps={steps} startedAt={start} live />);
    expect(screen.getByText("Đã chạy lệnh")).toBeInTheDocument();
    expect(screen.queryByText("pwd")).toBeNull();
    // A round with one step is shown as that step.
    expect(screen.getByText("cat a.js")).toBeInTheDocument();
    expect(screen.getByText(/正在处理/)).toBeInTheDocument();
  });

  test("the elapsed time and its line head the reply, running or finished", () => {
    const steps = [
      { id: "t1", kind: "text", text: "Bước thứ nhất" },
      tool("a", "pwd", { finishedAt: null }),
    ];
    const order = (container) =>
      [...container.querySelectorAll(".execution-summary-row, .reply-divider, .execution-body")]
        .map((el) => el.className.split(" ")[0]);
    const view = render(<ReplyTimeline steps={steps} startedAt={start} live />);
    expect(order(view.container)).toEqual([
      "execution-summary-row",
      "reply-divider",
      "execution-body",
    ]);
    view.rerender(
      <ReplyTimeline
        steps={[...steps.slice(0, 1), tool("a", "pwd"), { id: "t2", kind: "text", text: "Kết luận" }]}
        startedAt={start}
        finishedAt={finish}
      />,
    );
    // The line stays visible under the folded elapsed time.
    const divider = view.container.querySelector("summary .reply-divider");
    expect(divider).not.toBeNull();
    expect(divider.previousElementSibling.className).toBe("execution-summary-row");
  });

  test("history without progress notes opens as one round", async () => {
    const steps = [
      { id: "th", kind: "thinking", text: "Phân tích", startedAt: start, finishedAt: finish },
      tool("a", "pwd"),
      { id: "r", kind: "tool", tool: "Read", detail: "/tmp/a.js", startedAt: start, finishedAt: finish },
    ];
    render(<ActivityTrace steps={steps} startedAt={start} finishedAt={finish} />);
    expect(screen.queryByText("Chạy lệnh, đọc file")).toBeNull();
    await userEvent.setup().click(screen.getByText(/已处理 /));
    expect(screen.getByText("Chạy lệnh, đọc file")).toBeInTheDocument();
    expect(screen.getByText("pwd")).toBeInTheDocument();
  });

  test("a round that only thought folds into one line while running", async () => {
    const steps = [
      { id: "th", kind: "thinking", text: "The user picked option A", startedAt: start, finishedAt: finish },
      { id: "t1", kind: "text", text: "Được, thực hiện theo A." },
      tool("a", "pwd", { finishedAt: null }),
    ];
    render(<ReplyTimeline steps={steps} startedAt={start} live />);
    expect(screen.getByText("Suy nghĩ")).toBeInTheDocument();
    expect(screen.queryByText("The user picked option A")).toBeNull();
    await userEvent.setup().click(screen.getByText("Suy nghĩ"));
    expect(screen.getByText("The user picked option A")).toBeInTheDocument();
  });
});
