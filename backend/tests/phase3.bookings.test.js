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
  return {
    _store: store,
    async findOne({ where }) {
      return store.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) || null;
    },
    async findByPk(id) {
      const found = store.find((r) => r.id === id) || null;
      return found ? { ...found } : null;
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
      return { ...record };
    },
  };
}

function createInMemoryBookingModel() {
  const store = [];

  function matchesWhere(record, where = {}) {
    for (const [key, cond] of Object.entries(where)) {
      if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
        if (cond[Op.lt] !== undefined && !(record[key] < cond[Op.lt])) return false;
        if (cond[Op.gt] !== undefined && !(record[key] > cond[Op.gt])) return false;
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
        .sort((a, b) => `${b.booking_date}:${a.start_time}`.localeCompare(`${a.booking_date}:${b.start_time}`));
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

function getFutureDate(daysAhead = 5) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

test('Phase 3 Student Bookings, Overlap Validation & Cancellation Suite', async (t) => {
  const userModel = createInMemoryUserModel();
  const roomModel = createInMemoryRoomModel();
  const bookingModel = createInMemoryBookingModel();
  const app = createApp({ userModel, roomModel, bookingModel });
  const request = () => createTestClient(app);

  const passHash = await bcrypt.hash('Student123!', 10);
  const studentA = await userModel.create({
    name: 'Student A',
    email: 'studenta@uni.edu',
    password_hash: passHash,
    role: 'STUDENT',
    student_or_staff_id: 'STU-A1',
    is_active: true,
  });
  await userModel.create({
    name: 'Student B',
    email: 'studentb@uni.edu',
    password_hash: passHash,
    role: 'STUDENT',
    student_or_staff_id: 'STU-B1',
    is_active: true,
  });

  const activeRoom = await roomModel.create({
    name: 'Robotics Lab',
    room_number: 'CS-302',
    type: 'LAB',
    capacity: 30,
    building: 'Science Wing',
    floor: '3rd Floor',
    status: 'ACTIVE',
  });
  const maintenanceRoom = await roomModel.create({
    name: 'Old Seminar Room',
    room_number: 'SEM-101',
    type: 'SEMINAR_ROOM',
    capacity: 15,
    building: 'Annex',
    floor: '1st Floor',
    status: 'MAINTENANCE',
  });

  const loginA = await request().post('/api/auth/login').send({
    email: 'studenta@uni.edu',
    password: 'Student123!',
  });
  const loginB = await request().post('/api/auth/login').send({
    email: 'studentb@uni.edu',
    password: 'Student123!',
  });

  const tokenA = loginA.body.data.accessToken;
  const tokenB = loginB.body.data.accessToken;
  const futureDate = getFutureDate(5);
  let bookingIdA = '';

  await t.test('1. Unauthenticated requests to bookings endpoints are rejected with 401', async () => {
    const postRes = await request().post('/api/bookings').send({});
    assert.equal(postRes.status, 401);

    const listRes = await request().get('/api/bookings/my-requests');
    assert.equal(listRes.status, 401);
  });

  await t.test('2. Validation rejects past dates, start >= end, invalid room_id, and maintenance rooms', async () => {
    const badPayload = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        room_id: 'not-a-uuid',
        booking_date: '2020-01-01',
        start_time: '14:00',
        end_time: '12:00',
        title: 'Hi',
        purpose: 'No',
      });
    assert.equal(badPayload.status, 400);
    assert.ok(badPayload.body.errors.room_id);
    assert.ok(badPayload.body.errors.booking_date);
    assert.ok(badPayload.body.errors.end_time);
    assert.ok(badPayload.body.errors.title);
    assert.ok(badPayload.body.errors.purpose);

    const missingRoom = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        room_id: crypto.randomUUID(),
        booking_date: futureDate,
        start_time: '09:00',
        end_time: '10:00',
        title: 'Club Meeting',
        purpose: 'Weekly academic club planning session.',
      });
    assert.equal(missingRoom.status, 404);

    const maintRes = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        room_id: maintenanceRoom.id,
        booking_date: futureDate,
        start_time: '09:00',
        end_time: '10:00',
        title: 'Seminar Prep',
        purpose: 'Preparing seminar presentation slides.',
      });
    assert.equal(maintRes.status, 400);
  });

  await t.test('3. Student can create a PENDING booking request and competing PENDING requests are allowed', async () => {
    const resA = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        room_id: activeRoom.id,
        booking_date: futureDate,
        start_time: '10:00',
        end_time: '12:00',
        title: 'AI Lab Workshop',
        purpose: 'Hands-on neural network lab session for CS301.',
      });
    assert.equal(resA.status, 201);
    assert.equal(resA.body.data.booking.status, 'PENDING');
    assert.equal(resA.body.data.booking.user_id, studentA.id);
    assert.equal(resA.body.data.booking.start_time, '10:00:00');
    assert.equal(resA.body.data.booking.room.room_number, 'CS-302');
    bookingIdA = resA.body.data.booking.id;

    const resB = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        room_id: activeRoom.id,
        booking_date: futureDate,
        start_time: '10:30',
        end_time: '11:30',
        title: 'Competing Lab Request',
        purpose: 'Group study on distributed systems project.',
      });
    assert.equal(resB.status, 201);
  });

  await t.test('4. Overlapping APPROVED bookings block new requests (409) and appear in room availability', async () => {
    await bookingModel.create({
      user_id: studentA.id,
      room_id: activeRoom.id,
      booking_date: futureDate,
      start_time: '14:00:00',
      end_time: '16:00:00',
      title: 'Approved Robotics Session',
      purpose: 'Faculty-approved robotics practical.',
      status: 'APPROVED',
    });

    const overlapRes = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        room_id: activeRoom.id,
        booking_date: futureDate,
        start_time: '15:00',
        end_time: '17:00',
        title: 'Overlapping Request',
        purpose: 'Attempting to book an already approved slot.',
      });
    assert.equal(overlapRes.status, 409);

    const adjacentRes = await request()
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        room_id: activeRoom.id,
        booking_date: futureDate,
        start_time: '16:00',
        end_time: '17:30',
        title: 'Adjacent Evening Slot',
        purpose: 'Starts right after the 14:00-16:00 approved slot ends.',
      });
    assert.equal(adjacentRes.status, 201);

    const availRes = await request()
      .get(`/api/rooms/${activeRoom.id}/availability?date=${futureDate}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(availRes.status, 200);
    assert.equal(availRes.body.data.bookedSlots.length, 1);
    assert.equal(availRes.body.data.bookedSlots[0].start_time, '14:00:00');
  });

  await t.test('5. GET /api/bookings/my-requests returns only the caller own bookings and supports status filter', async () => {
    const myResA = await request()
      .get('/api/bookings/my-requests')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(myResA.status, 200);
    assert.equal(myResA.body.data.bookings.length, 2);
    assert.ok(myResA.body.data.bookings.every((b) => b.user_id === studentA.id));

    const pendingA = await request()
      .get('/api/bookings/my-requests?status=PENDING')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(pendingA.status, 200);
    assert.equal(pendingA.body.data.bookings.length, 1);
    assert.equal(pendingA.body.data.bookings[0].id, bookingIdA);
  });

  await t.test('6. Owner can cancel own PENDING request; non-owner (403) and non-PENDING (400) are rejected', async () => {
    const otherUserRes = await request()
      .patch(`/api/bookings/${bookingIdA}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(otherUserRes.status, 403);

    const cancelOk = await request()
      .patch(`/api/bookings/${bookingIdA}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.body.data.booking.status, 'CANCELLED');

    const cancelAgain = await request()
      .patch(`/api/bookings/${bookingIdA}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(cancelAgain.status, 400);
  });
});
