function pad(n) {
  return String(n).padStart(2, '0');
}

function toIcsTimestamp(dateStr, timeStr) {
  const cleanDate = String(dateStr || '').replace(/-/g, '');
  const parts = String(timeStr || '00:00:00').split(':');
  const hh = pad(Number(parts[0] || 0));
  const mm = pad(Number(parts[1] || 0));
  const ss = pad(Number(parts[2] || 0));
  return `${cleanDate}T${hh}${mm}${ss}`;
}

function toUtcStamp(date = new Date()) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildBookingIcsContent(booking) {
  const room = booking.room;
  const location = room
    ? `${room.room_number} - ${room.name}, ${room.building} (${room.floor})`
    : 'Campus Room';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CampusSpace//Academic Room Booking//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@campusspace.local`,
    `DTSTAMP:${toUtcStamp()}`,
    `DTSTART:${toIcsTimestamp(booking.booking_date, booking.start_time)}`,
    `DTEND:${toIcsTimestamp(booking.booking_date, booking.end_time)}`,
    `SUMMARY:${escapeIcsText(booking.title)}`,
    `DESCRIPTION:${escapeIcsText(booking.purpose)}`,
    `LOCATION:${escapeIcsText(location)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadBookingIcs(booking) {
  const content = buildBookingIcsContent(booking);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = String(booking.room?.room_number || 'booking').replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.download = `campusspace-${slug}-${booking.booking_date}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
