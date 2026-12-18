import { Router } from 'express';
import { readScannerWindow, syncScannerWindow } from '../utils/syncScanner.js';
import SuperAdminSettings from '../models/SuperAdminSettings.js';

const router = Router();
// Seeds for a fresh database only. Live values come from the QR-Scan control
// panel, which is the single source of truth for scan times.
const DEFAULT_TIMES = ['07:30-10:00', '12:00-15:00', '17:00-18:00', '19:00-22:00'];

const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  const h = Number(m[1]); const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
};

const normalizeTimes = (times) => {
  if (!Array.isArray(times) || times.length !== 4) return null;
  const list = times.map(v => String(v || '').replace(/\s+/g, ''));
  const parsed = list.map((t) => {
    const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(t);
    if (!m) return null;
    const start = toMinutes(m[1]);
    const end = toMinutes(m[2]);
    if (start === null || end === null || start === end) return null;
    return t;
  });
  if (parsed.some(p => !p)) return null;
  const normalized = parsed.map((t) => {
    const [s, e] = t.split('-');
    const [sh, sm] = s.split(':');
    const [eh, em] = e.split(':');
    return `${String(Number(sh)).padStart(2,'0')}:${sm}-${String(Number(eh)).padStart(2,'0')}:${em}`;
  });
  if (new Set(normalized).size !== 4) return null;
  return normalized;
};

const normalizeDays = (days) => {
  if (!Array.isArray(days) || days.length !== 4) return null;
  const nums = days.map(Number);
  if (nums.some(n => Number.isNaN(n) || n < 1 || n > 31)) return null;
  return new Set(nums).size === 4 ? nums : null;
};

// Public read-only endpoint so client UIs can fetch the currently active event
// dates & times. The QR-Scan control panel wins; locally saved values are only
// a fallback when the scanner is unreachable.
router.get('/', async (req, res) => {
  try {
    let days = null;
    let times = null;
    try {
      const scanner = await readScannerWindow();
      days = normalizeDays(scanner.days);
      times = normalizeTimes(scanner.times);
    } catch (err) {
      // Fall back to the locally saved copy below.
    }
    const settings = await SuperAdminSettings.findOne({ key: 'main' });
    if (!days) days = normalizeDays(settings && settings.days) || [17, 18, 19, 20];
    if (!times) times = normalizeTimes(settings && settings.times) || [...DEFAULT_TIMES];
    res.json({ days, times });
  } catch (err) {
    res.json({ days: [17, 18, 19, 20], times: [...DEFAULT_TIMES] });
  }
});

// Frontend calls this after saving Event Dates. The QR App server forwards the
// values to the scanner with a server-side key, so the key never reaches the browser.
router.post('/sync', async (req, res) => {
  const days = Array.isArray(req.body && req.body.days)
    ? req.body.days.map(Number)
    : [];
  if (days.length !== 4 || days.some(n => Number.isNaN(n) || n < 1 || n > 31)) {
    return res.status(400).json({ error: 'Provide 4 day numbers between 1 and 31.' });
  }
  if (new Set(days).size !== 4) {
    return res.status(400).json({ error: 'The 4 event dates must be different.' });
  }
  // Only override the scanner schedule when times were explicitly supplied;
  // otherwise leave the QR-Scan control-panel slots untouched.
  const suppliedTimes = normalizeTimes(req.body && req.body.times);

  try {
    const data = await syncScannerWindow({
      days,
      ...(suppliedTimes ? { times: suppliedTimes } : {}),
      ...(req.body && req.body.permissions ? { permissions: req.body.permissions } : {}),
    });
    res.json({ ok: true, startDate: data.startDate, endDate: data.endDate, times: data.times || suppliedTimes });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
