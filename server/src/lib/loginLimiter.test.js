import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createLoginLimiter } from './loginLimiter.js';

describe('login limiter', () => {
  it('locks a key after the maximum number of failures and unlocks after the window', () => {
    let clock = 0;
    const limiter = createLoginLimiter({ maxFailures: 3, windowMs: 1000, now: () => clock });
    for (let i = 0; i < 2; i += 1) limiter.recordFailure('ip|a@b.c');
    assert.equal(limiter.retryAfterSeconds('ip|a@b.c'), 0);
    limiter.recordFailure('ip|a@b.c');
    assert.equal(limiter.retryAfterSeconds('ip|a@b.c'), 1);
    assert.equal(limiter.retryAfterSeconds('ip|other@b.c'), 0);
    clock = 1000;
    assert.equal(limiter.retryAfterSeconds('ip|a@b.c'), 0);
  });

  it('clears failures after a successful login', () => {
    const limiter = createLoginLimiter({ maxFailures: 2, windowMs: 1000, now: () => 0 });
    limiter.recordFailure('k');
    limiter.recordFailure('k');
    assert.ok(limiter.retryAfterSeconds('k') > 0);
    limiter.reset('k');
    assert.equal(limiter.retryAfterSeconds('k'), 0);
  });
});
