import { Router } from 'express';
import Scan from '../models/Scan.js';
import { requireSuperAdmin } from '../middleware/superAdmin.js';
import { readScannerWindow } from '../utils/syncScanner.js';

const router = Router();

let settingsCache = { at: 0, data: null };
const SETTINGS_TTL_MS = 5 * 1000;

const getControlSettings = async () => {
  const now = Date.now();
  if (settingsCache.data && (now - settingsCache.at) < SETTINGS_TTL_MS) return settingsCache.data;
  const data = await readScannerWindow();
  settingsCache = { at: now, data };
  return data;
};

const qrToday = (when) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = {};
  for (const part of formatter.formatToParts(new Date(when))) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return `${parts.day} ${parts.month} ${parts.year}`;
};

const computeDayStatus = (qrValue, when) => {
  try {
    const data = JSON.parse(qrValue);
    if (data.type === 'A' || data.type === 'S' || data.override === true) return 'none'; // admin/super QRs are exempt
    const dates = Array.isArray(data.dates) ? data.dates.map(String) : [];
    const today = qrToday(when);
    if (dates.length > 0) return dates.includes(today) ? 'allowed' : 'wrong';
    // Legacy QRs that still carry day numbers only.
    const days = Array.isArray(data.days) ? data.days.map(Number).filter(n => !Number.isNaN(n)) : [];
    if (days.length === 0) return 'none';
    return days.includes(Number(today.slice(0, 2))) ? 'allowed' : 'wrong';
  } catch {
    return 'none';
  }
};

const toMinutes = (value) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

const qrMinutes = (when) => {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of formatter.formatToParts(new Date(when))) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return Number(parts.hour) * 60 + Number(parts.minute);
};

const DEFAULT_TIMES = ['07:30-10:00', '12:00-15:00', '17:00-18:00', '19:00-22:00'];
const LEGACY_TIMES = ['09:00-12:00', '13:00-16:00', '17:00-20:00', '21:00-23:00'];
const SLOT_META = [
  { key: 'morning', label: 'Breakfast' },
  { key: 'afternoon', label: 'Lunch' },
  { key: 'evening', label: 'Evening Snacks' },
  { key: 'night', label: 'Dinner' },
];

const parseRange = (value) => {
  const m = /^(d{1,2}:d{2})-(d{1,2}:d{2})$/.exec(String(value || '').replace(/s+/g, ''));
  if (!m) return null;
  const start = toMinutes(m[1]);
  const end = toMinutes(m[2]);
  if (start === null || end === null || start === end) return null;
  const [sh, sm] = m[1].split(':');
  const [eh, em] = m[2].split(':');
  return { start: `${String(Number(sh)).padStart(2,'0')}:${sm}`, end: `${String(Number(eh)).padStart(2,'0')}:${em}` };
};

const normalizeTimes = (times) => {
  if (!Array.isArray(times) || times.length !== 4) return null;
  const parsed = times.map(parseRange);
  if (parsed.some(p => !p)) return null;
  const normalized = parsed.map(p => `${p.start}-${p.end}`);
  if (new Set(normalized).size !== 4) return null;
  if (JSON.stringify(normalized) === JSON.stringify(LEGACY_TIMES)) return DEFAULT_TIMES.map(parseRange);
  return parsed;
};

const slotsFromTimes = (times) => {
  const ranges = normalizeTimes(times) || normalizeTimes(DEFAULT_TIMES);
  return SLOT_META.map((meta, i) => ({
    key: meta.key,
    label: meta.label,
    start: ranges[i].start,
    end: ranges[i].end,
    enabled: true,
  }));
};

const DEFAULT_SLOTS = slotsFromTimes(DEFAULT_TIMES);

const loadActiveSlots = async () => {
  // Real-time source of truth: Super Admin settings saved in QR app DB.
  try {
    const settings = await SuperAdminSettings.findOne({ key: 'main' }).lean();
    const ranges = normalizeTimes(settings?.times);
    if (ranges) return slotsFromTimes(ranges.map(r => `${r.start}-${r.end}`));
  } catch {
    // fall back below
  }
  // Fallback: scanner synced settings (if available), then defaults.
  try {
    const control = await getControlSettings();
    const fromControl = Array.isArray(control?.slots) ? control.slots : null;
    if (fromControl && fromControl.length) return normalizeSlots(fromControl);
  } catch {
    // ignore
  }
  return DEFAULT_SLOTS;
};

