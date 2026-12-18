import { Router } from 'express';
import { syncScannerWindow } from '../utils/syncScanner.js';
import SuperAdminSettings from '../models/SuperAdminSettings.js';

const router = Router();

// Public read-only endpoint so client UIs can fetch the currently active event dates & times
router.get('/', async (req, res) => {
  try {
    let settings = await SuperAdminSettings.findOne({ key: 'main' });
    const days = (settings && Array.isArray(settings.days) && settings.days.length === 4) ? settings.days : [17, 18, 19, 20];
    const PERMANENT_TIMES = ['07:30-10:00','12:00-15:00','17:00-18:00','19:00-22:00'];
    const LEGACY_TIMES = ['09:00-12:00','13:00-16:00','17:00-20:00','21:00-23:00'];
    const rawTimes = (settings && Array.isArray(settings.times) && settings.times.length === 4) ? settings.times.map(String) : [];
    const times = (rawTimes.length === 4 && JSON.stringify(rawTimes) !== JSON.stringify(LEGACY_TIMES)) ? (JSON.stringify(rawTimes) === JSON.stringify(PERMANENT_TIMES) ? rawTimes : PERMANENT_TIMES) : PERMANENT_TIMES;
    res.json({ days, times });
  } catch (err) {
    res.json({ days: [17, 18, 19, 20], times: ['07:30-10:00','12:00-15:00','17:00-18:00','19:00-22:00'] });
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
  const times = Array.isArray(req.body && req.body.times)
    ? req.body.times.map(String).map(t => t.replace(/\s+/g, ''))
    : [];
  // Permanent time slots (breakfast/lunch/snacks/dinner). Keep old values out.
  const PERMANENT_TIMES = ['07:30-10:00', '12:00-15:00', '17:00-18:00', '19:00-22:00'];
  const LEGACY_TIMES = ['09:00-12:00', '13:00-16:00', '17:00-20:00', '21:00-23:00'];
  const finalTimes = (times.length === 4 && JSON.stringify(times) !== JSON.stringify(LEGACY_TIMES) && times.every(t => /^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/.test(t)))
    ? (JSON.stringify(times) === JSON.stringify(PERMANENT_TIMES) ? times : PERMANENT_TIMES)
    : PERMANENT_TIMES;

  try {
    const data = await syncScannerWindow({
      days,
      times: finalTimes,
      ...(req.body && req.body.permissions ? { permissions: req.body.permissions } : {}),
    });
    res.json({ ok: true, startDate: data.startDate, endDate: data.endDate, times: data.times || finalTimes });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
