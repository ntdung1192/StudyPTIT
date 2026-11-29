import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HttpError } from './http.js';
import { goalItems, MAX_GOAL_ITEMS } from './goalItems.js';

describe('goalItems validation', () => {
  it('returns clean { title, done } items', () => {
    assert.deepEqual(goalItems([{ title: '  Làm bài A  ', done: true }, { title: 'Làm bài B' }]), [
      { title: 'Làm bài A', done: true },
      { title: 'Làm bài B', done: false },
    ]);
    assert.deepEqual(goalItems([]), []);
  });

  it('ignores unknown fields so clients cannot inject extra data', () => {
    assert.deepEqual(goalItems([{ title: 'A', done: false, _id: 'x', role: 'admin' }]), [
      { title: 'A', done: false },
    ]);
  });

  it('rejects invalid input with a 400 HttpError', () => {
    const bad = [
      'không phải mảng',
      null,
      [null],
      ['chuỗi'],
      [[]],
      [{ title: '' }],
      [{ title: '   ' }],
      [{ title: 5 }],
      [{ title: 'A', done: 'yes' }],
      [{ title: 'a'.repeat(201) }],
      Array.from({ length: MAX_GOAL_ITEMS + 1 }, () => ({ title: 'A' })),
    ];
    for (const value of bad) {
      assert.throws(
        () => goalItems(value),
        (error) => error instanceof HttpError && error.status === 400,
        JSON.stringify(value)?.slice(0, 40)
      );
    }
  });

  it('accepts exactly the maximum number of items', () => {
    const value = Array.from({ length: MAX_GOAL_ITEMS }, (_, i) => ({ title: `Việc ${i}` }));
    assert.equal(goalItems(value).length, MAX_GOAL_ITEMS);
  });
});
