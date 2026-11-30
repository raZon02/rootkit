const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatLocalTime(date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function isValidCalendarDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function addDaysToDate(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getDate ? utc.getUTCDate() : utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetweenDates(fromDateStr, toDateStr) {
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / (24 * 60 * 60 * 1000));
}

function normalizeTime(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = TIME_REGEX.exec(trimmed);
  if (!match) return null;
  const [, hh, mm, ss = '00'] = match;
  return `${hh}:${mm}:${ss}`;
}

function timeToMinutes(timeStr) {
  const norm = normalizeTime(timeStr);
  if (!norm) return 0;
  const [hh, mm] = norm.split(':').map(Number);
  return hh * 60 + mm;
}

function normalizeEquipment(input) {
  if (Array.isArray(input)) {
    return [...new Set(input.map((item) => String(item).trim()).filter(Boolean))].slice(0, 12);
  }
  if (typeof input === 'string') {
    return [
      ...new Set(
        input
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ].slice(0, 12);
  }
  return [];
}

function validateCreateBookingInput(body = {}, now = new Date()) {
  const errors = {};

  const roomId = typeof body.room_id === 'string' ? body.room_id.trim() : '';
  const bookingDate = typeof body.booking_date === 'string' ? body.booking_date.trim() : '';
  const startTime = normalizeTime(body.start_time);
  const endTime = normalizeTime(body.end_time);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
  const requestedEquipment = normalizeEquipment(body.requested_equipment);

  const rawRecurrenceType =
    typeof body.recurrence_type === 'string'
      ? body.recurrence_type.trim().toUpperCase()
      : 'NONE';
  const recurrenceType = rawRecurrenceType === 'WEEKLY' ? 'WEEKLY' : 'NONE';
  let occurrences = 1;

  if (rawRecurrenceType !== 'NONE' && rawRecurrenceType !== 'WEEKLY') {
    errors.recurrence_type = 'Recurrence type must be NONE or WEEKLY';
  }

  if (recurrenceType === 'WEEKLY') {
    const parsedOcc = Number(body.occurrences);
    if (!Number.isInteger(parsedOcc) || parsedOcc < 2 || parsedOcc > 12) {
      errors.occurrences = 'Weekly bookings require between 2 and 12 occurrences';
    } else {
      occurrences = parsedOcc;
    }
  }

  if (!UUID_REGEX.test(roomId)) {
    errors.room_id = 'A valid room ID is required';
  }

  if (!isValidCalendarDate(bookingDate)) {
    errors.booking_date = 'Booking date must be a valid YYYY-MM-DD date';
  }

  if (!startTime) {
    errors.start_time = 'Start time must be in HH:MM or HH:MM:SS format';
  }

  if (!endTime) {
    errors.end_time = 'End time must be in HH:MM or HH:MM:SS format';
  }

  if (startTime && endTime && startTime >= endTime) {
    errors.end_time = 'End time must be after start time';
  }

  if (!errors.booking_date) {
    const todayDate = formatLocalDate(now);
    if (bookingDate < todayDate) {
      errors.booking_date = 'Booking date cannot be in the past';
    } else if (bookingDate === todayDate && startTime) {
      const currentTime = formatLocalTime(now);
      if (startTime <= currentTime) {
        errors.start_time = 'Start time cannot be in the past';
      }
    }
  }

  if (title.length < 3 || title.length > 160) {
    errors.title = 'Title must be between 3 and 160 characters';
  }

  if (purpose.length < 5) {
    errors.purpose = 'Purpose must be at least 5 characters';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: {
      room_id: roomId,
      booking_date: bookingDate,
      start_time: startTime,
      end_time: endTime,
      title,
      purpose,
      requested_equipment: requestedEquipment,
      recurrence_type: recurrenceType,
      occurrences,
    },
  };
}

function validateReviewBookingInput(body = {}) {
  const errors = {};
  const rawDecision = body.status ?? body.decision ?? '';
  const status = typeof rawDecision === 'string' ? rawDecision.trim().toUpperCase() : '';
  const rejectionReason =
    typeof body.rejection_reason === 'string' ? body.rejection_reason.trim() : '';

  if (status !== 'APPROVED' && status !== 'REJECTED') {
    errors.status = 'Decision status must be APPROVED or REJECTED';
  }

  if (status === 'REJECTED' && rejectionReason.length < 3) {
    errors.rejection_reason = 'Rejection reason is required (at least 3 characters)';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: {
      status,
      rejection_reason: status === 'REJECTED' ? rejectionReason : null,
    },
  };
}

module.exports = {
  UUID_REGEX,
  formatLocalDate,
  normalizeTime,
  timeToMinutes,
  isValidCalendarDate,
  addDaysToDate,
  daysBetweenDates,
  normalizeEquipment,
  validateCreateBookingInput,
  validateReviewBookingInput,
};
