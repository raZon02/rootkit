const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { Room, ROOM_TYPES, ROOM_STATUSES } = require('./room.model');
const { isValidCalendarDate, normalizeTime } = require('../bookings/booking.validation');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createRoomService(RoomModel = Room, BookingModel = null) {
  async function listRooms(filters = {}) {
    const where = {};

    if (filters.type && ROOM_TYPES.includes(filters.type)) {
      where.type = filters.type;
    }

    if (filters.status && ROOM_STATUSES.includes(filters.status)) {
      where.status = filters.status;
    }

    if (filters.minCapacity !== undefined && filters.minCapacity !== '') {
      const minCap = Number(filters.minCapacity);
      if (!Number.isNaN(minCap) && minCap > 0) {
        where.capacity = { [Op.gte]: Math.floor(minCap) };
      }
    }

    if (filters.search && String(filters.search).trim()) {
      const pattern = `%${String(filters.search).trim()}%`;
      where[Op.or] = [
        { name: { [Op.iLike]: pattern } },
        { room_number: { [Op.iLike]: pattern } },
        { building: { [Op.iLike]: pattern } },
      ];
    }

    const hasTimeWindow = Boolean(filters.startTime || filters.endTime);
    let busyRoomIds = null;

    if (hasTimeWindow) {
      const targetDate = filters.date ? String(filters.date).trim() : '';
      const normStart = normalizeTime(filters.startTime);
      const normEnd = normalizeTime(filters.endTime);

      if (!isValidCalendarDate(targetDate)) {
        throw new ApiError(400, 'A valid YYYY-MM-DD date is required when filtering by time slot');
      }
      if (!normStart || !normEnd) {
        throw new ApiError(400, 'Valid startTime and endTime (HH:MM) are required');
      }
      if (normStart >= normEnd) {
        throw new ApiError(400, 'endTime must be after startTime');
      }

      // Only ACTIVE rooms are available to book in a time slot
      where.status = 'ACTIVE';

      if (BookingModel) {
        const overlapping = await BookingModel.findAll({
          where: {
            booking_date: targetDate,
            status: 'APPROVED',
            start_time: { [Op.lt]: normEnd },
            end_time: { [Op.gt]: normStart },
          },
          attributes: ['room_id'],
        });
        busyRoomIds = new Set(overlapping.map((b) => b.room_id));
      }
    }

    const rooms = await RoomModel.findAll({
      where,
      order: [
        ['building', 'ASC'],
        ['room_number', 'ASC'],
      ],
    });

    if (!busyRoomIds) {
      return rooms;
    }

    return rooms.filter((room) => !busyRoomIds.has(room.id));
  }

  async function getRoomById(id) {
    if (!UUID_REGEX.test(String(id || ''))) {
      throw new ApiError(404, 'Room not found');
    }
    const room = await RoomModel.findByPk(id);
    if (!room) {
      throw new ApiError(404, 'Room not found');
    }
    return room;
  }

  async function getRoomAvailability(id, date) {
    const room = await getRoomById(id);

    if (date && !DATE_REGEX.test(date)) {
      throw new ApiError(400, 'Date must be in YYYY-MM-DD format');
    }

    const targetDate = date || new Date().toISOString().slice(0, 10);
    let bookedSlots = [];

    if (BookingModel) {
      bookedSlots = await BookingModel.findAll({
        where: {
          room_id: room.id,
          booking_date: targetDate,
          status: 'APPROVED',
        },
        attributes: ['id', 'title', 'booking_date', 'start_time', 'end_time', 'status'],
        order: [['start_time', 'ASC']],
      });
    }

    return {
      room,
      date: targetDate,
      bookedSlots,
    };
  }

  async function createRoom(data) {
    const existing = await RoomModel.findOne({
      where: { room_number: data.room_number },
    });
    if (existing) {
      throw new ApiError(409, `Room number "${data.room_number}" already exists`);
    }

    return RoomModel.create(data);
  }

  async function updateRoom(id, data) {
    const room = await getRoomById(id);

    if (data.room_number && data.room_number !== room.room_number) {
      const duplicate = await RoomModel.findOne({
        where: { room_number: data.room_number },
      });
      if (duplicate) {
        throw new ApiError(409, `Room number "${data.room_number}" already exists`);
      }
    }

    if (typeof room.update === 'function') {
      return room.update(data);
    }

    return RoomModel.updateById(id, data);
  }

  async function toggleRoomStatus(id) {
    const room = await getRoomById(id);
    const nextStatus = room.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE';

    if (typeof room.update === 'function') {
      return room.update({ status: nextStatus });
    }

    return RoomModel.updateById(id, { status: nextStatus });
  }

  async function deleteRoom(id) {
    const room = await getRoomById(id);
    if (typeof room.destroy === 'function') {
      await room.destroy();
      return;
    }
    await RoomModel.deleteById(id);
  }

  return {
    listRooms,
    getRoomById,
    getRoomAvailability,
    createRoom,
    updateRoom,
    toggleRoomStatus,
    deleteRoom,
  };
}

module.exports = {
  createRoomService,
  roomService: createRoomService(Room),
};
