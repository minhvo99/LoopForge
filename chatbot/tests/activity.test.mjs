import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mergeEvents } from "../src/api.js";
import {
  groupNodeActivity,
  nodeActivityStep,
  nodeConversationItems,
} from "../src/node-conversation.js";
import {
  mergeActivity,
  savedActivity,
  activityFace,
  activityForReply,
  generationStored,
  activityTarget,
  thoughtLine,
  hasTextSegments,
  replyBlocks,
  trailingReply,
  finalReply,
  traceBlocks,
  activityGroupSummary,
  activityGroupKind,
  streamingAnswerOpen,
} from "../src/activity.js";
const event = (sequence, data) => ({ sequence, data });
test("ordered thoughts, tool updates and completion survive incremental batches without mutating prior state", () => {
  const first = mergeEvents({}, [
    event(1, { kind: "thinkingStart", at: "2026-10-27T10:00:00Z" }),
    event(2, { kind: "thinking", text: "Kiểm tra dự án" }),
    event(3, { kind: "tool", id: "one", tool: "Bash" }),
  ]);
  const second = mergeEvents(first, [
    event(4, {
      kind: "tool",
      id: "one",
      tool: "Bash",
      detail: "go test ./...",
    }),
    event(5, {
      kind: "toolDone",
      id: "one",
      failed: true,
      at: "2026-10-27T10:00:04Z",
    }),
    event(6, { kind: "thinkingStart" }),
    event(7, { kind: "thinking", text: "Khắc phục nguyên nhân thất bại" }),
  ]);
  assert.deepEqual(
    second.activity.map((s) => s.kind),
    ["thinking", "tool", "thinking"],
  );
  assert.equal(second.activity[1].detail, "go test ./...");
  assert.equal(second.activity[1].failed, true);
  assert.equal(first.activity[1].detail, "");
  assert(!first.activity[1].finishedAt);
});
test("activity summaries replace internal tool names with readable subjects while retaining raw detail", () => {
  const tool = {
    kind: "tool",
    tool: "mcp__agentflow_session__agentflow__workflows_list",
    detail: "mcp__agentflow_session__agentflow__workflows_list",
  };
  assert.equal(activityFace(tool).kind, "workflow");
  assert.match(activityFace(tool).done, /LOOP/);
  assert.equal(activityTarget(tool), "");
  const schema = {
    kind: "tool",
    tool: "workbench_tool_schema",
    detail: "issues_save",
  };
  assert.equal(activityFace(schema).done, "Đã xem mô tả công cụ");
  assert.equal(activityTarget(schema), "");
  const open = {
    kind: "tool",
    tool: "mcp__agentflow_session__workbench_workspace_open",
    detail: '{"sandboxProfileId":"generic-docker"}',
  };
  assert.equal(activityFace(open).done, "Đã mở không gian làm việc");
  assert.equal(activityTarget(open), "generic-docker");
  const delivery = {
    kind: "tool",
    tool: "workbench_delivery_register",
    detail: '{"urls":["https://github.com/a/b/pull/1"],"title":"修复登录按钮文案"}',
  };
  assert.equal(activityFace(delivery).done, "Đăng ký bàn giao");
  assert.equal(activityTarget(delivery), "Sửa nội dung nút đăng nhập");
  const publish = {
    kind: "tool",
    tool: "mcp__agentflow_session__workbench_publish_artifact",
    detail: '{"path":"reports/demo.html"}',
  };
  assert.equal(activityFace(publish).done, "Sản phẩm đã ra mắt");
  assert.equal(activityTarget(publish), "reports/demo.html");
  const read = {
    kind: "tool",
    tool: "Read",
    detail: '{"file_path":"/workspace/chatbot/src/App.jsx"}',
  };
  assert.equal(activityTarget(read), "App.jsx");
  assert.equal(read.detail, '{"file_path":"/workspace/chatbot/src/App.jsx"}');
  assert.equal(
    activityTarget({
      kind: "tool",
      tool: "Bash",
      detail: '{"command":"npm test"}',
    }),
    "npm test",
  );
});
test("saved activity replays distinct thinking blocks and preserves typed tool icons", () => {
  const message = {
    activity: [
      { kind: "thinking", id: "thought-1", text: "Đọc trước" },
      { kind: "thinking", id: "thought-2", text: "Phân tích tiếp" },
      { kind: "tool", id: "read", tool: "Read", detail: "api.js" },
      { kind: "toolDone", id: "read" },
      { kind: "tool", id: "find", tool: "Grep", detail: "symbol" },
    ],
  };
  const steps = savedActivity(JSON.parse(JSON.stringify(message)));
  assert.deepEqual(steps.map((s) => s.text).slice(0, 2), ["Đọc trước", "Phân tích tiếp"]);
  assert(steps[2].finishedAt);
  assert.equal(activityFace(steps[2]).kind, "read");
  assert.equal(activityFace(steps[3]).kind, "search");
  assert.equal(activityFace({ tool: "Edit" }).kind, "edit");
  assert.equal(
    activityFace({ tool: "workbench_workspace_command" }).kind,
    "command",
  );
});
test("last generation fallback cannot attach one reply execution to a different historical answer", () => {
  const message = {
    startedAt: "2026-10-27T10:00:00Z",
    content: '{"message":"ok"}',
  };
  const generation = {
    status: "completed",
    startedAt: "2026-10-27T10:00:00Z",
    reply: { message: "ok" },
  };
  const steps = [{ id: "read", kind: "tool" }];
  assert.deepEqual(activityForReply(message, generation, steps), steps);
  assert.deepEqual(
    activityForReply(
      { ...message, content: '{"message":"other"}' },
      generation,
      steps,
    ),
    [],
  );
  assert.deepEqual(
    activityForReply(
      { ...message, startedAt: "2026-10-26T10:00:00Z" },
      generation,
      steps,
    ),
    [],
  );
});
test("successful hidden terminal completions stay hidden and failed commands retain their state", () => {
  assert.deepEqual(
    mergeActivity([], [event(1, { kind: "toolDone", id: "hidden" })]),
    [],
  );
  const steps = mergeActivity(
    [],
    [
      event(1, { kind: "tool", id: "cmd", tool: "Bash", detail: "make test" }),
      event(2, { kind: "toolDone", id: "cmd", failed: true }),
    ],
  );
  assert.equal(steps.length, 1);
  assert.equal(steps[0].failed, true);
});

