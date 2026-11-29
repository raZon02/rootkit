const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');

const { createApp } = require('../src/app');
const { createTestClient } = require('./helpers/testClient');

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
      return store.find((u) => Object.entries(where).every(([k, v]) => u[k] === v)) || null;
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
      const found = store.find((r) => Object.entries(where).every(([k, v]) => r[k] === v));
      return found ? wrap(found) : null;
    },
    async findByPk(id) {
      const found = store.find((r) => r.id === id);
      return found ? wrap(found) : null;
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
  let transactionCalls = 0;

  function matchesWhere(record, where = {}) {
    for (const [key, cond] of Object.entries(where)) {
      if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
        if (cond[Op.lt] !== undefined && !(record[key] < cond[Op.lt])) return false;
        if (cond[Op.gt] !== undefined && !(record[key] > cond[Op.gt])) return false;
        if (cond[Op.ne] !== undefined && record[key] === cond[Op.ne]) return false;
      } else if (record[key] !== cond) {
        return false;
      }
    }
    return true;
  }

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
    getTransactionCalls() {
      return transactionCalls;
    },
    async transaction(work) {
      transactionCalls += 1;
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
      const rows = store
        .filter((b) => matchesWhere(b, where))
        .sort((a, b) => `${a.booking_date}:${a.start_time}`.localeCompare(`${b.booking_date}:${b.start_time}`));
      return rows.map(wrap);
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = {
        id: crypto.randomUUID(),
        status: 'PENDING',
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

function getFutureDate(daysAhead = 7) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

test('Phase 4 Staff/Admin Approval Queue, Transactional Overlap & Review Suite', async (t) => {
  const userModel = createInMemoryUserModel();
  const roomModel = createInMemoryRoomModel();
  const bookingModel = createInMemoryBookingModel();
  const app = createApp({ userModel, roomModel, bookingModel });
  const request = () => createTestClient(app);

  const studentPass = await bcrypt.hash('Student123!', 10);
  const staffPass = await bcrypt.hash('Staff123!', 10);
  const adminPass = await bcrypt.hash('Admin123!', 10);

  await userModel.create({
    name: 'Amina Student',
    email: 'amina@uni.edu',
    password_hash: studentPass,
    role: 'STUDENT',
    student_or_staff_id: 'STU-101',
    is_active: true,
  });
  await userModel.create({
    name: 'Bilal Student',
    email: 'bilal@uni.edu',
    password_hash: studentPass,
    role: 'STUDENT',
    student_or_staff_id: 'STU-102',
    is_active: true,
  });
  const staffUser = await userModel.create({
    name: 'Dr. Karim Staff',
    email: 'karim@uni.edu',
    password_hash: staffPass,
    role: 'STAFF',
    student_or_staff_id: 'STF-201',
    is_active: true,
  });
  const adminUser = await userModel.create({
    name: 'Admin Reviewer',
    email: 'admin@uni.edu',
    password_hash: adminPass,
    role: 'ADMIN',
    student_or_staff_id: 'ADM-001',
    is_active: true,
  });

  const labRoom = await roomModel.create({
    name: 'AI Lab',
    room_number: 'CS-302',
    type: 'LAB',
    capacity: 30,
    building: 'Science Wing',
    floor: '3rd Floor',
    status: 'ACTIVE',
  });
  const seminarRoom = await roomModel.create({
    name: 'Seminar Hall',
    room_number: 'SEM-201',
    type: 'SEMINAR_ROOM',
    capacity: 20,
    building: 'Library',
    floor: '2nd Floor',
    status: 'ACTIVE',
  });

  const studentLoginA = await request().post('/api/auth/login').send({
    email: 'amina@uni.edu',
    password: 'Student123!',
  });
  const studentLoginB = await request().post('/api/auth/login').send({
    email: 'bilal@uni.edu',
    password: 'Student123!',
  });
  const staffLogin = await request().post('/api/auth/login').send({
    email: 'karim@uni.edu',
    password: 'Staff123!',
  });
  const adminLogin = await request().post('/api/auth/login').send({
    email: 'admin@uni.edu',
    password: 'Admin123!',
  });

  const studentTokenA = studentLoginA.body.data.accessToken;
  const studentTokenB = studentLoginB.body.data.accessToken;
  const staffToken = staffLogin.body.data.accessToken;
  const adminToken = adminLogin.body.data.accessToken;

  const targetDate = getFutureDate(7);
  const otherDate = getFutureDate(8);

  const b1 = await request()
    .post('/api/bookings')
    .set('Authorization', `Bearer ${studentTokenA}`)
    .send({
      room_id: labRoom.id,
      booking_date: targetDate,
      start_time: '10:00',
      end_time: '12:00',
      title: 'Robotics Workshop',
      purpose: 'Hands-on robotics lab training.',
    });
  const b2 = await request()
    .post('/api/bookings')
    .set('Authorization', `Bearer ${studentTokenB}`)
    .send({
      room_id: labRoom.id,
      booking_date: targetDate,
      start_time: '11:00',
      end_time: '13:00',
      title: 'Competing Lab Session',
      purpose: 'Distributed systems lab practice.',
    });
  const b3 = await request()
    .post('/api/bookings')
    .set('Authorization', `Bearer ${studentTokenA}`)
    .send({
      room_id: seminarRoom.id,
      booking_date: otherDate,
      start_time: '14:00',
      end_time: '15:30',
      title: 'Thesis Defense Prep',
      purpose: 'Mock defense presentation.',
    });

  const booking1Id = b1.body.data.booking.id;
  const booking2Id = b2.body.data.booking.id;
  const booking3Id = b3.body.data.booking.id;

  await t.test('1. RBAC blocks STUDENT (403) and allows STAFF/ADMIN (200) on GET /api/bookings', async () => {
    const unauth = await request().get('/api/bookings');
    assert.equal(unauth.status, 401);

    const studentRes = await request()
      .get('/api/bookings')
      .set('Authorization', `Bearer ${studentTokenA}`);
    assert.equal(studentRes.status, 403);

    const staffRes = await request()
      .get('/api/bookings')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(staffRes.status, 200);
    assert.equal(staffRes.body.data.bookings.length, 3);
    assert.ok(staffRes.body.data.bookings[0].requester);
    assert.equal(staffRes.body.data.bookings[0].requester.password_hash, undefined);
  });

  await t.test('2. GET /api/bookings supports status, roomType, date, and search filters', async () => {
    const badDate = await request()
      .get('/api/bookings?date=invalid-date')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(badDate.status, 400);

    const seminarOnly = await request()
      .get('/api/bookings?roomType=SEMINAR_ROOM')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(seminarOnly.status, 200);
    assert.equal(seminarOnly.body.data.bookings.length, 1);
    assert.equal(seminarOnly.body.data.bookings[0].id, booking3Id);

    const dateOnly = await request()
      .get(`/api/bookings?date=${targetDate}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(dateOnly.status, 200);
    assert.equal(dateOnly.body.data.bookings.length, 2);

    const searchRes = await request()
      .get('/api/bookings?search=bilal')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.bookings.length, 1);
    assert.equal(searchRes.body.data.bookings[0].id, booking2Id);
  });

  await t.test('3. Review validation enforces APPROVED/REJECTED and requires rejection_reason on rejection', async () => {
    const studentReview = await request()
      .patch(`/api/bookings/${booking1Id}/review`)
      .set('Authorization', `Bearer ${studentTokenA}`)
      .send({ status: 'APPROVED' });
    assert.equal(studentReview.status, 403);

    const badStatus = await request()
      .patch(`/api/bookings/${booking1Id}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'MAYBE' });
    assert.equal(badStatus.status, 400);

    const missingReason = await request()
      .patch(`/api/bookings/${booking3Id}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'REJECTED', rejection_reason: ' ' });
    assert.equal(missingReason.status, 400);
    assert.ok(missingReason.body.errors.rejection_reason);
  });

  await t.test('4. STAFF approval runs inside transaction, records reviewed_by, and blocks overlapping approval (409)', async () => {
    const beforeTx = bookingModel.getTransactionCalls();

    const approve1 = await request()
      .patch(`/api/bookings/${booking1Id}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(approve1.status, 200);
    assert.equal(approve1.body.data.booking.status, 'APPROVED');
    assert.equal(approve1.body.data.booking.reviewed_by, staffUser.id);
    assert.equal(approve1.body.data.booking.reviewer.name, staffUser.name);
    assert.ok(approve1.body.data.booking.reviewed_at);
    assert.equal(bookingModel.getTransactionCalls(), beforeTx + 1);

    // Competing overlapping request must be blocked by transactional overlap re-check
    const approveConflict = await request()
      .patch(`/api/bookings/${booking2Id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(approveConflict.status, 409);
    assert.equal(bookingModel.getTransactionCalls(), beforeTx + 2);

    // Room availability endpoint reflects the newly approved booking
    const availRes = await request()
      .get(`/api/rooms/${labRoom.id}/availability?date=${targetDate}`)
      .set('Authorization', `Bearer ${studentTokenA}`);
    assert.equal(availRes.status, 200);
    assert.equal(availRes.body.data.bookedSlots.length, 1);
    assert.equal(availRes.body.data.bookedSlots[0].id, booking1Id);
  });

  await t.test('5. ADMIN can reject pending request with reason, and re-reviewing non-PENDING returns 400', async () => {
    const reject2 = await request()
      .patch(`/api/bookings/${booking2Id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'REJECTED',
        rejection_reason: 'Slot already approved for Robotics Workshop.',
      });
    assert.equal(reject2.status, 200);
    assert.equal(reject2.body.data.booking.status, 'REJECTED');
    assert.equal(reject2.body.data.booking.reviewed_by, adminUser.id);
    assert.equal(
      reject2.body.data.booking.rejection_reason,
      'Slot already approved for Robotics Workshop.'
    );

    const reReview = await request()
      .patch(`/api/bookings/${booking1Id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REJECTED', rejection_reason: 'Changed mind' });
    assert.equal(reReview.status, 400);

    // Student B sees the rejection_reason in my-requests
    const myB = await request()
      .get('/api/bookings/my-requests')
      .set('Authorization', `Bearer ${studentTokenB}`);
    assert.equal(myB.status, 200);
    assert.equal(myB.body.data.bookings[0].status, 'REJECTED');
    assert.equal(
      myB.body.data.bookings[0].rejection_reason,
      'Slot already approved for Robotics Workshop.'
    );
  });

  await t.test('6. Approving a booking for a MAINTENANCE room returns 400', async () => {
    await seminarRoom.update({ status: 'MAINTENANCE' });

    const maintApprove = await request()
      .patch(`/api/bookings/${booking3Id}/review`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'APPROVED' });
    assert.equal(maintApprove.status, 400);
  });
});
