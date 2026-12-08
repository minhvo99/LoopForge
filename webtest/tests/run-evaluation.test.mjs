import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../lib/load-app.mjs';

const run = {
  id: 'run-eval', status: 'succeeded', workflowId: 'sop',
  executionContext: { projectId: 'project' },
  workflowSnapshot: {
    id: 'sop', name: "Quy trình bàn giao",
    nodes: [{ id: 'verify', name: '验证交付', agentId: 'reviewer' }],
  },
};

function mount(app, selected = run) {
  app.evaluate(`{
    const run = ${JSON.stringify(selected)};
    state.selectedRun = run.id;
    state.activeRun = run;
    const host = document.querySelector('#runDetail');
    host.innerHTML = '<div data-run-pane="eval">' + runEvalPaneHTML(run) + '</div>';
    bindRunEvalPane(run, host);
  }`);
  return app.document.querySelector('[data-run-pane="eval"]');
}

test('evaluation follows server stages and ignores partial model output', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const running = { id: 'eval-1', runId: run.id, status: 'running', model: 'codex:model-x' };
  app.router.get('/api/runs/run-eval/eval', running);
  const pane = mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);
  assert.equal(pane.querySelector('[data-start-run-eval]').disabled, true);
  assert.equal(pane.querySelector('[aria-current="step"]').textContent.trim(), "Đang chờ chạy");

  const [source] = app.window.EventSource.instances.filter(stream => stream.url.endsWith('/eval/stream'));
  source.emit({ stage: 'collecting' }, 'thought');
  source.emit({ stage: 'evaluating' }, 'thought');
  const status = pane.querySelector('.run-eval-live [role="status"]');
  assert.equal(pane.querySelector('[aria-current="step"]').textContent.trim(), "Phân tích và chấm điểm");
  assert.equal(pane.querySelectorAll('.run-eval-steps .is-complete').length, 2);
  for (const text of ['can', 'use', 'descriptive', 'IDs']) source.emit({ kind: 'thinking', text }, 'thought');
  source.emit({ stage: 'collecting' }, 'thought'); // Replay after reconnect.
  assert.doesNotMatch(pane.textContent, /descriptive/);
  assert.match(status.textContent, /Đang kiểm tra/);

  source.readyState = app.window.EventSource.CONNECTING;
  source.dispatchEvent(new app.window.Event('error'));
  assert.match(status.textContent, /Đang kết nối lại/);
  source.readyState = app.window.EventSource.OPEN;
  source.dispatchEvent(new app.window.Event('open'));
  assert.match(status.textContent, /Đang kiểm tra/);

  source.emit({ stage: 'validating' }, 'thought');
  assert.equal(pane.querySelector('[aria-current="step"]').textContent.trim(), "Xác minh và lưu");
  source.emit({ ...running, status: 'succeeded', score: 84, passed: true, result: { summary: '已完成验证。' } }, 'done');
  assert.equal(source.readyState, app.window.EventSource.CLOSED);
  assert.match(pane.querySelector('.run-eval-verdict').textContent, /84[\s\S]*已完成验证/);
  assert.equal(pane.querySelector('[data-start-run-eval]').textContent, "Đánh giá lại");
});

test('evaluation updates are scoped to the selected run', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const running = { id: 'eval-1', runId: run.id, status: 'running' };
  app.router.get('/api/runs/run-eval/eval', running);
  app.router.get('/api/runs/another/eval', { id: 'eval-2', runId: 'another', status: 'running' });

  mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);
  const originalSource = app.window.EventSource.instances.at(-1);
  const otherPane = mount(app, { ...run, id: 'another' });
  await app.evaluate(`loadRunEval('another')`);
  const currentSource = app.window.EventSource.instances.at(-1);
  assert.equal(originalSource.readyState, app.window.EventSource.CLOSED);
  originalSource.emit({ ...running, status: 'succeeded', score: 82 }, 'done');
  assert.equal(otherPane.querySelector('[aria-current="step"]').textContent.trim(), "Đang chờ chạy");

  currentSource.emit({ error: '执行器不可用' }, 'error');
  assert.match(otherPane.querySelector('.run-eval-failed').textContent, /执行器不可用/);
  assert.equal(otherPane.querySelector('[data-start-run-eval]').disabled, false);
});

