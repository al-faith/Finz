import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  AI_ACTION_LOG_FIELDS,
  AI_MEMORY_FIELDS,
  BUDGET_FIELDS,
  CATEGORY_FIELDS,
  CHAT_LOG_FIELDS,
  DEBT_FIELDS,
  GOAL_FIELDS,
  PROFILE_FIELDS,
  RECURRING_RULE_FIELDS,
  TRANSACTION_FIELDS,
  WALLET_FIELDS,
} from '../src/data/v2/models.ts';

const rulesPath = fileURLToPath(new URL('../firestore.rules', import.meta.url));
const rules = readFileSync(rulesPath, 'utf8');

function fieldsFromRule(functionName: string): string[] {
  const start = rules.indexOf(`function ${functionName}(`);
  assert.ok(start >= 0, `fungsi ${functionName} tidak ditemukan di firestore.rules`);
  const next = rules.indexOf('\n    function ', start + 1);
  const body = rules.slice(start, next === -1 ? undefined : next);
  const hasOnly = body.match(/hasOnly\(\s*\[([\s\S]*?)\]\s*\)/);
  assert.ok(hasOnly, `hasOnly tidak ditemukan di ${functionName}`);
  return [...hasOnly[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

const CASES: Array<{ rule: string; fields: readonly string[] }> = [
  { rule: 'validProfile', fields: PROFILE_FIELDS },
  { rule: 'validWallet', fields: WALLET_FIELDS },
  { rule: 'validCategory', fields: CATEGORY_FIELDS },
  { rule: 'validTransaction', fields: TRANSACTION_FIELDS },
  { rule: 'validBudget', fields: BUDGET_FIELDS },
  { rule: 'validGoal', fields: GOAL_FIELDS },
  { rule: 'validRecurringRule', fields: RECURRING_RULE_FIELDS },
  { rule: 'validDebt', fields: DEBT_FIELDS },
  { rule: 'validAiMemory', fields: AI_MEMORY_FIELDS },
  { rule: 'validAiActionLog', fields: AI_ACTION_LOG_FIELDS },
  { rule: 'validChatLog', fields: CHAT_LOG_FIELDS },
];

test('konstanta field models.ts sama dengan hasOnly firestore.rules', () => {
  for (const item of CASES) {
    const actual = fieldsFromRule(item.rule);
    assert.equal(new Set(actual).size, actual.length, `${item.rule} punya field duplikat`);
    assert.deepEqual([...actual].sort(), [...item.fields].sort(), `${item.rule} drift dari models.ts`);
  }
});
