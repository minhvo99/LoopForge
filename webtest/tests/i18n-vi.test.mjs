import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import { WEB_ROOT } from '../lib/load-app.mjs';

async function page(html, language = 'vi') {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://127.0.0.1/' });
  dom.window.localStorage.setItem('loopforge.lang', language);
  dom.window.matchMedia = () => ({ matches: false });
  for (const file of ['boot.js', 'i18n-en.js', 'i18n-vi.js', 'i18n.js']) {
    new vm.Script(await readFile(path.join(WEB_ROOT, file), 'utf8'), { filename: file }).runInContext(dom.getInternalVMContext());
  }
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom.window;
}

test('Vietnamese preference survives boot and translates navigation and login', async (t) => {
  for (const file of ['index.html', 'login.html']) {
    const html = await readFile(path.join(WEB_ROOT, file), 'utf8');
    assert.ok(html.indexOf('/i18n-vi.js') < html.indexOf('/i18n.js'));
    const window = await page(html);
    t.after(() => window.close());
    assert.equal(window.document.documentElement.lang, 'vi');
    assert.equal(window.lfLang(), 'vi');
    const selected = window.document.querySelector('[data-lang-value="vi"]');
    assert.equal(selected?.getAttribute('aria-checked'), 'true');
    assert.equal(selected.tabIndex, 0);
    if (file === 'index.html') {
      assert.equal(window.document.querySelector('#settingsSidebar [data-view="settings"] .nav-label').textContent, 'Cài đặt cá nhân');
      for (const root of window.document.querySelectorAll('#platformRail, #settingsSidebar, .topbar, #settingsView .page-heading')) {
        for (const el of [root, ...root.querySelectorAll('*')]) {
          if (el.closest('[data-i18n-skip]')) continue;
          for (const node of el.childNodes) if (node.nodeType === 3) assert.doesNotMatch(node.nodeValue, /[\u3400-\u9fff]/);
          for (const name of ['title', 'aria-label', 'placeholder', 'data-tip', 'data-tooltip']) {
            assert.doesNotMatch(el.getAttribute(name) || '', /[\u3400-\u9fff]/);
          }
        }
      }
    } else {
      assert.equal(window.document.querySelector('#loginSubmit').textContent, 'Đăng nhập');
      assert.equal(window.document.title, 'LoopForge · Đăng nhập');
    }
  }
});

test('Vietnamese translates dynamic copy, attributes, helpers and numeric patterns', async (t) => {
  const window = await page('<html><body></body></html>');
  t.after(() => window.close());
  assert.equal(window.lfT('保存', 'Save'), 'Lưu');
  assert.equal(window.lfT('保存', 'Save', 'Lưu ngay'), 'Lưu ngay');
  assert.deepEqual(Array.from(window.lfT(['保存', '取消'], ['Save', 'Cancel'])), ['Lưu', 'Hủy']);
  assert.equal(window.lfTranslate('第 3 阶段'), 'Giai đoạn 3');
  assert.equal(window.lfTranslate('2026年11月'), 'Tháng 11 năm 2026');
  assert.equal(window.lfTranslate('12 次'), '12 lần');
  assert.equal(window.lfTranslate('共 12'), 'Tổng 12');
  assert.equal(window.lfTranslate('Dockerfile 5 行'), 'Dockerfile 5 dòng');
  assert.equal(window.lfTranslate('7 天 · 3 人 · 12 秒'), '7 ngày · 3 người · 12 giây');
  assert.doesNotMatch(window.lfTranslate('点击右上角「添加 MCP」，为本项目接入工具。'), /[\u3400-\u9fff]/);
  const panel = window.document.createElement('div');
  panel.innerHTML = '<button title="保存">保存</button><textarea placeholder="搜索任务…">保存</textarea><pre>保存</pre><div class="markdown">保存</div><div class="user-bubble">保存</div><div data-i18n-skip>保存</div><img alt="选择项目"><p data-i18n-data>自定义内容：点击右上角「添加 MCP」，为本项目接入工具。</p>';
  window.document.body.append(panel);
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(panel.querySelector('button').textContent, 'Lưu');
  assert.equal(panel.querySelector('button').title, 'Lưu');
  assert.equal(panel.querySelector('img').alt, 'Chọn dự án');
  assert.equal(panel.querySelector('[data-i18n-data]').textContent, '自定义内容：点击右上角「添加 MCP」，为本项目接入工具。');
  assert.equal(panel.querySelector('textarea').placeholder, 'Tìm kiếm tác vụ…');
  assert.equal(panel.querySelector('.markdown').textContent, 'Lưu');
  for (const selector of ['textarea', 'pre', '.user-bubble', '[data-i18n-skip]']) {
    assert.equal(panel.querySelector(selector).textContent, '保存');
  }
});

