const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');

const { createApp } = require('../src/app');
const { createTestClient } = require('./helpers/testClient');

function futureDate(daysAhead) {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInMemoryModels() {
  const users = [];
  const rooms = [];
  const bookings = [];

  function wrapUser(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrapUser(record);
      },
    };
  }

  function wrapRoom(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrapRoom(record);
      },
    };
  }

  function wrapBooking(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrapBooking(record);
      },
    };
  }

  function matchesWhere(record, where = {}) {
    for (const [key, cond] of Object.entries(where)) {
      if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
        if (cond[Op.lt] !== undefined && !(record[key] < cond[Op.lt])) return false;
        if (cond[Op.gt] !== undefined && !(record[key] > cond[Op.gt])) return false;
        if (cond[Op.gte] !== undefined && !(record[key] >= cond[Op.gte])) return false;
        if (cond[Op.lte] !== undefined && !(record[key] <= cond[Op.lte])) return false;
        if (cond[Op.ne] !== undefined && record[key] === cond[Op.ne]) return false;
      } else if (record[key] !== cond) {
        return false;
      }
    }
    return true;
  }

  const userModel = {
    _store: users,
    async findOne({ where }) {
      if (where[Op.or]) {
        const found =
          users.find((u) =>
            where[Op.or].some((cond) => Object.entries(cond).every(([k, v]) => u[k] === v))
          ) || null;
        return found ? wrapUser(found) : null;
      }
      const found =
        users.find((u) => Object.entries(where).every(([k, v]) => u[k] === v)) || null;
      return found ? wrapUser(found) : null;
    },
    async findByPk(id, options = {}) {
      const found = users.find((u) => u.id === id) || null;
      if (!found) return null;
      if (options.attributes) {
        const picked = {};
        for (const attr of options.attributes) picked[attr] = found[attr];
        return picked;
      }
      return wrapUser(found);
    },
    async findAll() {
      return users.map(wrapUser);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        ...data,
        created_at: now,
        updated_at: now,
      };
      users.push(record);
      return wrapUser(record);
    },
  };

  const roomModel = {
    _store: rooms,
    async findOne({ where }) {
      const found = rooms.find((r) => Object.entries(where).every(([k, v]) => r[k] === v));
      return found ? wrapRoom(found) : null;
    },
    async findByPk(id) {
      const found = rooms.find((r) => r.id === id);
      return found ? wrapRoom(found) : null;
    },
    async findAll() {
      return rooms.map(wrapRoom);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        amenities: [],
        status: 'ACTIVE',
        ...data,
        created_at: now,
        updated_at: now,
      };
      rooms.push(record);
      return wrapRoom(record);
    },
  };

  const bookingModel = {
    _store: bookings,
    async transaction(work) {
      return work({ LOCK: { UPDATE: 'UPDATE' } });
    },
    async findOne({ where = {} }) {
      const found = bookings.find((b) => matchesWhere(b, where));
      return found ? wrapBooking(found) : null;
    },
    async findByPk(id) {
      const found = bookings.find((b) => b.id === id);
      return found ? wrapBooking(found) : null;
    },
    async findAll({ where = {} } = {}) {
      return bookings.filter((b) => matchesWhere(b, where)).map(wrapBooking);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        ...data,
        created_at: now,
        updated_at: now,
      };
      bookings.push(record);
      return wrapBooking(record);
    },
  };

  return { userModel, roomModel, bookingModel };
}