test("paragraphs stay between the tool calls that separate them", () => {
  const steps = mergeActivity(
    [],
    [
      event(1, { kind: "answer", text: "Đoạn 1" }),
      event(2, { kind: "tool", id: "a", tool: "issues_list" }),
      event(3, { kind: "toolDone", id: "a" }),
      event(4, { kind: "answer", text: "Đoạn 2" }),
    ],
  );
  assert.deepEqual(
    steps.map((step) => step.kind),
    ["text", "tool", "text"],
  );
  assert.equal(hasTextSegments(steps), true);
  assert.deepEqual(
    replyBlocks(steps).map((block) => block.type),
    ["text", "activity", "text"],
  );
  assert.equal(replyBlocks(steps)[0].text, "Đoạn 1");
  assert.equal(replyBlocks(steps)[2].text, "Đoạn 2");
  const replayed = mergeActivity(steps, [
    event(7, { kind: "answer", text: "Đoạn 1", full: true }),
  ]);
  assert.equal(replayed.filter((step) => step.kind === "text").length, 2);
  assert.equal(trailingReply("Đoạn 1\n\nĐoạn 2", steps), "");
  assert.equal(trailingReply("Đoạn 1\n\nĐoạn 2\n\nBổ sung", steps), "Bổ sung");
  assert.equal(finalReply("Đoạn 1\n\nĐoạn 2\n\nBổ sung", steps), "Đoạn 2\n\nBổ sung");
  assert.equal(finalReply("Đoạn 1Đoạn 2", steps), "Đoạn 2");
  assert.equal(finalReply("Đoạn 2\n\nĐoạn 2", steps), "Đoạn 2");
  const repeated = [{ kind: "text", id: "a", text: "Đã nhận, đây là cuộc trò chuyện kiểm thử mới." }];
  assert.equal(
    finalReply("Đã nhận, đây là cuộc trò chuyện kiểm thử mới.\n\nĐã nhận, đây là cuộc trò chuyện kiểm thử mới.", repeated),
    "Đã nhận, đây là cuộc trò chuyện kiểm thử mới.",
  );
  assert.equal(
    finalReply("## Kết quả merge\n| Mục | Giá trị |\n|---|---|", [
      { kind: "text", id: "a", text: "##Kết quả merge|Mục |Giá trị |\n|---|---|" },
    ]),
    "## Kết quả merge\n| Mục | Giá trị |\n|---|---|",
  );
  assert.equal(
    finalReply("Đoạn đầu tiên.\n\n## Kết quả merge\n| Mục |", [
      { kind: "text", id: "a", text: "Đoạn đầu tiên." },
      { kind: "tool", id: "t", tool: "Bash" },
      { kind: "text", id: "b", text: "##Kết quả merge|Mục |" },
    ]),
    "## Kết quả merge\n| Mục |",
  );
  assert.deepEqual(
    traceBlocks([
      { kind: "text", id: "a", text: "Đã nhận, đây là cuộc trò chuyện kiểm thử mới." },
      { kind: "tool", id: "t", tool: "Bash" },
      { kind: "text", id: "b", text: "Đã nhận, đây là cuộc trò chuyện kiểm thử mới." },
    ]).map((block) => block.type),
    ["activity"],
  );
  assert.deepEqual(
    traceBlocks(steps).map((block) => block.type),
    ["text", "activity"],
  );
  assert.equal(traceBlocks(steps)[0].text, "Đoạn 1");
  assert.equal(traceBlocks(steps)[1].steps[0].kind, "tool");
  const reset = mergeActivity(steps, [
    event(5, { kind: "answerReset" }),
    event(6, { kind: "answer", text: "Viết lại" }),
  ]);
  assert.deepEqual(
    reset.filter((step) => step.kind === "text").map((step) => step.text),
    ["Viết lại"],
  );
  assert.equal(reset.filter((step) => step.kind === "tool").length, 1);
});

