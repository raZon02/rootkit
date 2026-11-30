const crypto = require('node:crypto');
const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { Booking, BOOKING_STATUSES } = require('./booking.model');
const { Room, ROOM_TYPES } = require('../rooms/room.model');
const { User } = require('../users/user.model');
const { DEFAULT_POLICY } = require('../policies/policy.model');
const {
  UUID_REGEX,
  formatLocalDate,
  isValidCalendarDate,
  normalizeTime,
  timeToMinutes,
  addDaysToDate,
  daysBetweenDates,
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
    requested_equipment: Array.isArray(raw.requested_equipment)
      ? raw.requested_equipment
      : [],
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

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function createBookingService(
  BookingModel = Booking,
  RoomModel = Room,
  UserModel = User,
  { notificationService = null, policyService = null } = {}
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

  async function findAlternativeRooms({
    excludeRoomId = null,
    targetRoom = null,
    booking_date,
    start_time,
    end_time,
    minCapacity = 1,
  }) {
    if (!RoomModel || typeof RoomModel.findAll !== 'function') {
      return [];
    }

    const activeRooms = await RoomModel.findAll({
      where: { status: 'ACTIVE' },
    });

    const overlappingApproved = await BookingModel.findAll({
      where: {
        booking_date,
        status: 'APPROVED',
        start_time: { [Op.lt]: end_time },
        end_time: { [Op.gt]: start_time },
      },
      attributes: ['room_id'],
    });

    const busyIds = new Set(overlappingApproved.map((b) => b.room_id));
    const requiredCapacity = targetRoom ? targetRoom.capacity : Number(minCapacity) || 1;
    const preferredType = targetRoom ? targetRoom.type : null;

    const candidates = activeRooms
      .map(serializeRoomSummary)
      .filter(
        (r) =>
          r &&
          r.id !== excludeRoomId &&
          !busyIds.has(r.id) &&
          r.capacity >= requiredCapacity
      )
      .sort((a, b) => {
        const aTypeMatch = preferredType && a.type === preferredType ? 0 : 1;
        const bTypeMatch = preferredType && b.type === preferredType ? 0 : 1;
        if (aTypeMatch !== bTypeMatch) return aTypeMatch - bTypeMatch;
        return a.capacity - b.capacity;
      });

    return candidates.slice(0, 3);
  }

  async function getAlternatives(query = {}) {
    const date = typeof query.date === 'string' ? query.date.trim() : '';
    const startTime = normalizeTime(query.startTime || query.start_time);
    const endTime = normalizeTime(query.endTime || query.end_time);
    const roomId = typeof query.roomId === 'string' ? query.roomId.trim() : '';
    const minCapacity = query.minCapacity ? Number(query.minCapacity) : 1;

    if (!isValidCalendarDate(date)) {
      throw new ApiError(400, 'Valid YYYY-MM-DD date is required');
    }
    if (!startTime || !endTime || startTime >= endTime) {
      throw new ApiError(400, 'Valid startTime and endTime (startTime < endTime) are required');
    }

    let targetRoom = null;
    if (roomId) {
      if (!UUID_REGEX.test(roomId)) {
        throw new ApiError(400, 'Invalid roomId');
      }
      targetRoom = await RoomModel.findByPk(roomId);
    }

    return findAlternativeRooms({
      excludeRoomId: roomId || null,
      targetRoom,
      booking_date: date,
      start_time: startTime,
      end_time: endTime,
      minCapacity: Number.isFinite(minCapacity) && minCapacity > 0 ? minCapacity : 1,
    });
  }

  async function createBooking(userId, data, callerRole = 'STUDENT') {
    const room = await RoomModel.findByPk(data.room_id);
    if (!room) {
      throw new ApiError(404, 'Room not found');
    }

    if (room.status !== 'ACTIVE') {
      throw new ApiError(400, 'Room is currently under maintenance and cannot be booked');
    }

    const policy = policyService ? await policyService.getPolicy() : { ...DEFAULT_POLICY };
    const durationMinutes = timeToMinutes(data.end_time) - timeToMinutes(data.start_time);
    if (durationMinutes > policy.max_duration_minutes) {
      throw new ApiError(
        400,
        `Booking duration (${durationMinutes} min) exceeds maximum allowed ${policy.max_duration_minutes} minutes`
      );
    }

    const occurrences =
      data.recurrence_type === 'WEEKLY' && data.occurrences > 1 ? data.occurrences : 1;
    const dates = Array.from({ length: occurrences }, (_, idx) =>
      addDaysToDate(data.booking_date, idx * 7)
    );

    const todayStr = formatLocalDate(new Date());
    const lastDate = dates[dates.length - 1];
    if (daysBetweenDates(todayStr, lastDate) > policy.max_advance_days) {
      throw new ApiError(
        400,
        `Bookings can only be scheduled up to ${policy.max_advance_days} days in advance`
      );
    }

    if (callerRole === 'STUDENT') {
      const existingPending = await BookingModel.findAll({
        where: { user_id: userId, status: 'PENDING' },
        attributes: ['id'],
      });
      if (existingPending.length + dates.length > policy.max_pending_per_user) {
        throw new ApiError(
          400,
          `Pending request limit reached (maximum ${policy.max_pending_per_user} active pending requests)`
        );
      }
    }

    const conflictingDates = [];
    for (const dateStr of dates) {
      // Overlap condition: RequestedStart < ExistingEnd AND RequestedEnd > ExistingStart
      const overlappingApproved = await BookingModel.findOne({
        where: {
          room_id: data.room_id,
          booking_date: dateStr,
          status: 'APPROVED',
          start_time: { [Op.lt]: data.end_time },
          end_time: { [Op.gt]: data.start_time },
        },
      });
      if (overlappingApproved) {
        conflictingDates.push(dateStr);
      }
    }

    if (conflictingDates.length > 0) {
      const alternatives = await findAlternativeRooms({
        excludeRoomId: room.id,
        targetRoom: room,
        booking_date: conflictingDates[0],
        start_time: data.start_time,
        end_time: data.end_time,
      });

      const msg =
        dates.length > 1
          ? `Recurring series overlaps approved bookings on: ${conflictingDates.join(', ')}`
          : 'Selected time slot overlaps with an already approved booking';

      throw new ApiError(409, msg, null, {
        conflictingDates,
        alternatives,
      });
    }

    const recurrenceGroupId = dates.length > 1 ? crypto.randomUUID() : null;
    const createdRecords = [];

    for (let idx = 0; idx < dates.length; idx += 1) {
      const created = await BookingModel.create({
        user_id: userId,
        room_id: data.room_id,
        title: data.title,
        purpose: data.purpose,
        booking_date: dates[idx],
        start_time: data.start_time,
        end_time: data.end_time,
        requested_equipment: data.requested_equipment || [],
        recurrence_group_id: recurrenceGroupId,
        recurrence_index: dates.length > 1 ? idx + 1 : null,
        recurrence_total: dates.length > 1 ? dates.length : null,
        status: 'PENDING',
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
      });
      createdRecords.push(serializeBooking(created, { room }));
    }

    if (notificationService && typeof notificationService.notifyReviewers === 'function') {
      try {
        const seriesSuffix = dates.length > 1 ? ` (${dates.length}-week series)` : '';
        await notificationService.notifyReviewers({
          type: 'BOOKING_SUBMITTED',
          title: 'New Room Booking Request',
          message: `"${data.title}" requested ${room.room_number} on ${data.booking_date} (${data.start_time.slice(0, 5)}–${data.end_time.slice(0, 5)})${seriesSuffix}.`,
          booking_id: createdRecords[0].id,
          excludeUserId: userId,
        });
      } catch (_err) {
        // Notification failure must never break booking creation
      }
    }

    return {
      booking: createdRecords[0],
      bookings: createdRecords,
    };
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

    const serialized = await attachRelations(updated, { includeUsers: true });

    if (notificationService && typeof notificationService.createNotification === 'function') {
      try {
        const roomLabel = serialized.room ? serialized.room.room_number : 'Room';
        const isApproved = status === 'APPROVED';
        await notificationService.createNotification({
          user_id: serialized.user_id,
          type: isApproved ? 'BOOKING_APPROVED' : 'BOOKING_REJECTED',
          title: isApproved ? 'Booking Request Approved' : 'Booking Request Rejected',
          message: isApproved
            ? `Your booking "${serialized.title}" for ${roomLabel} on ${serialized.booking_date} (${String(serialized.start_time).slice(0, 5)}–${String(serialized.end_time).slice(0, 5)}) was approved.`
            : `Your booking "${serialized.title}" for ${roomLabel} on ${serialized.booking_date} was rejected: ${rejection_reason}`,
          booking_id: serialized.id,
        });
      } catch (_err) {
        // Notification failure must never fail review
      }
    }

    return serialized;
  }

  async function getAnalytics() {
    const [allBookings, allRooms] = await Promise.all([
      listAllBookings({}),
      RoomModel.findAll({}),
    ]);

    const roomsMap = new Map();
    for (const r of allRooms) {
      const summary = serializeRoomSummary(r);
      roomsMap.set(summary.id, {
        id: summary.id,
        room_number: summary.room_number,
        name: summary.name,
        type: summary.type,
        totalBookings: 0,
        approvedBookings: 0,
        approvedMinutes: 0,
      });
    }

    const typeBuckets = {
      CLASSROOM: { type: 'CLASSROOM', total: 0, approved: 0, approvedMinutes: 0 },
      LAB: { type: 'LAB', total: 0, approved: 0, approvedMinutes: 0 },
      SEMINAR_ROOM: { type: 'SEMINAR_ROOM', total: 0, approved: 0, approvedMinutes: 0 },
    };

    const hourBuckets = new Map();
    for (let h = 8; h <= 20; h += 1) {
      const label = `${String(h).padStart(2, '0')}:00`;
      hourBuckets.set(h, { hour: label, totalBookings: 0, approvedBookings: 0 });
    }

    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    let cancelledCount = 0;
    let totalApprovedMinutes = 0;

    for (const b of allBookings) {
      if (b.status === 'PENDING') pendingCount += 1;
      else if (b.status === 'APPROVED') approvedCount += 1;
      else if (b.status === 'REJECTED') rejectedCount += 1;
      else if (b.status === 'CANCELLED') cancelledCount += 1;

      const mins = Math.max(0, timeToMinutes(b.end_time) - timeToMinutes(b.start_time));
      if (b.status === 'APPROVED') {
        totalApprovedMinutes += mins;
      }

      if (b.room && typeBuckets[b.room.type]) {
        typeBuckets[b.room.type].total += 1;
        if (b.status === 'APPROVED') {
          typeBuckets[b.room.type].approved += 1;
          typeBuckets[b.room.type].approvedMinutes += mins;
        }
      }

      if (b.room && roomsMap.has(b.room.id)) {
        const entry = roomsMap.get(b.room.id);
        entry.totalBookings += 1;
        if (b.status === 'APPROVED') {
          entry.approvedBookings += 1;
          entry.approvedMinutes += mins;
        }
      }

      const startHour = Math.floor(timeToMinutes(b.start_time) / 60);
      if (hourBuckets.has(startHour)) {
        const bucket = hourBuckets.get(startHour);
        bucket.totalBookings += 1;
        if (b.status === 'APPROVED') {
          bucket.approvedBookings += 1;
        }
      }
    }

    const totalBookings = allBookings.length;
    const reviewedCount = approvedCount + rejectedCount;

    const topRooms = [...roomsMap.values()]
      .sort((a, b) => b.approvedBookings - a.approvedBookings || b.totalBookings - a.totalBookings)
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        room_number: item.room_number,
        name: item.name,
        type: item.type,
        totalBookings: item.totalBookings,
        approvedBookings: item.approvedBookings,
        approvedHours: Number((item.approvedMinutes / 60).toFixed(1)),
      }));

    const byRoomType = Object.values(typeBuckets).map((bucket) => ({
      type: bucket.type,
      total: bucket.total,
      approved: bucket.approved,
      approvedHours: Number((bucket.approvedMinutes / 60).toFixed(1)),
    }));

    return {
      summary: {
        totalBookings,
        pendingCount,
        approvedCount,
        rejectedCount,
        cancelledCount,
        approvalRate: reviewedCount > 0 ? Math.round((approvedCount / reviewedCount) * 100) : 0,
        rejectionRate: reviewedCount > 0 ? Math.round((rejectedCount / reviewedCount) * 100) : 0,
        totalApprovedHours: Number((totalApprovedMinutes / 60).toFixed(1)),
      },
      byRoomType,
      topRooms,
      peakHours: [...hourBuckets.values()],
    };
  }

  async function exportBookingsCsv(filters = {}) {
    const bookings = await listAllBookings(filters);
    const headers = [
      'Booking ID',
      'Status',
      'Date',
      'Start Time',
      'End Time',
      'Room Code',
      'Room Name',
      'Room Type',
      'Title',
      'Purpose',
      'Requested Equipment',
      'Requester Name',
      'Requester ID',
      'Requester Email',
      'Reviewer Name',
      'Rejection Reason',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const b of bookings) {
      const row = [
        b.id,
        b.status,
        b.booking_date,
        String(b.start_time).slice(0, 5),
        String(b.end_time).slice(0, 5),
        b.room?.room_number || '',
        b.room?.name || '',
        b.room?.type || '',
        b.title,
        b.purpose,
        Array.isArray(b.requested_equipment) ? b.requested_equipment.join('; ') : '',
        b.requester?.name || '',
        b.requester?.student_or_staff_id || '',
        b.requester?.email || '',
        b.reviewer?.name || '',
        b.rejection_reason || '',
      ];
      lines.push(row.map(escapeCsvCell).join(','));
    }

    return lines.join('\r\n');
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
    getAlternatives,
    getAnalytics,
    exportBookingsCsv,
  };
}

module.exports = {
  createBookingService,
  bookingService: createBookingService(Booking, Room, User),
};
