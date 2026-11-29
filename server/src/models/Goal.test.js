import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import mongoose from 'mongoose';

import { Goal } from './Goal.js';

const ownerId = new mongoose.Types.ObjectId();

async function validatedGoal(fields) {
  const goal = new Goal({ ownerId, title: 'Học React', ...fields });
  await goal.validate();
  return goal;
}

const items = (...flags) => flags.map((done, index) => ({ title: `Việc ${index + 1}`, done }));

describe('Goal progress from checklist items', () => {
  it('keeps the manual progress when the goal has no items', async () => {
    assert.equal((await validatedGoal({ progress: 40 })).progress, 40);
    assert.equal((await validatedGoal({})).progress, 0);
  });

  it('calculates progress as done items / total items', async () => {
    assert.equal((await validatedGoal({ items: items(false, false, false, false) })).progress, 0);
    assert.equal((await validatedGoal({ items: items(true, false, false, false) })).progress, 25);
    assert.equal((await validatedGoal({ items: items(true, true, false, false) })).progress, 50);
    assert.equal((await validatedGoal({ items: items(true, true, true, true) })).progress, 100);
  });

  it('rounds to a whole number', async () => {
    assert.equal((await validatedGoal({ items: items(true, false, false) })).progress, 33);
    assert.equal((await validatedGoal({ items: items(true, true, false) })).progress, 67);
  });

  it('overrides a manual progress when items exist and updates after toggling an item', async () => {
    const goal = await validatedGoal({ progress: 90, items: items(true, false, false, false) });
    assert.equal(goal.progress, 25);
    goal.items[1].done = true;
    await goal.validate();
    assert.equal(goal.progress, 50);
  });

  it('rejects an item without a title', async () => {
    await assert.rejects(validatedGoal({ items: [{ title: '   ', done: false }] }));
  });
});
