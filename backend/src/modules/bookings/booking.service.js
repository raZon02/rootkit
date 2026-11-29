const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { Booking, BOOKING_STATUSES } = require('./booking.model');
const { Room } = require('../rooms/room.model');
const { UUID_REGEX } = require('./booking.validation');

const ROOM_SUMMARY_ATTRIBUTES = [
  'id',
  'name',
  'room_number',
  'type',
  'capacity',
  'building',
  'floor',
  'status',
];

function serializeRoomSummary(room) {
  if (!room) return null;
  const raw = typeof room.toJSON === 'function' ? room.toJSON() : room;
  return {
    id: raw.id,
    name: raw.name,
    room_number: raw.room_number,
    type: raw.type,
    capacity: raw.capacity,
    building: raw.building,
    floor: raw.floor,
    status: raw.status,
  };
}

function serializeBooking(booking, fallbackRoom = null) {
  const raw = typeof booking.toJSON === 'function' ? booking.toJSON() : booking;
  const room = raw.room || fallbackRoom || null;
  return {
    ...raw,
    room: serializeRoomSummary(room),
  };
}

function createBookingService(BookingModel = Booking, RoomModel = Room) {
  async function attachRoomIfMissing(booking) {
    const raw = typeof booking.toJSON === 'function' ? booking.toJSON() : booking;
    if (raw.room) {
      return serializeBooking(raw);
    }
    const room = await RoomModel.findByPk(raw.room_id, {
      attributes: ROOM_SUMMARY_ATTRIBUTES,
    });
    return serializeBooking(raw, room);
  }

  async function createBooking(userId, data) {
    const room = await RoomModel.findByPk(data.room_id);
    if (!room) {
      throw new ApiError(404, 'Room not found');
    }

    if (room.status !== 'ACTIVE') {
      throw new ApiError(400, 'Room is currently under maintenance and cannot be booked');
    }

    // Overlap condition: RequestedStart < ExistingEnd AND RequestedEnd > ExistingStart
    const overlappingApproved = await BookingModel.findOne({
      where: {
        room_id: data.room_id,
        booking_date: data.booking_date,
        status: 'APPROVED',
        start_time: { [Op.lt]: data.end_time },
        end_time: { [Op.gt]: data.start_time },
      },
    });

    if (overlappingApproved) {
      throw new ApiError(
        409,
        'Selected time slot overlaps with an already approved booking'
      );
    }

    const created = await BookingModel.create({
      user_id: userId,
      room_id: data.room_id,
      title: data.title,
      purpose: data.purpose,
      booking_date: data.booking_date,
      start_time: data.start_time,
      end_time: data.end_time,
      status: 'PENDING',
      rejection_reason: null,
      reviewed_by: null,
      reviewed_at: null,
    });

    return serializeBooking(created, room);
  }

  async function listMyBookings(userId, filters = {}) {
    const where = { user_id: userId };

    if (filters.status && BOOKING_STATUSES.includes(filters.status)) {
      where.status = filters.status;
    }

    const findOptions = {
      where,
      order: [
        ['booking_date', 'DESC'],
        ['start_time', 'ASC'],
        ['created_at', 'DESC'],
      ],
    };

    if (RoomModel && typeof RoomModel.getAttributes === 'function') {
      findOptions.include = [
        {
          model: RoomModel,
          as: 'room',
          attributes: ROOM_SUMMARY_ATTRIBUTES,
        },
      ];
    }

    const bookings = await BookingModel.findAll(findOptions);
    return Promise.all(bookings.map(attachRoomIfMissing));
  }

  async function cancelBooking(bookingId, userId) {
    if (!UUID_REGEX.test(String(bookingId || ''))) {
      throw new ApiError(404, 'Booking request not found');
    }

    const booking = await BookingModel.findByPk(bookingId);
    if (!booking) {
      throw new ApiError(404, 'Booking request not found');
    }

    if (booking.user_id !== userId) {
      throw new ApiError(403, 'Forbidden: you can only cancel your own booking requests');
    }

    if (booking.status !== 'PENDING') {
      throw new ApiError(400, 'Only pending booking requests can be cancelled');
    }

    const updated =
      typeof booking.update === 'function'
        ? await booking.update({ status: 'CANCELLED' })
        : await BookingModel.updateById(bookingId, { status: 'CANCELLED' });

    return attachRoomIfMissing(updated);
  }

  return {
    createBooking,
    listMyBookings,
    cancelBooking,
  };
}

module.exports = {
  createBookingService,
  bookingService: createBookingService(Booking, Room),
};