test('Language switch persists Vietnamese and keyboard navigation reaches all three options', async (t) => {
  const window = await page(await readFile(path.join(WEB_ROOT, 'login.html'), 'utf8'), 'zh');
  t.after(() => window.close());
  const group = window.document.querySelector('.lang-switch');
  group.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  assert.equal(window.localStorage.getItem('loopforge.lang'), 'vi');
  assert.equal(window.document.activeElement.dataset.langValue, 'vi');
  assert.equal(group.querySelector('[data-lang-value="vi"]').getAttribute('aria-checked'), 'true');
});

test('Vietnamese dictionary covers the English catalog and invalid preferences use Vietnamese', async (t) => {
  const window = await page('<html><body></body></html>', 'invalid');
  t.after(() => window.close());
  assert.equal(window.lfLang(), 'vi');
  assert.equal(window.document.documentElement.lang, 'vi');
  for (const key of Object.keys(window.LF_I18N_EN)) {
    assert.equal(typeof window.LF_I18N_VI[key], 'string', key);
    assert.ok(window.LF_I18N_VI[key].trim(), key);
    assert.doesNotMatch(window.LF_I18N_VI[key].replace('绑定账号', ''), /[\u3400-\u9fff]/, key);
  }
});

test('Language switch is available in the account menu while the chat top bar is hidden', async (t) => {
  const { loadApp } = await import('../lib/load-app.mjs');
  const app = await loadApp({ dispatchReady: false, language: null });
  t.after(app.close);
  for (const user of [{ isGuest: true }, { id: 1, loginName: 'tester' }]) {
    app.window.profileTestUser = user;
    app.evaluate('state.currentUser=window.profileTestUser;renderUserProfilePopover()');
    const group = app.document.querySelector('#userProfilePopover .lang-switch');
    assert.ok(group, 'The chat account menu needs a visible language switch');
    assert.equal(group.querySelectorAll('[data-lang-value]').length, 3);
    assert.equal(group.querySelector('[data-lang-value="vi"]').getAttribute('aria-checked'), 'true');
    group.querySelector('[data-lang-value="en"]').click();
    assert.equal(app.window.localStorage.getItem('loopforge.lang'), 'en');
    app.window.localStorage.removeItem('loopforge.lang');
    app.document.documentElement.classList.remove('lang-leaving');
  }
});

test('Bot account, Bot approval, OAuth completion and workspace pages load Vietnamese translations', async (t) => {
  for (const file of ['bot-bind.html', 'bot-approve.html', 'gongfeng-oauth-done.html', 'vscode.html']) {
    const html = await readFile(path.join(WEB_ROOT, file), 'utf8');
    for (const script of ['boot.js', 'i18n-vi.js', 'i18n.js']) assert.ok(html.includes(`src="/${script}"`), `${file}: ${script}`);
    const window = await page(html);
    t.after(() => window.close());
    assert.doesNotMatch(window.document.title, /[\u3400-\u9fff]/, file);
  }
});