test('Phase 5 Admin User Management, Schedule View, Security Hardening & E2E Suite', async (t) => {
  const { userModel, roomModel, bookingModel } = createInMemoryModels();
  const app = createApp({ userModel, roomModel, bookingModel });
  const request = (_app) => createTestClient(_app);

  const studentPass = await bcrypt.hash('Student123!', 10);
  const staffPass = await bcrypt.hash('Staff123!', 10);
  const adminPass = await bcrypt.hash('Admin123!', 10);

  const student = await userModel.create({
    name: 'Nadia Islam',
    email: 'nadia@uni.edu',
    password_hash: studentPass,
    role: 'STUDENT',
    student_or_staff_id: 'STU-501',
    is_active: true,
  });
  const staff = await userModel.create({
    name: 'Prof. Hasan',
    email: 'hasan@uni.edu',
    password_hash: staffPass,
    role: 'STAFF',
    student_or_staff_id: 'STF-501',
    is_active: true,
  });
  const admin = await userModel.create({
    name: 'Portal Admin',
    email: 'admin@uni.edu',
    password_hash: adminPass,
    role: 'ADMIN',
    student_or_staff_id: 'ADM-501',
    is_active: true,
  });

  const studentLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'nadia@uni.edu', password: 'Student123!' });
  const staffLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'hasan@uni.edu', password: 'Staff123!' });
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@uni.edu', password: 'Admin123!' });

  let studentToken = studentLogin.body.data.accessToken;
  const studentCookie = studentLogin.headers['set-cookie'][0].split(';')[0];
  const staffToken = staffLogin.body.data.accessToken;
  const adminToken = adminLogin.body.data.accessToken;

  await t.test('1. Admin user management RBAC, filtering, and self-protection', async () => {
    const unauth = await request(app).patch(`/api/users/${student.id}`).send({ role: 'STAFF' });
    assert.equal(unauth.status, 401);

    const studentPatch = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ role: 'ADMIN' });
    assert.equal(studentPatch.status, 403);

    const staffPatch = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ role: 'STAFF' });
    assert.equal(staffPatch.status, 403);

    // Filter users by role and search
    const filterRes = await request(app)
      .get('/api/users?role=STUDENT&search=nadia')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(filterRes.status, 200);
    assert.equal(filterRes.body.data.users.length, 1);
    assert.equal(filterRes.body.data.users[0].password_hash, undefined);

    // Validation & 404 checks
    const badBody = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'SUPERUSER' });
    assert.equal(badBody.status, 400);

    const missingUser = await request(app)
      .patch(`/api/users/${crypto.randomUUID()}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: false });
    assert.equal(missingUser.status, 404);

    // Self-protection: admin cannot deactivate or demote themselves
    const selfDeactivate = await request(app)
      .patch(`/api/users/${admin.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: false });
    assert.equal(selfDeactivate.status, 400);

    const selfDemote = await request(app)
      .patch(`/api/users/${admin.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'STUDENT' });
    assert.equal(selfDemote.status, 400);
  });

  await t.test('2. Admin can update role & deactivate/reactivate user with immediate 401 enforcement', async () => {
    const promoteRes = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'STAFF' });
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.data.user.role, 'STAFF');
    assert.equal(promoteRes.body.data.user.password_hash, undefined);

    const demoteRes = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'STUDENT' });
    assert.equal(demoteRes.status, 200);
    assert.equal(demoteRes.body.data.user.role, 'STUDENT');

    // Deactivate student
    const deactivateRes = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: false });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.body.data.user.is_active, false);

    // Existing token & refresh cookie immediately blocked
    const meBlocked = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(meBlocked.status, 401);

    const refreshBlocked = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', studentCookie);
    assert.equal(refreshBlocked.status, 401);

    // Reactivate student and re-login
    const reactivateRes = await request(app)
      .patch(`/api/users/${student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_active: true });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.user.is_active, true);

    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nadia@uni.edu', password: 'Student123!' });
    assert.equal(relogin.status, 200);
    studentToken = relogin.body.data.accessToken;
  });

  await t.test('3. Daily & Weekly schedule endpoint returns only APPROVED slots without PII', async () => {
    const unauth = await request(app).get('/api/bookings/schedule');
    assert.equal(unauth.status, 401);

    const day1 = futureDate(3);
    const day2 = futureDate(5);
    const dayOutside = futureDate(12);

    const labRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'AI Research Lab',
        room_number: 'AI-401',
        type: 'LAB',
        capacity: 30,
        building: 'Engineering',
        floor: '4th Floor',
      });
    assert.equal(labRes.status, 201);
    const labId = labRes.body.data.room.id;

    const seminarRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Dean Seminar Room',
        room_number: 'SEM-201',
        type: 'SEMINAR_ROOM',
        capacity: 20,
        building: 'Admin Block',
        floor: '2nd Floor',
      });
    assert.equal(seminarRes.status, 201);
    const seminarId = seminarRes.body.data.room.id;

    // Create 3 bookings: one approved on day1, one pending on day1, one approved on day2
    const b1 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: labId,
        booking_date: day1,
        start_time: '09:00',
        end_time: '10:30',
        title: 'ML Workshop',
        purpose: 'Neural network training lab',
      });
    assert.equal(b1.status, 201);

    const b2 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: labId,
        booking_date: day1,
        start_time: '11:00',
        end_time: '12:00',
        title: 'Pending Study Group',
        purpose: 'Should stay hidden from schedule until approved',
      });
    assert.equal(b2.status, 201);

    const b3 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: seminarId,
        booking_date: day2,
        start_time: '14:00',
        end_time: '15:30',
        title: 'Capstone Briefing',
        purpose: 'Department thesis presentation prep',
      });
    assert.equal(b3.status, 201);

    // Approve b1 and b3
    const a1 = await request(app)
      .patch(`/api/bookings/${b1.body.data.booking.id}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(a1.status, 200);

    const a3 = await request(app)
      .patch(`/api/bookings/${b3.body.data.booking.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(a3.status, 200);

    // Invalid range rejected with 400
    const badRange = await request(app)
      .get(`/api/bookings/schedule?startDate=${day2}&endDate=${day1}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(badRange.status, 400);

    const tooLong = await request(app)
      .get(`/api/bookings/schedule?startDate=${day1}&endDate=${futureDate(50)}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(tooLong.status, 400);

    // Daily view on day1
    const dailyRes = await request(app)
      .get(`/api/bookings/schedule?startDate=${day1}&endDate=${day1}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(dailyRes.status, 200);
    assert.equal(dailyRes.body.data.bookings.length, 1);
    assert.equal(dailyRes.body.data.bookings[0].title, 'ML Workshop');
    assert.equal(dailyRes.body.data.bookings[0].requester, undefined);

    // Weekly view covering day1..day2
    const weeklyRes = await request(app)
      .get(`/api/bookings/schedule?startDate=${day1}&endDate=${dayOutside}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(weeklyRes.status, 200);
    assert.equal(weeklyRes.body.data.bookings.length, 2);

    // Filter weekly schedule by roomType=SEMINAR_ROOM
    const filteredRes = await request(app)
      .get(`/api/bookings/schedule?startDate=${day1}&endDate=${dayOutside}&roomType=SEMINAR_ROOM`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(filteredRes.status, 200);
    assert.equal(filteredRes.body.data.bookings.length, 1);
    assert.equal(filteredRes.body.data.bookings[0].room.room_number, 'SEM-201');
  });

  await t.test('4. Security headers and auth rate limiting return expected protections', async () => {
    const healthRes = await request(app).get('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers['x-powered-by'], undefined);
    assert.equal(healthRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(healthRes.headers['x-frame-options'], 'DENY');
    assert.equal(healthRes.headers['referrer-policy'], 'strict-origin-when-cross-origin');

    // Dedicated app with tight auth rate limit to verify 429 behavior
    const rateLimitedModels = createInMemoryModels();
    const limitedApp = createApp({
      ...rateLimitedModels,
      authRateLimit: { windowMs: 60_000, maxRequests: 2 },
    });

    const attempt1 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@uni.edu', password: 'wrong' });
    assert.equal(attempt1.status, 401);

    const attempt2 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@uni.edu', password: 'wrong' });
    assert.equal(attempt2.status, 401);

    const attempt3 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@uni.edu', password: 'wrong' });
    assert.equal(attempt3.status, 429);
    assert.equal(attempt3.body.success, false);
    assert.ok(attempt3.headers['retry-after']);
  });

  await t.test('5. E2E lifecycle: register -> promote -> room -> book -> approve -> schedule -> conflict', async () => {
    const e2eDate = futureDate(7);

    // Register a brand new student (privilege escalation attempt ignored)
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Farhan Ahmed',
      email: 'farhan@uni.edu',
      password: 'Password123!',
      student_or_staff_id: 'STU-999',
      role: 'ADMIN',
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.user.role, 'STUDENT');
    const farhanId = regRes.body.data.user.id;
    const farhanToken = regRes.body.data.accessToken;

    // Admin creates a new classroom
    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Auditorium 101',
        room_number: 'AUD-101',
        type: 'CLASSROOM',
        capacity: 120,
        building: 'Main Academic',
        floor: '1st Floor',
      });
    assert.equal(roomRes.status, 201);
    const roomId = roomRes.body.data.room.id;

    // Student submits booking request
    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${farhanToken}`)
      .send({
        room_id: roomId,
        booking_date: e2eDate,
        start_time: '15:00',
        end_time: '16:30',
        title: 'Robotics Club Demo',
        purpose: 'Semester showcase for engineering students',
      });
    assert.equal(bookRes.status, 201);
    const bookingId = bookRes.body.data.booking.id;

    // Staff approves request
    const approveRes = await request(app)
      .patch(`/api/bookings/${bookingId}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.booking.status, 'APPROVED');

    // Approved slot appears in schedule
    const schedRes = await request(app)
      .get(`/api/bookings/schedule?startDate=${e2eDate}&endDate=${e2eDate}&roomId=${roomId}`)
      .set('Authorization', `Bearer ${farhanToken}`);
    assert.equal(schedRes.status, 200);
    assert.equal(schedRes.body.data.bookings.length, 1);
    assert.equal(schedRes.body.data.bookings[0].title, 'Robotics Club Demo');

    // Overlapping booking is blocked with 409
    const overlapRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: roomId,
        booking_date: e2eDate,
        start_time: '15:30',
        end_time: '17:00',
        title: 'Conflicting Session',
        purpose: 'Should fail overlap check',
      });
    assert.equal(overlapRes.status, 409);

    // Admin promotes Farhan to STAFF, then Farhan can access Approval Queue
    const promoteFarhan = await request(app)
      .patch(`/api/users/${farhanId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'STAFF' });
    assert.equal(promoteFarhan.status, 200);
    assert.equal(promoteFarhan.body.data.user.role, 'STAFF');

    const farhanQueueRes = await request(app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${farhanToken}`);
    assert.equal(farhanQueueRes.status, 200);
  });
});