test("thinking rows show a one-line headline like Codex", () => {
  assert.equal(thoughtLine("**Inspecting LOOP**\nChi tiết", true), "Inspecting LOOP");
  assert.equal(thoughtLine("Đọc danh sách LOOP trước\nSau đó xác nhận các nút", false), "Đọc danh sách LOOP trước");
  assert.equal(thoughtLine("Đọc danh sách LOOP trước\nSau đó xác nhận các nút", true), "Sau đó xác nhận các nút");
  assert.equal(
    activityTarget({ kind: "thinking", text: "Người dùng chỉ chào hỏi.\nTrả lời trực tiếp.", finishedAt: "x" }),
    "Người dùng chỉ chào hỏi.",
  );
  assert.equal(activityTarget({ kind: "thinking", text: "" }), "");
});

test("LOOP node events fold into one Codex-style trace per turn", () => {
  const events = [
    { sequence: 1, category: "tool", message: "Read /workspace/a/SKILL.md", timestamp: "2026-10-29T11:43:20Z", tool: { name: "Read", operation: "tool.use", callId: "r" } },
    { sequence: 2, category: "tool", message: "Đã hoàn thành Read", timestamp: "2026-10-29T11:43:21Z", tool: { name: "Read", operation: "tool.result", callId: "r", success: true } },
    { sequence: 3, category: "tool", message: "Bash pwd && ls -la", timestamp: "2026-10-29T11:43:22Z", tool: { name: "Bash", operation: "tool.use", callId: "b" } },
    { sequence: 4, category: "tool", message: "Bash exit 1", timestamp: "2026-10-29T11:43:23Z", level: "error", tool: { name: "Bash", operation: "tool.result", callId: "b", success: false } },
    { sequence: 5, category: "reasoning", message: "Let me look at the repo.\nThen test.", timestamp: "2026-10-29T11:43:25Z" },
    { sequence: 6, category: "output", message: "I'll start.", timestamp: "2026-10-29T11:43:30Z" },
    { sequence: 7, category: "tool", message: "TodoWrite {}", timestamp: "2026-10-29T11:43:31Z", tool: { name: "TodoWrite", operation: "tool.use", callId: "t" } },
  ];
  const view = groupNodeActivity(
    nodeConversationItems(events, [], { nodeId: "n" }),
    { live: true },
  );
  assert.deepEqual(view.map((item) => item.type), ["trace", "reply", "trace"]);
  const [first, , last] = view;
  assert.equal(first.live, false);
  assert.equal(first.finishedAt, "2026-10-29T11:43:30Z");
  assert.deepEqual(
    first.steps.map((s) => `${activityFace(s).done} ${activityTarget(s)}`),
    ["SKILL.md đọc", "Đã chạy pwd && ls -la", "Đã suy nghĩ Let me look at the repo."],
  );
  assert.equal(first.steps[0].output, "");
  assert.equal(first.steps[1].failed, true);
  assert.equal(first.steps[1].output, "Bash exit 1");
  assert.equal(last.live, true);
  assert.equal(last.steps[0].finishedAt, null);
  assert.equal(activityFace(last.steps[0]).busy, "Cập nhật kế hoạch");
});