const formatTime = (value) => {
  const minutes = toMinutes(value);
  if (minutes === null) return String(value || '');
  const hours24 = Math.floor(minutes / 60);
  const mins = String(minutes % 60).padStart(2, '0');
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins} ${suffix}`;
};

const inTimeRange = (minutes, slot) => {
  const start = toMinutes(slot.start);
  const end = toMinutes(slot.end);
  if (start === null || end === null) return false;
  if (end >= start) return minutes >= start && minutes <= end;
  return minutes >= start || minutes <= end;
};

const normalizeSlots = (slots) => {
  const incoming = Array.isArray(slots) ? slots : [];
  return DEFAULT_SLOTS.map((def) => {
    const found = incoming.find(s => s && s.key === def.key) || {};
    return {
      key: def.key,
      label: def.label,
      start: toMinutes(found.start) !== null ? found.start : def.start,
      end: toMinutes(found.end) !== null ? found.end : def.end,
      enabled: typeof found.enabled === 'boolean' ? found.enabled : def.enabled,
    };
  });
};

const getActiveSlot = (slots, when) => {
  const minutes = qrMinutes(when);
  return slots.find((slot) => slot.enabled && inTimeRange(minutes, slot)) || null;
};

const slotMessage = (slots) => {
  const text = slots
    .filter((slot) => slot.enabled)
    .map((slot) => `${slot.label} ${formatTime(slot.start)}–${formatTime(slot.end)}`)
    .join(', ');
  return `Scanning is only allowed during ${text || 'the configured slots'} (Asia/Kolkata).`;
};

const isPrivilegedQr = (qrValue) => {
  try {
    const data = JSON.parse(qrValue);
    return !!(data && data.app === 'QRAPP' && (data.type === 'A' || data.type === 'S' || data.override === true));
  } catch {
    return false;
  }
};

router.post('/', async (req, res) => {
  try {
    const { qrValue, scannedBy, scannedAt } = req.body;
    if (!qrValue) {
      return res.status(400).json({ error: 'qrValue required' });
    }
    const at = scannedAt ? new Date(scannedAt) : new Date();

    // Super Admin-configured time slots are the source of truth (real-time).
    // Every scan checks current saved slots; Super Admin changes apply immediately.
    // Only Super Admin / Admin-override QRs bypass time slots.
    const privileged = isPrivilegedQr(qrValue);
    const slots = normalizeSlots(await loadActiveSlots());
    const activeSlot = getActiveSlot(slots, at);
    if (!privileged && !activeSlot) {
      return res.status(403).json({
        error: slotMessage(slots),
        code: 'SCAN_WINDOW_CLOSED',
        allowed: { slots, timezone: 'Asia/Kolkata' },
      });
    }

    const scan = await Scan.create({
      qrValue,
      scannedBy: scannedBy || '',
      timeSlot: (activeSlot || DEFAULT_SLOTS[3]).key,
      scannedAt: at,
      dayStatus: computeDayStatus(qrValue, at),
      source: 'scanner',
    });
    res.status(201).json(scan);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const slot = req.query.slot || 'all';
    const q = req.query.q || '';
    const filter = {};
    if (slot && slot !== 'all') filter.timeSlot = slot;
    if (q) filter.qrValue = { $regex: q, $options: 'i' };
    const [total, scans] = await Promise.all([
      Scan.countDocuments(filter),
      Scan.find(filter)
        .sort({ scannedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    const hydrated = scans.map(s => ({
      ...s,
      dayStatus: s.dayStatus && s.dayStatus !== 'none'
        ? s.dayStatus
        : computeDayStatus(s.qrValue, s.scannedAt),
    }));
    res.json({ scans: hydrated, total, page, totalPages: Math.ceil(total / limit), limit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analytics', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 90;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const [stats] = await Scan.aggregate([
      { $match: { scannedAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          morning: { $sum: { $cond: [{ $eq: ['$timeSlot', 'morning'] }, 1, 0] } },
          afternoon: { $sum: { $cond: [{ $eq: ['$timeSlot', 'afternoon'] }, 1, 0] } },
          evening: { $sum: { $cond: [{ $eq: ['$timeSlot', 'evening'] }, 1, 0] } },
          night: { $sum: { $cond: [{ $eq: ['$timeSlot', 'night'] }, 1, 0] } },
          uniqueQRs: { $addToSet: '$qrValue' },
          totalScanners: { $addToSet: { $cond: [{ $ne: ['$scannedBy', ''] }, '$scannedBy', null] } },
        },
      },
    ]);
    if (!stats) return res.json({ total: 0, bySlot: { morning: 0, afternoon: 0, evening: 0, night: 0 }, uniqueQRs: 0, totalScanners: 0 });
    res.json({
      total: stats.total,
      bySlot: { morning: stats.morning, afternoon: stats.afternoon, evening: stats.evening, night: stats.night },
      uniqueQRs: stats.uniqueQRs.length,
      totalScanners: stats.totalScanners.filter(Boolean).length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/scans/all/clear — super admin only. Clears scan records only.
router.delete('/all/clear', requireSuperAdmin, async (req, res) => {
  try {
    const result = await Scan.deleteMany({});
    res.json({ message: `${result.deletedCount} scans cleared` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
