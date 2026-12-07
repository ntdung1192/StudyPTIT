// Integration test: gọi API thật qua Express với một database MongoDB thật.
// Chỉ chạy khi có TEST_MONGODB_URI (cần replica set để dùng transaction, ví dụ MongoDB Atlas).
// Test luôn dùng database riêng tên studyptit_integration_test và xóa sạch dữ liệu trong đó trước và sau khi chạy.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

import { invokeApp } from './testing/invokeApp.js';

const TEST_DB = 'studyptit_integration_test';
const uri = process.env.TEST_MONGODB_URI;
process.env.JWT_SECRET ||= 'test-secret-key-for-studyptit-unit-tests-12345';

const { default: app } = await import('./app.js');
const { GroupMember } = await import('./models/GroupMember.js');
const { GroupTask } = await import('./models/GroupTask.js');
const { mailer } = await import('./lib/mailer.js');

const call = (method, url, { token, body } = {}) =>
  invokeApp(app, {
    method,
    url: `/api/v1${url}`,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? null : JSON.stringify(body),
  });

// Xóa dữ liệu từng collection thay vì dropDatabase: tài khoản Atlas thường chỉ có quyền readWrite.
const clearTestDatabase = async () => {
  assert.equal(mongoose.connection.name, TEST_DB);
  for (const name of mongoose.modelNames()) await mongoose.model(name).deleteMany({});
};

let counter = 0;
async function newUser(password = 'MatKhau123!') {
  counter += 1;
  const email = `user${counter}.${Date.now()}@integration.test`;
  const reg = await call('POST', '/auth/register', {
    body: { name: `Người dùng ${counter}`, email, password },
  });
  assert.equal(reg.status, 201, reg.text);
  const login = await call('POST', '/auth/login', { body: { email, password } });
  assert.equal(login.status, 200, login.text);
  return { email, password, token: login.json.data.token, id: login.json.data.user.id };
}

