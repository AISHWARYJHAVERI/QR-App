// Single source of truth for the date/time embedded in every QR code.
// Day numbers and time ranges come from the Event Dates dialog; month/year come from the live clock.
const TIMEZONE = 'Asia/Kolkata';
const TIMES_KEY = 'qr_event_times_v2';
// Permanent event time slots (IST). Internal format is 24h HH:mm-HH:mm for QR/scanner compatibility.
export const DEFAULT_QR_TIMES = ['07:30-10:00', '12:00-15:00', '17:00-18:00', '19:00-22:00'];
export const QR_TIME_SLOT_LABELS = [
  { key: 'breakfast', label: 'Breakfast / Morning', display: '7:30 AM - 10:00 AM' },
  { key: 'lunch', label: 'Lunch / Afternoon', display: '12:00 PM - 3:00 PM' },
  { key: 'snacks', label: 'Light Evening Snacks', display: '5:00 PM - 6:00 PM' },
  { key: 'dinner', label: 'Dinner / Night', display: '7:00 PM - 10:00 PM' },
];
const LEGACY_QR_TIMES = ['09:00-12:00', '13:00-16:00', '17:00-20:00', '21:00-23:00'];

const pad = (n) => String(n).padStart(2, '0');

export const normalizeQRTimes = (times) => {
  if (!Array.isArray(times)) return [];
  const result = [];
  for (const raw of times) {
    const value = String(raw || '').replace(/\s+/g, '');
    if (/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/.test(value) && !result.includes(value)) result.push(value);
  }
  return result;
};

const sameTimes = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
export const isLegacyQRTimes = (times) => sameTimes(normalizeQRTimes(times), LEGACY_QR_TIMES);

export const loadQRTimes = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      // Remove old default slots so they never come back.
      localStorage.removeItem('qr_event_times');
      const saved = normalizeQRTimes(JSON.parse(localStorage.getItem(TIMES_KEY)));
      if (saved.length === 4 && !isLegacyQRTimes(saved)) return saved;
    }
  } catch { /* bad saved value - use defaults */ }
  return [...DEFAULT_QR_TIMES];
};

export const parseTimeRange = (range) => {
  const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(String(range || '').replace(/\s+/g, ''));
  if (!m) return null;
  return { start: m[1], end: m[2] };
};

export const formatTimeAmPm = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return String(hhmm || '');
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${min} ${ampm}`;
};

export const formatTimeRangeAmPm = (range) => {
  const p = parseTimeRange(range);
  if (!p) return String(range || '');
  return `${formatTimeAmPm(p.start)} - ${formatTimeAmPm(p.end)}`;
};

export const saveQRTimes = (times) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(TIMES_KEY, JSON.stringify(times));
};

const todayParts = () => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = {};
  for (const part of formatter.formatToParts(new Date())) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return parts;
};

// "dd mm yyyy" for a chosen day-of-month, using the real current month/year.
export const dateForDay = (day) => {
  const n = Number(day);
  if (Number.isNaN(n)) return '';
  const { month, year } = todayParts();
  return `${pad(n)} ${month} ${year}`;
};

// Today's date in the exact QR format, e.g. "21 11 2026".
export const currentQRDate = () => {
  const { day, month, year } = todayParts();
  return `${day} ${month} ${year}`;
};

// Turns [17, 18, 19] into ["17 11 2026", "18 11 2026", "19 11 2026"].
export const buildQRDates = (days) => {
  if (!Array.isArray(days) || days.length === 0) return [];
  const { month, year } = todayParts();
  const seen = new Set();
  const result = [];
  for (const raw of days) {
    const n = Number(raw);
    if (Number.isNaN(n)) continue;
    const value = `${pad(n)} ${month} ${year}`;
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
};

// Builds the JSON stored inside the QR. `days` is replaced by `dates`.
export const buildQRData = (item = {}, type = 'U') => {
  if (type === 'S' || item.type === 'S') {
    const times = normalizeQRTimes(item.times);
    return JSON.stringify({
      app: 'QRAPP',
      type: 'S',
      name: String(item.name || ''),
      role: String(item.role || ''),
      phone: String(item.phone || ''),
      dates: [currentQRDate()],
      times: times.length ? times : loadQRTimes(),
      override: true,
    });
  }
  if (type === 'A' || item.type === 'A') {
    const payload = {
      app: 'QRAPP',
      type: 'A',
      name: String(item.name || ''),
      role: String(item.role || ''),
      phone: String(item.phone || ''),
      dates: [currentQRDate()],
    };
    if (item.scanOverride) payload.override = true;
    return JSON.stringify(payload);
  }

  const dates = buildQRDates(item.days);
  const times = normalizeQRTimes(item.times);
  const payloadTimes = times.length ? times : loadQRTimes();
  const payload = {
    app: 'QRAPP',
    type: 'U',
    name: String(item.name || ''),
    phone: String(item.phone || ''),
  };
  if (item.city) payload.city = String(item.city);
  if (dates.length > 0) payload.dates = dates;
  if (payloadTimes.length) payload.times = payloadTimes;
  if (item.group) payload.group = String(item.group);
  return JSON.stringify(payload);
};

export const buildQRImageUrl = (qrData, size = 300) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff`;
