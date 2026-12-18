import { Router } from 'express';
import Scan from '../models/Scan.js';
import { requireSuperAdmin } from '../middleware/superAdmin.js';
import SuperAdminSettings from '../models/SuperAdminSettings.js';
import { readScannerWindow, readSwitches, SYNC_KEY } from '../utils/syncScanner.js';

const router = Router();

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

const SLOT_KEYS = ['morning', 'afternoon', 'evening', 'night'];
const SLOT_LABELS = {
  morning: 'Breakfast',
  afternoon: 'Lunch',
  evening: 'Evening Snacks',
  night: 'Dinner',
};

// QR-Scan's saved control-panel settings are the single source of truth. No
// local time values are ever used for validation. If the scanner window cannot
// be read we fail closed instead of guessing a schedule.
const normalizeControlSlots = (slots) => {
  const incoming = Array.isArray(slots) ? slots : [];
  return SLOT_KEYS.map((key, index) => {
    const found = incoming.find(s => s && s.key === key) || incoming[index] || {};
    const start = toMinutes(found.start) !== null ? found.start : null;
    const end = toMinutes(found.end) !== null ? found.end : null;
    return {
      key,
      label: String(found.label || SLOT_LABELS[key]),
      start,
      end,
      enabled: typeof found.enabled === 'boolean' ? found.enabled : true,
    };
  });
};

const loadControlWindow = async () => {
  let scanner = null;
  let local = null;
  try {
    scanner = await readScannerWindow();
  } catch {
    // Scanner unreachable: use the last copy saved here. With no copy, fail closed.
    local = await SuperAdminSettings.findOne({ key: 'main' }).lean();
    if (!local) throw new Error('No scan settings available');
  }
  const { scanEnabled, timeValidationEnabled } = scanner
    ? readSwitches(scanner)
    : { scanEnabled: local.scanEnabled !== false, timeValidationEnabled: local.timeValidationEnabled !== false };

  const localTimes = Array.isArray(local?.times) && local.times.length === 4
    ? local.times.map((t, i) => {
        const [start, end] = String(t || '').split('-');
        const keys = ['morning','afternoon','evening','night'];
        return { key: keys[i], label: SLOT_LABELS[keys[i]], start, end, enabled: true };
      })
    : null;

  return {
    enabled: timeValidationEnabled && scanner?.enabled !== false,
    scanEnabled,
    slots: normalizeControlSlots((scanner && scanner.slots) || localTimes || []),
    timezone: String((scanner && scanner.timezone) || 'Asia/Kolkata'),
  };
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

const getActiveSlot = (slots, when) => {
  const minutes = qrMinutes(when);
  return slots.find((slot) => slot.enabled && slot.start && slot.end && inTimeRange(minutes, slot)) || null;
};

const classifySlot = (slots, when) => {
  const minutes = qrMinutes(when);
  const within = slots.find((slot) => slot.start && slot.end && inTimeRange(minutes, slot));
  if (within) return within.key;
  // Bypass scans outside every window use the nearest configured slot key,
  // so no time values are hardcoded here.
  let nearest = null;
  let bestDistance = Infinity;
  for (const slot of slots) {
    if (!slot.start || !slot.end) continue;
    const start = toMinutes(slot.start);
    const end = toMinutes(slot.end);
    const distance = minutes < start ? start - minutes : minutes > end ? minutes - end : 0;
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = slot;
    }
  }
  return (nearest || slots[0]).key;
};

const slotMessage = (slots, timezone) => {
  const text = slots
    .filter((slot) => slot.enabled && slot.start && slot.end)
    .map((slot) => `${slot.label} ${formatTime(slot.start)}–${formatTime(slot.end)}`)
    .join(', ');
  return `Scanning is only allowed during ${text || 'the configured slots'} (${timezone}).`;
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

    // Live source of truth: QR-Scan control-panel slots and switches. Every scan
    // reads the current values, so Super Admin changes apply immediately.
    const privileged = isPrivilegedQr(qrValue);
    // Scans forwarded by the scanner already passed every rule there, including
    // the Super Admin exemption, so they are recorded without a second check.
    const verifiedByScanner = req.get('x-sync-key') === SYNC_KEY;
    let scanWindow;
    try {
      scanWindow = await loadControlWindow();
    } catch (err) {
      return res.status(502).json({
        error: 'Cannot verify the scan window: scanner settings are unavailable.',
        code: 'SCAN_WINDOW_UNAVAILABLE',
      });
    }

    // Master switch OFF: no QR type bypasses it.
    if (!scanWindow.scanEnabled && !verifiedByScanner) {
      return res.status(403).json({
        error: 'Time is over. Scanning is closed.',
        code: 'SCANNING_CLOSED',
      });
    }

    const activeSlot = scanWindow.enabled ? getActiveSlot(scanWindow.slots, at) : null;
    if (scanWindow.enabled && !privileged && !verifiedByScanner && !activeSlot) {
      return res.status(403).json({
        error: slotMessage(scanWindow.slots, scanWindow.timezone),
        code: 'SCAN_WINDOW_CLOSED',
        allowed: { slots: scanWindow.slots, timezone: scanWindow.timezone },
      });
    }

    const timeSlot = activeSlot ? activeSlot.key : classifySlot(scanWindow.slots, at);
    const scan = await Scan.create({
      qrValue,
      scannedBy: scannedBy || '',
      timeSlot,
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