describe('API integration (MongoDB thật)', { skip: !uri && 'chưa đặt TEST_MONGODB_URI' }, () => {
  before(async () => {
    await mongoose.connect(uri, { dbName: TEST_DB });
    // Tạo sẵn collection và index (email duy nhất) trước khi chạy transaction.
    for (const name of mongoose.modelNames()) await mongoose.model(name).init();
    await clearTestDatabase();
  });

  after(async () => {
    try {
      await clearTestDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });

  describe('xác thực', () => {
    it('đăng ký, đăng nhập và đọc hồ sơ bằng token', async () => {
      const user = await newUser();
      const me = await call('GET', '/auth/me', { token: user.token });
      assert.equal(me.status, 200);
      assert.equal(me.json.data.user.email, user.email);
      assert.equal(me.json.data.user.passwordHash, undefined);
    });

    it('từ chối email trùng với 409', async () => {
      const user = await newUser();
      const again = await call('POST', '/auth/register', {
        body: { name: 'Trùng', email: user.email, password: 'MatKhau123!' },
      });
      assert.equal(again.status, 409);
      assert.equal(again.json.error.code, 'EMAIL_ALREADY_EXISTS');
    });

    it('khóa đăng nhập sau 5 lần sai, kể cả khi lần sau nhập đúng', async () => {
      const user = await newUser();
      for (let i = 0; i < 5; i += 1) {
        const wrong = await call('POST', '/auth/login', {
          body: { email: user.email, password: 'SaiMatKhau!' },
        });
        assert.equal(wrong.status, 401);
      }
      const locked = await call('POST', '/auth/login', {
        body: { email: user.email, password: user.password },
      });
      assert.equal(locked.status, 429);
      assert.equal(locked.json.error.code, 'TOO_MANY_ATTEMPTS');
      assert.ok(Number(locked.headers['retry-after']) > 0);
    });

    it('đăng xuất thu hồi token trên server', async () => {
      const user = await newUser();
      assert.equal((await call('POST', '/auth/logout', { token: user.token })).status, 204);
      assert.equal((await call('GET', '/auth/me', { token: user.token })).status, 401);
    });

    it('đổi mật khẩu: kiểm tra mật khẩu cũ, thu hồi token cũ, cấp token mới', async () => {
      const user = await newUser();
      const wrong = await call('PATCH', '/auth/password', {
        token: user.token,
        body: { currentPassword: 'SaiMatKhau!', newPassword: 'MatKhauMoi456!' },
      });
      assert.equal(wrong.status, 400);
      assert.equal(wrong.json.error.code, 'INVALID_CURRENT_PASSWORD');

      const changed = await call('PATCH', '/auth/password', {
        token: user.token,
        body: { currentPassword: user.password, newPassword: 'MatKhauMoi456!' },
      });
      assert.equal(changed.status, 200, changed.text);
      assert.equal((await call('GET', '/auth/me', { token: user.token })).status, 401);
      const fresh = changed.json.data.token;
      assert.equal((await call('GET', '/auth/me', { token: fresh })).status, 200);

      const relogin = await call('POST', '/auth/login', {
        body: { email: user.email, password: 'MatKhauMoi456!' },
      });
      assert.equal(relogin.status, 200);
    });
    it('quên mật khẩu: gửi link qua email, đặt mật khẩu mới, link chỉ dùng một lần', async () => {
      const user = await newUser();
      const sent = [];
      const originalSend = mailer.send;
      mailer.send = async (mail) => sent.push(mail);
      try {
        const unknown = await call('POST', '/auth/forgot-password', {
          body: { email: 'khongtontai@integration.test' },
        });
        assert.equal(unknown.status, 200);
        assert.equal(sent.length, 0);

        const asked = await call('POST', '/auth/forgot-password', {
          body: { email: user.email.toUpperCase() },
        });
        assert.equal(asked.status, 200);
        assert.equal(asked.json.data.message, unknown.json.data.message);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].to, user.email);
        const token = sent[0].text.match(/token=([0-9a-f]{64})/)[1];

        const bad = await call('POST', '/auth/reset-password', {
          body: { token: 'a'.repeat(64), password: 'MatKhauMoi456!' },
        });
        assert.equal(bad.status, 400);
        assert.equal(bad.json.error.code, 'INVALID_RESET_TOKEN');

        const reset = await call('POST', '/auth/reset-password', {
          body: { token, password: 'MatKhauMoi456!' },
        });
        assert.equal(reset.status, 204, reset.text);
        assert.equal((await call('GET', '/auth/me', { token: user.token })).status, 401);
        const relogin = await call('POST', '/auth/login', {
          body: { email: user.email, password: 'MatKhauMoi456!' },
        });
        assert.equal(relogin.status, 200);

        const reused = await call('POST', '/auth/reset-password', {
          body: { token, password: 'MatKhauKhac789!' },
        });
        assert.equal(reused.status, 400);
      } finally {
        mailer.send = originalSend;
      }
    });
  });

  describe('dữ liệu cá nhân', () => {
    it('người khác đoán đúng id công việc vẫn nhận 404', async () => {
      const owner = await newUser();
      const other = await newUser();
      const task = await call('POST', '/tasks', {
        token: owner.token,
        body: { title: 'Bài tập Giải tích', dueAt: '2027-01-10T10:00:00.000Z' },
      });
      assert.equal(task.status, 201);
      const peek = await call('GET', `/tasks/${task.json.data.id}`, { token: other.token });
      assert.equal(peek.status, 404);
    });

    it('Tổng quan hiện việc đã quá hạn', async () => {
      const user = await newUser();
      await call('POST', '/tasks', {
        token: user.token,
        body: { title: 'Việc quá hạn', dueAt: '2020-01-01T00:00:00.000Z' },
      });
      const summary = await call('GET', '/dashboard/summary', { token: user.token });
      assert.equal(summary.status, 200);
      assert.deepEqual(
        summary.json.data.overdueTasks.map((t) => t.title),
        ['Việc quá hạn']
      );
    });
  });

  describe('lịch học', () => {
    const slot = { title: 'Ôn tập', startsAt: '2027-02-01T03:00:00.000Z' };

    it('từ chối buổi học trùng giờ với 409', async () => {
      const user = await newUser();
      const first = await call('POST', '/schedules', {
        token: user.token,
        body: { ...slot, endsAt: '2027-02-01T04:00:00.000Z' },
      });
      assert.equal(first.status, 201, first.text);
      const clash = await call('POST', '/schedules', {
        token: user.token,
        body: {
          title: 'Trùng',
          startsAt: '2027-02-01T03:30:00.000Z',
          endsAt: '2027-02-01T04:30:00.000Z',
        },
      });
      assert.equal(clash.status, 409);
      assert.equal(clash.json.error.code, 'SCHEDULE_CONFLICT');
    });

    it('nhiều request trùng giờ gửi cùng lúc chỉ tạo được đúng một buổi', async () => {
      const user = await newUser();
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('POST', '/schedules', {
            token: user.token,
            body: { ...slot, endsAt: '2027-02-01T04:00:00.000Z' },
          })
        )
      );
      const statuses = results.map((r) => r.status).sort();
      assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
      const list = await call('GET', '/schedules', { token: user.token });
      assert.equal(list.json.data.length, 1);
    });
  });

  describe('nhóm học tập và phân quyền', () => {
    it('người ngoài nhận 404, thành viên vượt quyền nhận 403, OWNER xóa được cả nhóm', async () => {
      const owner = await newUser();
      const member = await newUser();
      const outsider = await newUser();

      const created = await call('POST', '/groups', {
        token: owner.token,
        body: { name: 'BTL Lập trình Web' },
      });
      assert.equal(created.status, 201, created.text);
      const groupId = created.json.data.id;

      assert.equal(
        (await call('GET', `/groups/${groupId}`, { token: outsider.token })).status,
        404
      );

      const invite = await call('POST', `/groups/${groupId}/invitations`, {
        token: owner.token,
        body: { email: member.email },
      });
      assert.equal(invite.status, 201, invite.text);
      // Lời mời đang chờ thì chưa được xem nhóm.
      assert.equal((await call('GET', `/groups/${groupId}`, { token: member.token })).status, 404);
      const accept = await call('PATCH', `/group-invitations/${invite.json.data.id}`, {
        token: member.token,
        body: { status: 'ACTIVE' },
      });
      assert.equal(accept.status, 200);
      assert.equal((await call('GET', `/groups/${groupId}`, { token: member.token })).status, 200);

      const task = await call('POST', `/groups/${groupId}/tasks`, {
        token: owner.token,
        body: { title: 'Vẽ sơ đồ', assigneeId: member.id, dueAt: '2027-03-01T00:00:00.000Z' },
      });
      assert.equal(task.status, 201, task.text);

      const memberInvites = await call('POST', `/groups/${groupId}/invitations`, {
        token: member.token,
        body: { email: outsider.email },
      });
      assert.equal(memberInvites.status, 403);
      assert.equal(
        (await call('DELETE', `/groups/${groupId}`, { token: member.token })).status,
        403
      );
      assert.equal(
        (await call('DELETE', `/groups/${groupId}`, { token: outsider.token })).status,
        404
      );

      assert.equal(
        (await call('DELETE', `/groups/${groupId}`, { token: owner.token })).status,
        204
      );
      assert.equal(await GroupMember.countDocuments({ groupId }), 0);
      assert.equal(await GroupTask.countDocuments({ groupId }), 0);
      assert.equal((await call('GET', `/groups/${groupId}`, { token: owner.token })).status, 404);
    });
  });
});
