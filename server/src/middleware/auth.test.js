import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import jwt from 'jsonwebtoken';

import { User } from '../models/User.js';
import { requireAuth } from './auth.js';

process.env.JWT_SECRET ||= 'test-secret-key-for-studyptit-unit-tests-12345';

describe('requireAuth', () => {
  it('looks the user up only once when several routers run it on the same request', async (t) => {
    const user = { _id: '6b1279892e729a7fb0d966ed', name: 'Test' };
    const findById = t.mock.method(User, 'findById', async () => user);
    const token = jwt.sign({ sub: user._id }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    const req = { get: (name) => (name === 'authorization' ? `Bearer ${token}` : undefined) };
    const errors = [];
    const next = (error) => error && errors.push(error);

    await requireAuth(req, {}, next);
    await requireAuth(req, {}, next);
    await requireAuth(req, {}, next);

    assert.deepEqual(errors, []);
    assert.equal(req.user, user);
    assert.equal(findById.mock.callCount(), 1);
  });

  it('rejects a token issued before the last logout or password change', async (t) => {
    const user = { _id: '6b1279892e729a7fb0d966ed', name: 'Test', tokenVersion: 2 };
    t.mock.method(User, 'findById', async () => user);
    const sign = (ver) =>
      jwt.sign({ sub: user._id, ver }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    const run = async (token) => {
      const req = { get: () => `Bearer ${token}` };
      let failure = null;
      await requireAuth(req, {}, (error) => (failure = error ?? null));
      return failure;
    };

    assert.equal((await run(sign(1)))?.status, 401);
    assert.equal(await run(sign(2)), null);
  });
});
