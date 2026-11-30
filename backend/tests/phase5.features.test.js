const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');

const { createApp } = require('../src/app');
const { createTestClient } = require('./helpers/testClient');

function matchesWhere(record, where = {}) {
  for (const [key, cond] of Object.entries(where)) {
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      if (cond[Op.lt] !== undefined && !(record[key] < cond[Op.lt])) return false;
      if (cond[Op.gt] !== undefined && !(record[key] > cond[Op.gt])) return false;
      if (cond[Op.ne] !== undefined && record[key] === cond[Op.ne]) return false;
      if (cond[Op.gte] !== undefined && !(record[key] >= cond[Op.gte])) return false;
      if (cond[Op.in] !== undefined && !cond[Op.in].includes(record[key])) return false;
    } else if (record[key] !== cond) {
      return false;
    }
  }
  return true;
}

function createInMemoryUserModel() {
  const store = [];
  return {
    _store: store,
    async findOne({ where }) {
      if (where[Op.or]) {
        return (
          store.find((u) =>
            where[Op.or].some((cond) => Object.entries(cond).every(([k, v]) => u[k] === v))
          ) || null
        );
      }
      return store.find((u) => matchesWhere(u, where)) || null;
    },
    async findByPk(id, options = {}) {
      const found = store.find((u) => u.id === id) || null;
      if (!found) return null;
      if (options.attributes) {
        const picked = {};
        for (const attr of options.attributes) picked[attr] = found[attr];
        return picked;
      }
      return { ...found };
    },
    async findAll({ where = {} } = {}) {
      return store.filter((u) => matchesWhere(u, where)).map((u) => ({ ...u }));
    },
    async create(data) {
      const record = { id: crypto.randomUUID(), ...data };
      store.push(record);
      return { ...record };
    },
  };
}

function createInMemoryRoomModel() {
  const store = [];
  function wrap(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrap(record);
      },
    };
  }
  return {
    _store: store,
    async findOne({ where }) {
      const found = store.find((r) => matchesWhere(r, where));
      return found ? wrap(found) : null;
    },
    async findByPk(id) {
      const found = store.find((r) => r.id === id);
      return found ? wrap(found) : null;
    },
    async findAll({ where = {} } = {}) {
      return store.filter((r) => matchesWhere(r, where)).map(wrap);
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
      store.push(record);
      return wrap(record);
    },
  };
}

function createInMemoryBookingModel() {
  const store = [];
  function wrap(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrap(record);
      },
    };
  }
  return {
    _store: store,
    async transaction(work) {
      return work({ LOCK: { UPDATE: 'UPDATE' } });
    },
    async findOne({ where = {} }) {
      const found = store.find((b) => matchesWhere(b, where));
      return found ? wrap(found) : null;
    },
    async findByPk(id) {
      const found = store.find((b) => b.id === id);
      return found ? wrap(found) : null;
    },
    async findAll({ where = {} } = {}) {
      return store.filter((b) => matchesWhere(b, where)).map(wrap);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        status: 'PENDING',
        requested_equipment: [],
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        ...data,
        created_at: now,
        updated_at: now,
      };
      store.push(record);
      return wrap(record);
    },
  };
}

function createInMemoryNotificationModel() {
  const store = [];
  function wrap(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrap(record);
      },
    };
  }
  return {
    _store: store,
    async findByPk(id) {
      const found = store.find((n) => n.id === id);
      return found ? wrap(found) : null;
    },
    async findAll({ where = {}, limit } = {}) {
      let rows = store
        .filter((n) => matchesWhere(n, where))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      if (limit) rows = rows.slice(0, limit);
      return rows.map(wrap);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        is_read: false,
        ...data,
        created_at: now,
        updated_at: now,
      };
      store.push(record);
      return wrap(record);
    },
  };
}

function createInMemoryPolicyModel() {
  const store = [];
  function wrap(record) {
    return {
      ...record,
      async update(updates) {
        Object.assign(record, updates, { updated_at: new Date().toISOString() });
        return wrap(record);
      },
    };
  }
  return {
    _store: store,
    async findOne({ where = {} }) {
      const found = store.find((p) => matchesWhere(p, where));
      return found ? wrap(found) : null;
    },
    async create(data) {
      const record = { ...data, created_at: new Date().toISOString() };
      store.push(record);
      return wrap(record);
    },
  };
}

function getFutureDate(daysAhead = 5) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

