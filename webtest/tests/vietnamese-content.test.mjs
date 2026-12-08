import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WEB_ROOT } from '../lib/load-app.mjs';

const root = path.dirname(WEB_ROOT);
const han = /[\u3400-\u9fff]/;

function seedPayloads(sql) {
  return sql.split('\n').map(line => line.match(/'(\{.*\})'[,)]/)).filter(Boolean).map(match => {
    return JSON.parse(match[1].replaceAll('\\\\', '\\').replaceAll("\\'", "'"));
  });
}

function strings(value) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(strings);
}

test('bundled settings and welcome workflow contain Vietnamese text, including prompts and script output', async () => {
  for (const file of ['001_public_catalog.sql', '002_welcome_project.sql']) {
    const sql = await readFile(path.join(root, 'migrations/seed', file), 'utf8');
    const payloads = seedPayloads(sql);
    assert.ok(payloads.length);
    for (const value of payloads.flatMap(strings)) assert.doesNotMatch(value, han, `${file}: ${value}`);
  }
});

test('assistant, group chat, clarification and evaluation policies no longer require Chinese output', async () => {
  for (const file of [
    'internal/httpapi/assistant.go',
    'internal/httpapi/assistant_sop_designer.go',
    'internal/httpapi/assistant_title.go',
    'internal/httpapi/assistant_approval_review.go',
    'internal/httpapi/space_ai.go',
    'internal/httpapi/clarify_session.go',
    'internal/runeval/prompt.go',
  ]) {
    const source = await readFile(path.join(root, file), 'utf8');
    assert.doesNotMatch(source, /(?:用|简短|简洁|个字的|包含|句)中文/, file);
    assert.match(source, /tiếng Việt|越南语/, file);
  }
});