test('a stream snapshot from a replica without the job keeps the evaluation running', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const running = { id: 'eval-1', runId: run.id, status: 'running' };
  app.router.get('/api/runs/run-eval/eval', running);
  const pane = mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);
  const source = app.window.EventSource.instances.at(-1);

  source.emit(running, 'done');
  assert.equal(pane.querySelector('.run-eval-failed'), null);
  assert.equal(pane.querySelector('[data-start-run-eval]').disabled, true);
  assert.notEqual(source.readyState, app.window.EventSource.CLOSED);
  source.emit({ ...running, status: 'succeeded', score: 84, result: { summary: '评测已完成。' } }, 'done');
  assert.match(pane.querySelector('.run-eval-verdict').textContent, /评测已完成/);
});

test('recommendations preview the actual change and show the server writeback outcome', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const prompt = '交付前验证产物，并附上 <完成证据>。';
  const recommendation = {
    id: 'append', action: 'append_task_prompt', target: 'agent', nodeId: 'verify',
    set: { instructionsDelta: prompt },
  };
  const report = {
    id: 'eval-1', runId: run.id, status: 'succeeded', score: 67, passed: false,
    facts: { editableCatalog: { agents: [{ id: 'reviewer', name: '审查角色', shared: true }] } },
    result: {
      summary: '交付证据不足。',
      dimensions: { delivery: 50, tokens: 88 },
      findings: [
        { severity: 'info', dimension: 'tokens', message: '缓存可用。' },
        { severity: 'error', dimension: 'delivery', message: '缺少验证证据。', evidence: 'seq 42: <missing>' },
      ],
      recommendations: [
        recommendation,
        { id: 'limit', action: 'workflow.update_node', nodeId: 'verify', set: { maxReworks: 0 } },
        { id: 'partial', action: 'append_instructions', target: 'agent', targetId: 'reviewer' },
      ],
    },
  };
  const resultWith = (patch) => ({
    ...report, result: { ...report.result, recommendations: [
      { ...recommendation, ...patch }, ...report.result.recommendations.slice(1),
    ] },
  });
  app.router.get('/api/runs/run-eval/eval', report);
  app.router.post('/api/runs/run-eval/eval/apply', resultWith({ applyError: '该角色已被移除' }));
  const pane = mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);

  const firstFinding = pane.querySelectorAll('.run-eval-list')[0].firstElementChild;
  assert.match(firstFinding.textContent, /Bàn giao hoàn thiện/);
  assert.equal(firstFinding.querySelector('details').open, false);
  assert.equal(firstFinding.querySelector('pre').textContent, 'seq 42: <missing>');
  assert.match(pane.querySelector('.run-eval-verdict').textContent, /Dưới ngưỡng/);

  const row = (id) => pane.querySelector(`[data-eval-recommendation="${id}"]`);
  assert.match(row('append').textContent, /Bổ sung hướng dẫn tác vụ cho vai trò[\s\S]*审查角色[\s\S]*验证交付/);
  assert.equal(row('append').querySelector('pre').textContent, prompt);
  assert.match(row('limit').querySelector('dl').textContent, /Số lần làm lại tối đa0/);
  assert.match(row('partial').textContent, /Chỉ để tham khảo/);
  assert.equal(row('partial').querySelector('[data-apply-eval]'), null);

  row('append').querySelector('details').open = true;
  app.evaluate(`window.afConfirm = async () => false`);
  await row('append').querySelector('[data-apply-eval]').onclick();
  const calls = () => app.router.calls.filter(call => call.path.endsWith('/eval/apply'));
  assert.equal(calls().length, 0);

  app.evaluate(`window.afConfirm = async (options) => { window.lastEvalConfirmation = options; return true; }`);
  await row('append').querySelector('[data-apply-eval]').onclick();
  assert.match(app.window.lastEvalConfirmation.message, /Vai trò · 审查角色[\s\S]*bản sao đánh giá của dự án/);
  assert.deepEqual(calls()[0].body, { evalId: 'eval-1', recommendationIds: ['append'] });
  assert.match(row('append').querySelector('[role="alert"]').textContent, /该角色已被移除/);
  assert.equal(row('append').querySelector('details').open, true);
  assert.doesNotMatch(app.document.body.textContent, /Đã áp dụng đề xuất/);

  app.router.post('/api/runs/run-eval/eval/apply', resultWith({ status: 'applied', appliedTargetId: 'reviewer-project' }));
  app.router.get('/api/agents', [{ id: 'reviewer-project', name: '审查角色（评测副本）' }]);
  await row('append').querySelector('[data-apply-eval]').onclick();
  assert.match(row('append').textContent, /Đã áp dụng[\s\S]*审查角色（评测副本）/);
  assert.equal(row('append').querySelector('[data-open-eval-target]').dataset.openEvalId, 'reviewer-project');
  assert.equal(row('append').querySelector('[data-apply-eval]'), null);
});

