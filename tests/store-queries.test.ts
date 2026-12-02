import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { STORE_QUERY_LIST, type StoreQueryDefinition } from '../src/data/v2/store-queries.ts';

interface IndexField {
  fieldPath: string;
  order: 'ASCENDING' | 'DESCENDING';
}

interface FirestoreIndex {
  collectionGroup: string;
  queryScope: string;
  fields: IndexField[];
}

const indexesPath = fileURLToPath(new URL('../firestore.indexes.json', import.meta.url));
const indexes = (JSON.parse(readFileSync(indexesPath, 'utf8')) as { indexes: FirestoreIndex[] }).indexes;

// Emulator Firestore tidak memvalidasi firestore.indexes.json, jadi tes ini menjaga
// agar indeks yang di-deploy benar-benar diperlukan oleh query store.
function requiredIndex(query: StoreQueryDefinition): IndexField[] | null {
  const hasRange = query.filters.some((filter) => filter.op !== '==');
  if (!hasRange && query.orderBy.length === 0) return null;

  const equality = query.filters.filter((filter) => filter.op === '==').map((filter) => filter.field);
  const ranged = query.filters.filter((filter) => filter.op !== '==').map((filter) => filter.field);
  const ordered = [...new Set([...ranged, ...query.orderBy.map((item) => item.field)])];
  const fields: IndexField[] = [];

  for (const field of [...new Set(equality)]) {
    fields.push({ fieldPath: field, order: 'ASCENDING' });
  }
  for (const field of ordered) {
    const direction = query.orderBy.find((item) => item.field === field)?.direction ?? 'ASCENDING';
    fields.push({ fieldPath: field, order: direction });
  }

  return fields;
}

function sameFields(left: IndexField[], right: IndexField[]): boolean {
  return left.length === right.length
    && left.every((item, index) => item.fieldPath === right[index].fieldPath && item.order === right[index].order);
}

function indexKey(collectionGroup: string, fields: IndexField[]): string {
  return `${collectionGroup}|${fields.map((item) => `${item.fieldPath}:${item.order}`).join(',')}`;
}

test('setiap query komposit store memiliki indeks yang cocok di firestore.indexes.json', () => {
  const missing: string[] = [];

  for (const query of STORE_QUERY_LIST) {
    const required = requiredIndex(query);
    if (!required) continue;
    const found = indexes.some((index) => index.collectionGroup === query.collection && sameFields(index.fields, required));
    if (!found) {
      missing.push(`${query.name}: ${query.collection} [${required.map((item) => `${item.fieldPath} ${item.order}`).join(', ')}]`);
    }
  }

  assert.deepEqual(missing, []);
});

test('tidak ada indeks satu-field yang tidak perlu', () => {
  for (const index of indexes) {
    assert.ok(
      index.fields.length >= 2,
      `indeks ${index.collectionGroup} [${indexKey(index.collectionGroup, index.fields)}] harus memiliki minimal 2 field; indeks satu-field dibuat otomatis`,
    );
  }
});

test('setiap indeks komposit dipakai oleh query store', () => {
  const required = new Set<string>();
  for (const query of STORE_QUERY_LIST) {
    const fields = requiredIndex(query);
    if (fields) required.add(indexKey(query.collection, fields));
  }

  const unused = indexes
    .filter((index) => !required.has(indexKey(index.collectionGroup, index.fields)))
    .map((index) => indexKey(index.collectionGroup, index.fields));

  assert.deepEqual(unused, []);
});

test('tidak ada definisi indeks duplikat', () => {
  const seen = new Set<string>();
  for (const index of indexes) {
    const key = indexKey(index.collectionGroup, index.fields);
    assert.equal(seen.has(key), false, `indeks duplikat: ${key}`);
    seen.add(key);
  }
});