test('Vietnamese covers every rendered management page, including dialogs, dynamic text and accessible labels', async (t) => {
  const { loadApp, settle } = await import('../lib/load-app.mjs');
  const app = await loadApp({ lang: 'vi', routes: [
    { path: '/api/evolution/overview', body: {} },
    { path: '/api/evolution/samples', body: [] },
    { path: '/api/evolution/findings', body: [] },
  ] });
  t.after(app.close);
  // jsdom does not expose named form controls as properties like browsers do.
  for (const name of ['memory', 'approvalReviewApiBaseUrl', 'approvalReviewApiKey', 'approvalReviewApiKeyClear', 'approvalReviewApiModel', 'approvalReviewApiProtocol', 'approvalReviewMode', 'approvalReviewModel', 'instructions', 'messageDuringGeneration', 'proactiveRoles', 'proactiveSops', 'workspaceDriver']) {
    Object.defineProperty(app.window.HTMLFormElement.prototype, name, { configurable: true, get() { return this.elements.namedItem(name); } });
  }
  const window = await page('<html><body></body></html>');
  t.after(() => window.close());
  const leftovers = [];
  const check = async (label, panel) => {
    assert.ok(panel, label);
    window.document.body.innerHTML = panel.outerHTML;
    await settle();
    for (const el of window.document.body.querySelectorAll('*')) {
      if (el.closest('script,style,pre,code,textarea,[data-i18n-skip],.markdown-body,.markdown,.user-bubble,[contenteditable]')) continue;
      for (const node of el.childNodes) if (node.nodeType === 3 && /[\u3400-\u9fff]/.test(node.nodeValue)) leftovers.push(`${label}: ${node.nodeValue.trim()}`);
      for (const attr of ['title', 'aria-label', 'placeholder', 'data-tip', 'data-tooltip', 'alt']) {
        const value = el.getAttribute(attr);
        if (value && /[\u3400-\u9fff]/.test(value)) leftovers.push(`${label}: ${attr}=${value}`);
      }
    }
  };
  for (const view of Object.keys(app.evaluate('viewTitles()'))) {
    app.evaluate(`settingsRouteApplying=true;switchView(${JSON.stringify(view)});settingsRouteApplying=false`);
    await settle();
    await check(view, app.document.querySelector('.view.active'));
  }
  const builtins = [
    ['generic-backend-delivery', '通用后端交付 SOP', '后端需求从需求定型到独立评审与交付。'],
    ['generic-frontend-delivery', '通用前端交付 SOP', '前端需求从页面设计到交互与回归验证。'],
    ['generic-product-proposal', '通用产品方案 SOP', '完成需求分析、产品方案文档与独立验收；无需代码仓库或 Git Token。'],
    ['generic-bugfix', '通用缺陷修复 SOP', '先复现，再修复，独立评审并回归。'],
  ].map(([id, name, description]) => ({ id, name, description, generic: true, version: 1, nodes: [], edges: [] }));
  app.window.translationBuiltins = builtins;
  app.evaluate("state.data.workflows.push(...window.translationBuiltins);state.sopScope='generic';renderSOPCatalog()");
  await check('built-in SOP catalog', app.document.querySelector('#sopsView'));
  app.evaluate("state.data.agents.push({id:'baseline-align-resolver',name:'基线对齐执行员',shared:true,projectId:'',rules:[],skills:[],mcpServers:[]});state.agentScope='shared';renderAgents()");
  await check('built-in shared role', app.document.querySelector('#agentsView'));
  await check('static interface', app.document.body);
  for (const [action, selector] of [
    ['openProjectWizard()', '#projectWizard'],
    ['renderPersonalSettings();openCredentialWizard()', '#credentialWizard'],
    ['openAgentWizard()', '#agentModal'],
    ['openIssue()', '#issueForm'],
  ]) {
    app.evaluate(action);
    await settle();
    await check(action, app.document.querySelector(selector));
  }
  assert.deepEqual([...new Set(leftovers)], []);
});


test('Vietnamese settings localize stored catalog prose while keeping executable values intact', async (t) => {
  const window = await page('<html><body></body></html>');
  t.after(() => window.close());
  const original = {
    id: 'public-engineering', name: '工程与验证约束',
    content: '先阅读仓库约束并明确范围；只修改任务所需文件。不得泄露凭据，不得伪造测试或交付证据。使用项目现有构建与测试命令，报告真实结果与限制。发布 PR 前检查 diff；未经任务授权不得合并主分支。',
    script: '保存', environment: { TOKEN: '保存' }, files: { 'sample.txt': '保存' },
    hooks: [{ name: '保存', script: '保存' }],
  };
  const localized = window.lfLocalizeDefinition(original);
  assert.doesNotMatch(localized.name + localized.content, /[\u3400-\u9fff]/);
  assert.equal(localized.id, original.id);
  assert.equal(localized.script, original.script);
  assert.equal(localized.environment.TOKEN, original.environment.TOKEN);
  assert.equal(localized.files['sample.txt'], original.files['sample.txt']);
  assert.equal(localized.hooks[0].script, original.hooks[0].script);
  assert.equal(original.name, '工程与验证约束');
});

test('Vietnamese reaches the actual role and rule editors for existing Chinese definitions', async (t) => {
  const { loadApp } = await import('../lib/load-app.mjs');
  const app = await loadApp({ language: 'vi' });
  t.after(app.close);
  app.window.storedRole = {
    id: 'baseline-align-resolver', projectId: '', name: '基线对齐执行员', shared: true,
    prompt: '只做基线对齐：fetch 默认分支并 merge 到当前工作分支；解决冲突时保留双方有效实现，拿不准时记录取舍。创建本地合并提交。不要自行 push 或修改默认分支，不要执行与本次基线对齐无关的测试或编写修复报告。',
    rules: [], skills: [], mcpServers: [],
  };
  app.evaluate('state.data.agents.push(window.storedRole);openAgentWizard(window.storedRole)');
  assert.doesNotMatch(app.document.querySelector('#agentForm [name="name"]').value, /[\u3400-\u9fff]/);
  assert.doesNotMatch(app.document.querySelector('#agentForm [data-tp="prompt"]').value, /[\u3400-\u9fff]/);
  assert.equal(app.window.storedRole.name, '基线对齐执行员');
  app.window.storedRule = { id: 'public-engineering', name: '工程与验证约束', content: '保存' };
  app.evaluate("state.assetType='rules';renderAssetForm(window.storedRule)");
  assert.equal(app.document.querySelector('#assetForm [name="content"]').value, 'Lưu');
  assert.doesNotMatch(app.document.querySelector('#assetForm [name="name"]').value, /[\u3400-\u9fff]/);
  assert.equal(app.window.storedRule.content, '保存');
});
