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

function normalizeTime(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = TIME_REGEX.exec(trimmed);
  if (!match) return null;
  const [, hh, mm, ss = '00'] = match;
  return `${hh}:${mm}:${ss}`;
}

function validateCreateBookingInput(body = {}, now = new Date()) {
  const errors = {};

  const roomId = typeof body.room_id === 'string' ? body.room_id.trim() : '';
  const bookingDate = typeof body.booking_date === 'string' ? body.booking_date.trim() : '';
  const startTime = normalizeTime(body.start_time);
  const endTime = normalizeTime(body.end_time);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';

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
  isValidCalendarDate,
  validateCreateBookingInput,
  validateReviewBookingInput,
};