test("saved Codex commands containing a whole HTML document open as shell steps", () => {
  const html = readFileSync(resolve(__dirname, "../../web/index.html"), "utf8");
  const command = "cat > prototype.html <<'EOF'\n" + html + "\nEOF";
  const common = { category: "tool", timestamp: "2026-10-29T11:43:20Z" };
  const events = [
    {
      ...common, sequence: 1, phase: "start", message: "cat > prototype.html …",
      tool: { name: "cat > prototype.html …", callId: "c", operation: "tool.call" },
    },
    {
      ...common, sequence: 2, phase: "finish", message: command + " 完成",
      tool: { name: command, callId: "c", operation: "command_execution", success: true },
    },
  ];
  const [trace] = groupNodeActivity(nodeConversationItems(events, [], { nodeId: "n" }));
  const [step] = trace.steps;
  assert.equal(trace.steps.length, 1);
  assert.equal(step.tool, "Shell");
  assert.equal(step.detail, command);
  assert.equal(activityTarget(step), "cat > prototype.html <<'EOF'");
  assert.equal(step.output, "");
  assert.equal(step.finishedAt, common.timestamp);
  const clipped = nodeActivityStep({ ...events[1], message: command.slice(0, 100) + "…" });
  assert.equal(clipped.output, "");
  assert.equal(clipped.detail, command);

  const failure = nodeActivityStep({
    ...events[1], message: "Shell 失败: disk full",
    tool: { name: "Shell", command, operation: "command_execution", success: false },
  });
  assert.equal(failure.detail, command);
  assert.equal(failure.output, "Shell 失败: disk full");
  assert.equal(failure.failed, true);
});

test("only a literal tool name and its optional completion marker are hidden", () => {
  const tool = { name: "read.[file]+", operation: "tool.result" };
  const output = (message) =>
    nodeActivityStep({ category: "tool", tool, message, request: "read file" }).output;
  for (const message of ["READ.[FILE]+", "read.[file]+完成", "Read.[File]+\tDoNe"]) {
    assert.equal(output(message), "");
  }
  for (const message of ["readXfile done", "read.[file]+ done: notes.txt", "read.[file]+ 失败"]) {
    assert.equal(output(message), message);
  }
});

test("tool rounds fold into one summary and only the trailing round stays active", () => {
  const steps = [
    { id: "t1", kind: "text", text: "Kiểm tra mã giao diện trước" },
    { id: "th", kind: "thinking", text: "Xem các thành phần", finishedAt: "done" },
    { id: "a", kind: "tool", tool: "Bash", detail: "grep -rn x", finishedAt: "done" },
    { id: "b", kind: "tool", tool: "Bash", detail: "sed -n 1,9p a.js", finishedAt: "done" },
    { id: "c", kind: "tool", tool: "Read", detail: "src/a.js", finishedAt: "done" },
  ];
  const running = traceBlocks(steps, { live: true });
  assert.deepEqual(running.map((block) => block.type), ["text", "activity"]);
  assert.equal(streamingAnswerOpen(steps), false);
  assert.equal(running[1].active, true);
  assert.equal(running[1].steps.length, 4);
  assert.equal(activityGroupSummary(running[1].steps), "Chạy lệnh, đọc file");
  assert.equal(
    activityGroupSummary(running[1].steps, { active: true }),
    "Đang chạy lệnh và đọc tệp",
  );
  assert.equal(activityGroupKind(running[1].steps), "command");
  // A new paragraph after the round closes it.
  const moved = traceBlocks([...steps, { id: "t2", kind: "text", text: "Đã tìm thấy" }], {
    live: true,
  });
  assert.equal(moved[1].active, false);
  assert.equal(traceBlocks(steps)[0].active, false);
  assert.equal(activityGroupSummary([steps[1]]), "Suy nghĩ");
  const many = ["Bash", "Read", "Grep", "Edit", "WebFetch"].map((tool, i) => ({
    id: `m${i}`,
    kind: "tool",
    tool,
  }));
  assert.equal(
    activityGroupSummary(many),
    "Đã chạy lệnh, đọc tệp, tìm mã và các thao tác khác",
  );
});

test("quick retries with matching timestamps keep generation identities separate", () => {
  const message = {
    role: "assistant", generationId: "failed-turn",
    startedAt: "2026-11-13T10:00:00Z", content: '{"message":"ok"}',
  };
  const generation = {
    id: "retry-turn", status: "completed",
    startedAt: message.startedAt, reply: { message: "ok" },
  };
  assert.equal(generationStored([message], generation), false);
  assert.deepEqual(activityForReply(message, generation, [{ kind: "tool", id: "new-tool" }]), []);
  assert.equal(generationStored([{ ...message, generationId: generation.id }], generation), true);
});
