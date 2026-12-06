import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { invokeApp as invokeAppIn } from './testing/invokeApp.js';

process.env.JWT_SECRET ||= 'test-secret-key-for-studyptit-unit-tests-12345';

const { default: app } = await import('./app.js');

const invokeApp = (options) => invokeAppIn(app, options);

describe('Express app middleware', () => {
  it('responds to GET /api/v1/health', async () => {
    const res = await invokeApp({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { data: { status: 'ok' } });
  });

  it('sends security headers on every response', async () => {
    const res = await invokeApp({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.match(res.headers['content-security-policy'], /default-src 'none'/);
    assert.equal(res.headers['access-control-allow-origin'], undefined);
  });

  it('returns 400 VALIDATION_ERROR instead of 500 when JSON body is missing', async () => {
    const res = await invokeApp({ method: 'POST', url: '/api/v1/auth/login' });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON payloads', async () => {
    const res = await invokeApp({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":',
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for JSON array body', async () => {
    const res = await invokeApp({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: '[]',
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
  });

  it('returns 401 UNAUTHENTICATED for protected routes without token', async () => {
    const res = await invokeApp({ method: 'GET', url: '/api/v1/subjects' });
    assert.equal(res.status, 401);
    assert.equal(res.json.error.code, 'UNAUTHENTICATED');

    const analyticsRes = await invokeApp({ method: 'GET', url: '/api/v1/analytics' });
    assert.equal(analyticsRes.status, 401);
    assert.equal(analyticsRes.json.error.code, 'UNAUTHENTICATED');
  });
});