test('recommendations whose targetId names a node show the LOOP or role the server writes', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const report = {
    id: 'eval-node-target', runId: run.id, status: 'succeeded', score: 54, passed: false,
    facts: { editableCatalog: { agents: [{ id: 'reviewer', name: '审查角色' }] } },
    result: {
      recommendations: [
        { id: 'retry', target: 'workflow', action: 'update_node', nodeId: 'verify', targetId: 'verify', set: { maxAttempts: 3 } },
        { id: 'prompt', target: 'agent', action: 'append_task_prompt', nodeId: 'verify', targetId: 'verify', text: '附上验证证据。' },
      ],
    },
  };
  app.router.get('/api/runs/run-eval/eval', report);
  app.router.post('/api/runs/run-eval/eval/apply', report);
  const pane = mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);
  const row = (id) => pane.querySelector(`[data-eval-recommendation="${id}"]`);
  assert.match(row('retry').querySelector('.run-eval-target').textContent, /LOOP\s*Quy trình bàn giao/);
  assert.match(row('prompt').querySelector('.run-eval-target').textContent, /Vai trò\s*审查角色/);

  app.evaluate(`window.afConfirm = async (options) => { window.lastEvalConfirmation = options; return true; }`);
  await row('retry').querySelector('[data-apply-eval]').onclick();
  assert.match(app.window.lastEvalConfirmation.message, /LOOP · Quy trình bàn giao/);
});

test('a rejected start follows the evaluation that is already running', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  app.router.get('/api/assistant/models', {
    engines: [{ id: 'codex', name: 'Codex', personal: true }],
    models: [{ id: 'codex:model-x', name: 'Model X', engine: 'codex' }],
  });
  app.router.get('/api/runs/run-eval/eval', { id: 'eval-old', runId: run.id, status: 'succeeded', score: 80, result: {} });
  const pane = mount(app);
  await app.evaluate(`loadRunEval('${run.id}')`);

  // Another tab started an evaluation that this page has not seen yet.
  app.router.post('/api/runs/run-eval/eval', { status: 409, body: { error: "Lượt chạy này đang được đánh giá" } });
  app.router.get('/api/runs/run-eval/eval', { id: 'eval-new', runId: run.id, status: 'running' });
  await app.evaluate(`startRunEval(state.activeRun)`);
  assert.equal(pane.querySelector('[data-start-run-eval]').disabled, true);
  assert.equal(pane.querySelector('[aria-current="step"]').textContent.trim(), "Đang chờ chạy");
  assert.ok(app.window.EventSource.instances.some(stream => stream.url.endsWith('/eval/stream') && stream.readyState !== 2));
});

test('the gate preview translates its yes and no values without a dictionary entry', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  const preview = () => app.evaluate(`runEvalChange({
    gate: { id: 'unit', name: '单元测试', mode: 'mr', required: false },
  }, 'agent.upsert_gate')`);
  const required = () => preview().fields.find(([label]) => label === "Bắt buộc")[1];
  assert.equal(required(), "Không");
  app.evaluate('window.lfT = (_zh, en) => en');
  assert.equal(required(), 'No');
  assert.equal(app.window.LF_I18N_EN["Không"], undefined); // A typed 「否」 must not be rewritten.
});

test('a LOOP trace detection record is titled with the LOOP wording', async (t) => {
  const app = await loadApp();
  t.after(app.close);
  app.evaluate(`state.runEval = ${JSON.stringify({
    id: 'sopdet-run-eval', runId: run.id, status: 'succeeded', sopDetection: true,
    result: { summary: '发现 1 处重复调用', findings: [{ message: '重复读取同一文件', evidence: 'read README.md ×3' }] },
  })}`);
  const pane = mount(app);
  const panel = pane.querySelector('.run-eval-panel');
  assert.equal(panel.querySelector('h4').textContent.trim(), 'LOOP 自动检测');
  assert.doesNotMatch(panel.textContent, /SOP/);
  assert.match(panel.textContent, /发现 1 处重复调用/);
  assert.match(panel.querySelector('li b').textContent, /重复读取同一文件/);
});
