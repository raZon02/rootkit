const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { Booking, BOOKING_STATUSES } = require('./booking.model');
const { Room, ROOM_TYPES } = require('../rooms/room.model');
const { User } = require('../users/user.model');
const {
  UUID_REGEX,
  formatLocalDate,
  isValidCalendarDate,
} = require('./booking.validation');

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

const USER_SUMMARY_ATTRIBUTES = [
  'id',
  'name',
  'email',
  'role',
  'student_or_staff_id',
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

function serializeUserSummary(user) {
  if (!user) return null;
  const raw = typeof user.toJSON === 'function' ? user.toJSON() : user;
  return {
    id: raw.id,
    name: raw.name,
    email: raw.email,
    role: raw.role,
    student_or_staff_id: raw.student_or_staff_id,
  };
}

function serializeBooking(
  booking,
  { room = null, requester = null, reviewer = null } = {}
) {
  const raw = typeof booking.toJSON === 'function' ? booking.toJSON() : booking;
  return {
    ...raw,
    room: serializeRoomSummary(raw.room || room),
    requester: serializeUserSummary(raw.requester || requester),
    reviewer: serializeUserSummary(raw.reviewer || reviewer),
  };
}

async function runInTransaction(BookingModel, work) {
  if (typeof BookingModel.transaction === 'function') {
    return BookingModel.transaction(work);
  }
  if (
    BookingModel.sequelize &&
    typeof BookingModel.sequelize.transaction === 'function'
  ) {
    return BookingModel.sequelize.transaction(work);
  }
  return work(null);
}

function createBookingService(
  BookingModel = Booking,
  RoomModel = Room,
  UserModel = User
) {
  async function attachRelations(booking, options = {}) {
    const raw = typeof booking.toJSON === 'function' ? booking.toJSON() : booking;
    const room =
      raw.room ||
      (await RoomModel.findByPk(raw.room_id, {
        attributes: ROOM_SUMMARY_ATTRIBUTES,
      }));

    let requester = raw.requester || null;
    if (options.includeUsers && !requester && UserModel && raw.user_id) {
      requester = await UserModel.findByPk(raw.user_id, {
        attributes: USER_SUMMARY_ATTRIBUTES,
      });
    }

    let reviewer = raw.reviewer || null;
    if (options.includeUsers && !reviewer && UserModel && raw.reviewed_by) {
      reviewer = await UserModel.findByPk(raw.reviewed_by, {
        attributes: USER_SUMMARY_ATTRIBUTES,
      });
    }

    return serializeBooking(raw, { room, requester, reviewer });
  }

  function buildSequelizeIncludes({ includeUsers = false, roomType = null } = {}) {
    if (!RoomModel || typeof RoomModel.getAttributes !== 'function') {
      return undefined;
    }

    const roomInclude = {
      model: RoomModel,
      as: 'room',
      attributes: ROOM_SUMMARY_ATTRIBUTES,
    };

    if (roomType) {
      roomInclude.where = { type: roomType };
      roomInclude.required = true;
    }

    const includes = [roomInclude];

    if (includeUsers && UserModel && typeof UserModel.getAttributes === 'function') {
      includes.push(
        {
          model: UserModel,
          as: 'requester',
          attributes: USER_SUMMARY_ATTRIBUTES,
        },
        {
          model: UserModel,
          as: 'reviewer',
          attributes: USER_SUMMARY_ATTRIBUTES,
        }
      );
    }

    return includes;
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

    return serializeBooking(created, { room });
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

    const include = buildSequelizeIncludes({ includeUsers: false });
    if (include) {
      findOptions.include = include;
    }

    const bookings = await BookingModel.findAll(findOptions);
    return Promise.all(bookings.map((item) => attachRelations(item)));
  }

  async function listAllBookings(filters = {}) {
    const where = {};

    if (filters.status && BOOKING_STATUSES.includes(filters.status)) {
      where.status = filters.status;
    }

    const dateFilter = filters.date || filters.booking_date;
    if (dateFilter) {
      if (!isValidCalendarDate(String(dateFilter).trim())) {
        throw new ApiError(400, 'Date filter must be a valid YYYY-MM-DD date');
      }
      where.booking_date = String(dateFilter).trim();
    }

    const roomIdFilter = filters.roomId || filters.room_id;
    if (roomIdFilter) {
      if (!UUID_REGEX.test(String(roomIdFilter).trim())) {
        throw new ApiError(400, 'Invalid room ID filter');
      }
      where.room_id = String(roomIdFilter).trim();
    }

    const roomTypeFilter = filters.roomType || filters.type;
    const validRoomType =
      roomTypeFilter && ROOM_TYPES.includes(roomTypeFilter) ? roomTypeFilter : null;

    const findOptions = {
      where,
      order: [
        ['booking_date', 'ASC'],
        ['start_time', 'ASC'],
        ['created_at', 'DESC'],
      ],
    };

    const include = buildSequelizeIncludes({
      includeUsers: true,
      roomType: validRoomType,
    });
    if (include) {
      findOptions.include = include;
    }

    const bookings = await BookingModel.findAll(findOptions);
    let hydrated = await Promise.all(
      bookings.map((item) => attachRelations(item, { includeUsers: true }))
    );

    if (validRoomType) {
      hydrated = hydrated.filter((b) => b.room && b.room.type === validRoomType);
    }

    if (filters.search && String(filters.search).trim()) {
      const needle = String(filters.search).trim().toLowerCase();
      hydrated = hydrated.filter((b) => {
        const haystacks = [
          b.title,
          b.purpose,
          b.room?.name,
          b.room?.room_number,
          b.requester?.name,
          b.requester?.email,
          b.requester?.student_or_staff_id,
        ];
        return haystacks.some((val) =>
          String(val || '').toLowerCase().includes(needle)
        );
      });
    }

    return hydrated;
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

    return attachRelations(updated);
  }

  async function reviewBooking(bookingId, reviewerId, { status, rejection_reason }) {
    if (!UUID_REGEX.test(String(bookingId || ''))) {
      throw new ApiError(404, 'Booking request not found');
    }

    const updated = await runInTransaction(BookingModel, async (transaction) => {
      const txOptions = transaction ? { transaction } : {};
      const lockOptions =
        transaction && transaction.LOCK
          ? { transaction, lock: transaction.LOCK.UPDATE }
          : txOptions;

      const booking = await BookingModel.findByPk(bookingId, lockOptions);
      if (!booking) {
        throw new ApiError(404, 'Booking request not found');
      }

      if (booking.status !== 'PENDING') {
        throw new ApiError(400, 'Only pending booking requests can be reviewed');
      }

      if (status === 'APPROVED') {
        const room = await RoomModel.findByPk(booking.room_id, txOptions);
        if (!room) {
          throw new ApiError(404, 'Room not found');
        }
        if (room.status !== 'ACTIVE') {
          throw new ApiError(
            400,
            'Cannot approve booking while room is under maintenance'
          );
        }

        // Re-check overlapping approved bookings inside the transaction
        const conflictingApproved = await BookingModel.findOne({
          where: {
            id: { [Op.ne]: booking.id },
            room_id: booking.room_id,
            booking_date: booking.booking_date,
            status: 'APPROVED',
            start_time: { [Op.lt]: booking.end_time },
            end_time: { [Op.gt]: booking.start_time },
          },
          ...lockOptions,
        });

        if (conflictingApproved) {
          throw new ApiError(
            409,
            'Cannot approve: time slot overlaps with an already approved booking'
          );
        }
      }

      const updates = {
        status,
        rejection_reason: status === 'REJECTED' ? rejection_reason : null,
        reviewed_by: reviewerId,
        reviewed_at: new Date(),
      };

      if (typeof booking.update === 'function') {
        return booking.update(updates, txOptions);
      }
      return BookingModel.updateById(bookingId, updates, txOptions);
    });

    return attachRelations(updated, { includeUsers: true });
  }

  async function listSchedule(filters = {}) {
    const today = formatLocalDate(new Date());
    const startDate = String(filters.startDate || filters.date || today).trim();
    const endDate = String(filters.endDate || startDate).trim();

    if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
      throw new ApiError(400, 'startDate and endDate must be valid YYYY-MM-DD dates');
    }

    if (startDate > endDate) {
      throw new ApiError(400, 'endDate must be on or after startDate');
    }

    const startUtc = Date.parse(`${startDate}T00:00:00Z`);
    const endUtc = Date.parse(`${endDate}T00:00:00Z`);
    const daySpan = Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000)) + 1;
    if (daySpan > 31) {
      throw new ApiError(400, 'Schedule range cannot exceed 31 days');
    }

    const where = { status: 'APPROVED' };

    const roomIdFilter = filters.roomId || filters.room_id;
    if (roomIdFilter) {
      if (!UUID_REGEX.test(String(roomIdFilter).trim())) {
        throw new ApiError(400, 'Invalid room ID filter');
      }
      where.room_id = String(roomIdFilter).trim();
    }

    const roomTypeFilter = filters.roomType || filters.type;
    const validRoomType =
      roomTypeFilter && ROOM_TYPES.includes(roomTypeFilter) ? roomTypeFilter : null;

    if (typeof BookingModel.getAttributes === 'function') {
      where.booking_date = { [Op.gte]: startDate, [Op.lte]: endDate };
    }

    const findOptions = {
      where,
      order: [
        ['booking_date', 'ASC'],
        ['start_time', 'ASC'],
      ],
    };

    const include = buildSequelizeIncludes({
      includeUsers: false,
      roomType: validRoomType,
    });
    if (include) {
      findOptions.include = include;
    }

    const bookings = await BookingModel.findAll(findOptions);
    const hydrated = await Promise.all(
      bookings.map((item) => attachRelations(item, { includeUsers: false }))
    );

    const filtered = hydrated
      .filter((b) => {
        if (b.status !== 'APPROVED') return false;
        if (b.booking_date < startDate || b.booking_date > endDate) return false;
        if (validRoomType && (!b.room || b.room.type !== validRoomType)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.booking_date !== b.booking_date) {
          return a.booking_date.localeCompare(b.booking_date);
        }
        if (a.start_time !== b.start_time) {
          return a.start_time.localeCompare(b.start_time);
        }
        return String(a.room?.room_number || '').localeCompare(
          String(b.room?.room_number || '')
        );
      })
      .map((b) => ({
        id: b.id,
        room_id: b.room_id,
        title: b.title,
        booking_date: b.booking_date,
        start_time: b.start_time,
        end_time: b.end_time,
        status: b.status,
        room: b.room,
      }));

    return {
      startDate,
      endDate,
      bookings: filtered,
    };
  }

  return {
    createBooking,
    listMyBookings,
    listAllBookings,
    listSchedule,
    cancelBooking,
    reviewBooking,
  };
}

module.exports = {
  createBookingService,
  bookingService: createBookingService(Booking, Room, User),
};