test('Extended Platform Features Suite (6 Modules)', async (t) => {
  const userModel = createInMemoryUserModel();
  const roomModel = createInMemoryRoomModel();
  const bookingModel = createInMemoryBookingModel();
  const notificationModel = createInMemoryNotificationModel();
  const policyModel = createInMemoryPolicyModel();

  const app = createApp({
    userModel,
    roomModel,
    bookingModel,
    notificationModel,
    policyModel,
  });
  const request = () => createTestClient(app);

  const passHash = await bcrypt.hash('Password123!', 10);
  const student = await userModel.create({
    name: 'Amina Student',
    email: 'amina@uni.edu',
    password_hash: passHash,
    role: 'STUDENT',
    student_or_staff_id: 'STU-101',
    is_active: true,
  });
  await userModel.create({
    name: 'Dr. Karim Staff',
    email: 'karim@uni.edu',
    password_hash: passHash,
    role: 'STAFF',
    student_or_staff_id: 'STF-201',
    is_active: true,
  });
  await userModel.create({
    name: 'Admin User',
    email: 'admin@uni.edu',
    password_hash: passHash,
    role: 'ADMIN',
    student_or_staff_id: 'ADM-001',
    is_active: true,
  });

  const labA = await roomModel.create({
    name: 'AI Lab A',
    room_number: 'CS-301',
    type: 'LAB',
    capacity: 30,
    building: 'Science',
    floor: '3rd',
    status: 'ACTIVE',
  });
  const labB = await roomModel.create({
    name: 'Systems Lab B',
    room_number: 'CS-302',
    type: 'LAB',
    capacity: 35,
    building: 'Science',
    floor: '3rd',
    status: 'ACTIVE',
  });
  const hall = await roomModel.create({
    name: 'Lecture Hall',
    room_number: 'LH-101',
    type: 'CLASSROOM',
    capacity: 60,
    building: 'Block A',
    floor: '1st',
    status: 'ACTIVE',
  });
  await roomModel.create({
    name: 'Offline Seminar',
    room_number: 'SEM-99',
    type: 'SEMINAR_ROOM',
    capacity: 40,
    building: 'Annex',
    floor: '2nd',
    status: 'MAINTENANCE',
  });

  const sLogin = await request().post('/api/auth/login').send({
    email: 'amina@uni.edu',
    password: 'Password123!',
  });
  const stLogin = await request().post('/api/auth/login').send({
    email: 'karim@uni.edu',
    password: 'Password123!',
  });
  const adLogin = await request().post('/api/auth/login').send({
    email: 'admin@uni.edu',
    password: 'Password123!',
  });

  const studentToken = sLogin.body.data.accessToken;
  const staffToken = stLogin.body.data.accessToken;
  const adminToken = adLogin.body.data.accessToken;

  const targetDate = getFutureDate(5);

  await bookingModel.create({
    user_id: student.id,
    room_id: labA.id,
    booking_date: targetDate,
    start_time: '10:00:00',
    end_time: '12:00:00',
    title: '=SUM(1,2) Approved Lab',
    purpose: 'Pre-approved faculty robotics practical.',
    status: 'APPROVED',
  });

  await t.test('1. Time-window room filter returns only ACTIVE unbooked rooms', async () => {
    const badRes = await request()
      .get(`/api/rooms?date=${targetDate}&startTime=13:00&endTime=11:00`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(badRes.status, 400);

    const freeRes = await request()
      .get(`/api/rooms?date=${targetDate}&startTime=10:30&endTime=11:30`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(freeRes.status, 200);
    const freeCodes = freeRes.body.data.rooms.map((r) => r.room_number);
    assert.ok(!freeCodes.includes('CS-301'));
    assert.ok(!freeCodes.includes('SEM-99'));
    assert.ok(freeCodes.includes('CS-302'));
    assert.ok(freeCodes.includes('LH-101'));
  });

  await t.test('2. Conflicting booking returns smart alternative rooms and /alternatives works', async () => {
    const conflictRes = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: labA.id,
        booking_date: targetDate,
        start_time: '10:30',
        end_time: '11:30',
        title: 'Conflicting Robotics',
        purpose: 'Should suggest CS-302 first since it matches LAB type.',
      });
    assert.equal(conflictRes.status, 409);
    assert.ok(Array.isArray(conflictRes.body.alternatives));
    assert.equal(conflictRes.body.alternatives[0].room_number, 'CS-302');

    const altRes = await request()
      .get(
        `/api/bookings/alternatives?roomId=${labA.id}&date=${targetDate}&startTime=10:30&endTime=11:30`
      )
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(altRes.status, 200);
    assert.equal(altRes.body.data.alternatives[0].room_number, 'CS-302');
  });

  let seriesFirstId = '';
  await t.test('3. Weekly recurring bookings create grouped series with equipment requests', async () => {
    const badSeries = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: labB.id,
        booking_date: targetDate,
        start_time: '14:00',
        end_time: '15:00',
        title: 'Bad Series',
        purpose: 'Occurrences below minimum 2 should fail.',
        recurrence_type: 'WEEKLY',
        occurrences: 1,
      });
    assert.equal(badSeries.status, 400);

    const seriesRes = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: labB.id,
        booking_date: targetDate,
        start_time: '14:00',
        end_time: '15:30',
        title: 'Weekly AI Study Group',
        purpose: 'Weekly collaborative machine learning lab exercises.',
        recurrence_type: 'WEEKLY',
        occurrences: 3,
        requested_equipment: ['Projector', 'HDMI / USB-C Adapter', 'Projector'],
      });
    assert.equal(seriesRes.status, 201);
    assert.equal(seriesRes.body.data.bookings.length, 3);
    assert.equal(seriesRes.body.data.bookings[0].recurrence_total, 3);
    assert.equal(seriesRes.body.data.bookings[2].recurrence_index, 3);
    assert.deepEqual(seriesRes.body.data.bookings[0].requested_equipment, [
      'Projector',
      'HDMI / USB-C Adapter',
    ]);
    assert.equal(
      seriesRes.body.data.bookings[0].recurrence_group_id,
      seriesRes.body.data.bookings[1].recurrence_group_id
    );
    seriesFirstId = seriesRes.body.data.bookings[0].id;
  });

  await t.test('4. Notifications alert staff on submission and student on approval, with read controls', async () => {
    const staffNotifs = await request()
      .get('/api/notifications')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(staffNotifs.status, 200);
    assert.ok(staffNotifs.body.data.unreadCount >= 1);

    const approveRes = await request()
      .patch(`/api/bookings/${seriesFirstId}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(approveRes.status, 200);

    const studentNotifs = await request()
      .get('/api/notifications')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentNotifs.status, 200);
    assert.equal(studentNotifs.body.data.unreadCount, 1);
    assert.equal(studentNotifs.body.data.notifications[0].type, 'BOOKING_APPROVED');

    const notifId = studentNotifs.body.data.notifications[0].id;
    const wrongOwner = await request()
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(wrongOwner.status, 403);

    const readOk = await request()
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(readOk.status, 200);
    assert.equal(readOk.body.data.notification.is_read, true);
  });

  await t.test('5. Booking policies enforce duration, advance window, and max pending limits', async () => {
    const studentUpdate = await request()
      .patch('/api/policies')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ max_pending_per_user: 10 });
    assert.equal(studentUpdate.status, 403);

    const adminUpdate = await request()
      .patch('/api/policies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        max_pending_per_user: 2,
        max_duration_minutes: 120,
        max_advance_days: 30,
      });
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.body.data.policy.max_duration_minutes, 120);

    const tooLong = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: hall.id,
        booking_date: targetDate,
        start_time: '09:00',
        end_time: '12:00',
        title: 'Long Session',
        purpose: 'Exceeds the 120-minute maximum duration policy.',
      });
    assert.equal(tooLong.status, 400);

    // Student currently has 2 pending requests from the 3-week series (1 was approved)
    const overLimit = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        room_id: hall.id,
        booking_date: targetDate,
        start_time: '09:00',
        end_time: '10:00',
        title: 'Third Pending',
        purpose: 'Should exceed max_pending_per_user of 2.',
      });
    assert.equal(overLimit.status, 400);
  });

  await t.test('6. Analytics and formula-safe CSV export are STAFF/ADMIN only', async () => {
    const studentAnalytics = await request()
      .get('/api/bookings/analytics')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentAnalytics.status, 403);

    const analyticsRes = await request()
      .get('/api/bookings/analytics')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.data.summary.approvedCount, 2);
    assert.equal(analyticsRes.body.data.summary.pendingCount, 2);
    assert.equal(analyticsRes.body.data.summary.totalApprovedHours, 3.5);
    assert.ok(analyticsRes.body.data.topRooms.length >= 2);

    const csvRes = await request()
      .get('/api/bookings/export.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers['content-type'], /text\/csv/);
    assert.match(csvRes.text, /Booking ID,Status,Date/);
    // Verify formula injection neutralization
    assert.match(csvRes.text, /"'=SUM\(1,2\) Approved Lab"/);
  });
});
