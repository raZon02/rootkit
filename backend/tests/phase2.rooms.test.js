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
    async findAll() {
      return store.map((u) => ({ ...u }));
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
      async destroy() {
        const idx = store.findIndex((r) => r.id === record.id);
        if (idx !== -1) store.splice(idx, 1);
      },
    };
  }

  return {
    _store: store,
    async findOne({ where }) {
      const found = store.find((r) =>
        Object.entries(where).every(([k, v]) => r[k] === v)
      );
      return found ? wrap(found) : null;
    },
    async findByPk(id) {
      const found = store.find((r) => r.id === id);
      return found ? wrap(found) : null;
    },
    async findAll({ where = {} } = {}) {
      let rows = store.filter((r) => {
        if (where.type && r.type !== where.type) return false;
        if (where.status && r.status !== where.status) return false;
        if (where.capacity && where.capacity[Op.gte] !== undefined) {
          if (r.capacity < where.capacity[Op.gte]) return false;
        }
        if (where[Op.or]) {
          const matched = where[Op.or].some((cond) => {
            const [[field, matcher]] = Object.entries(cond);
            const rawPattern = matcher[Op.iLike] || '';
            const needle = rawPattern.replace(/%/g, '').toLowerCase();
            return String(r[field] || '').toLowerCase().includes(needle);
          });
          if (!matched) return false;
        }
        return true;
      });
      rows = rows.sort((a, b) =>
        `${a.building}:${a.room_number}`.localeCompare(`${b.building}:${b.room_number}`)
      );
      return rows.map(wrap);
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

test('Phase 2 Rooms CRUD, Filters & RBAC Suite', async (t) => {
  const userModel = createInMemoryUserModel();
  const roomModel = createInMemoryRoomModel();
  const app = createApp({ userModel, roomModel, bookingModel: null });
  const request = (_app) => createTestClient(app);

  const studentPass = await bcrypt.hash('Student123!', 10);
  const staffPass = await bcrypt.hash('Staff123!', 10);
  const adminPass = await bcrypt.hash('Admin123!', 10);

  await userModel.create({
    name: 'Student One',
    email: 'student@uni.edu',
    password_hash: studentPass,
    role: 'STUDENT',
    student_or_staff_id: 'STU-101',
    is_active: true,
  });
  await userModel.create({
    name: 'Staff One',
    email: 'staff@uni.edu',
    password_hash: staffPass,
    role: 'STAFF',
    student_or_staff_id: 'STF-101',
    is_active: true,
  });
  await userModel.create({
    name: 'Admin One',
    email: 'admin@uni.edu',
    password_hash: adminPass,
    role: 'ADMIN',
    student_or_staff_id: 'ADM-101',
    is_active: true,
  });

  const studentLogin = await request(app).post('/api/auth/login').send({
    email: 'student@uni.edu',
    password: 'Student123!',
  });
  const staffLogin = await request(app).post('/api/auth/login').send({
    email: 'staff@uni.edu',
    password: 'Staff123!',
  });
  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'admin@uni.edu',
    password: 'Admin123!',
  });

  const studentToken = studentLogin.body.data.accessToken;
  const staffToken = staffLogin.body.data.accessToken;
  const adminToken = adminLogin.body.data.accessToken;

  let labRoomId = '';

  await t.test('1. Unauthenticated access to GET /api/rooms is rejected with 401', async () => {
    const res = await request(app).get('/api/rooms');
    assert.equal(res.status, 401);
  });

  await t.test('2. STAFF and ADMIN can create CLASSROOM, LAB, and SEMINAR_ROOM rooms', async () => {
    const r1 = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Algorithms Lecture Hall',
        room_number: 'AB-101',
        type: 'CLASSROOM',
        capacity: 80,
        building: 'Academic Block A',
        floor: '1st Floor',
        amenities: ['Projector', 'Audio System', 'Whiteboard'],
      });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.data.room.type, 'CLASSROOM');

    const r2 = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'AI & Robotics Lab',
        room_number: 'CS-302',
        type: 'LAB',
        capacity: 32,
        building: 'Science Wing',
        floor: '3rd Floor',
        amenities: 'GPU Workstations, Smart Board, GPU Workstations',
      });
    assert.equal(r2.status, 201);
    assert.deepEqual(r2.body.data.room.amenities, ['GPU Workstations', 'Smart Board']);
    labRoomId = r2.body.data.room.id;

    const r3 = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Executive Seminar Room',
        room_number: 'SEM-204',
        type: 'SEMINAR_ROOM',
        capacity: 20,
        building: 'Library Annex',
        floor: '2nd Floor',
        amenities: ['Video Conferencing', 'Whiteboard'],
      });
    assert.equal(r3.status, 201);
  });

  await t.test('3. Validation and duplicate room_number checks return 400 and 409', async () => {
    const badRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'X',
        room_number: '',
        type: 'AUDITORIUM',
        capacity: -5,
        building: '',
        floor: '',
      });
    assert.equal(badRes.status, 400);
    assert.ok(badRes.body.errors.type);
    assert.ok(badRes.body.errors.capacity);

    const dupRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Duplicate Room',
        room_number: 'CS-302',
        type: 'LAB',
        capacity: 25,
        building: 'Science Wing',
        floor: '3rd Floor',
      });
    assert.equal(dupRes.status, 409);
  });

  await t.test('4. STUDENT write attempts (POST, PATCH, toggle-status, DELETE) return 403', async () => {
    const postRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Unauthorized Room',
        room_number: 'HACK-1',
        type: 'CLASSROOM',
        capacity: 10,
        building: 'B1',
        floor: '1',
      });
    assert.equal(postRes.status, 403);
    assert.equal(postRes.body.message, 'Forbidden: insufficient permissions');

    const patchRes = await request(app)
      .patch(`/api/rooms/${labRoomId}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ capacity: 99 });
    assert.equal(patchRes.status, 403);

    const toggleRes = await request(app)
      .patch(`/api/rooms/${labRoomId}/toggle-status`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(toggleRes.status, 403);

    const delRes = await request(app)
      .delete(`/api/rooms/${labRoomId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(delRes.status, 403);
  });

  await t.test('5. STUDENT and STAFF can browse rooms with type, search, minCapacity, and status filters', async () => {
    const allRes = await request(app)
      .get('/api/rooms')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.data.rooms.length, 3);

    const labRes = await request(app)
      .get('/api/rooms?type=LAB')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(labRes.status, 200);
    assert.equal(labRes.body.data.rooms.length, 1);
    assert.equal(labRes.body.data.rooms[0].room_number, 'CS-302');

    const capRes = await request(app)
      .get('/api/rooms?minCapacity=30')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(capRes.status, 200);
    assert.equal(capRes.body.data.rooms.length, 2);

    const searchRes = await request(app)
      .get('/api/rooms?search=library')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.rooms.length, 1);
    assert.equal(searchRes.body.data.rooms[0].type, 'SEMINAR_ROOM');
  });

  await t.test('6. Room availability endpoint validates date and returns room + bookedSlots', async () => {
    const badDate = await request(app)
      .get(`/api/rooms/${labRoomId}/availability?date=30-11-2026`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(badDate.status, 400);

    const okAvail = await request(app)
      .get(`/api/rooms/${labRoomId}/availability?date=2026-12-05`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(okAvail.status, 200);
    assert.equal(okAvail.body.data.room.id, labRoomId);
    assert.equal(okAvail.body.data.date, '2026-12-05');
    assert.deepEqual(okAvail.body.data.bookedSlots, []);
  });

  await t.test('7. STAFF/ADMIN can update room, toggle ACTIVE/MAINTENANCE, and delete room', async () => {
    const updateRes = await request(app)
      .patch(`/api/rooms/${labRoomId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ capacity: 40 });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.room.capacity, 40);

    const toggleOff = await request(app)
      .patch(`/api/rooms/${labRoomId}/toggle-status`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(toggleOff.status, 200);
    assert.equal(toggleOff.body.data.room.status, 'MAINTENANCE');

    const maintFilter = await request(app)
      .get('/api/rooms?status=MAINTENANCE')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(maintFilter.status, 200);
    assert.equal(maintFilter.body.data.rooms.length, 1);

    const toggleOn = await request(app)
      .patch(`/api/rooms/${labRoomId}/toggle-status`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(toggleOn.status, 200);
    assert.equal(toggleOn.body.data.room.status, 'ACTIVE');

    const delRes = await request(app)
      .delete(`/api/rooms/${labRoomId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);

    const notFoundRes = await request(app)
      .get(`/api/rooms/${labRoomId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(notFoundRes.status, 404);
  });
});
