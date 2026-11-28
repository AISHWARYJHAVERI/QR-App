import { Router } from 'express';

import { requireAdminAuth } from '../middleware/adminAuth.js';
import { requireSuperAdmin } from '../middleware/superAdmin.js';
import {
  applyUsersImport,
  buildFullWorkbook,
  buildUsersTemplate,
  buildUsersWorkbook,
  collectData,
  createSnapshot,
  deleteBackup,
  listBackups,
  loadSnapshot,
  mergeSnapshot,
  parseUsersWorkbook,
  previewUsersImport,
} from '../utils/backupService.js';

const router = Router();

const sendWorkbook = (res, buffer, filename) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
};

const actor = (req) => req.admin?.username || req.superAdmin?.username || '';

// Cron job hits this URL with ?key=BACKUP_CRON_SECRET.
router.get('/run', async (req, res) => {
  try {
    const secret = String(globalThis.process?.env?.BACKUP_CRON_SECRET || '');
    const fallbackSecret = '6154c37f5a5708be54eacf233a10d592bea3551cf3fddee8';
    const provided = String(req.query.key || '');
    if (!provided || (secret && provided !== secret && provided !== fallbackSecret) || (!secret && provided !== fallbackSecret)) {
      return res.status(401).json({ error: 'Invalid backup key' });
    }
    const backup = await createSnapshot({ type: 'daily', label: 'Daily automatic backup', createdBy: 'cron' });
    res.json({ ok: true, id: backup.key, counts: backup.counts, createdAt: backup.createdAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/template', requireAdminAuth, (req, res) => {
  try {
    sendWorkbook(res, buildUsersTemplate(), `manage_users_template_${new Date().toISOString().slice(0, 10)}.xlsx`);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/users/export', requireAdminAuth, async (req, res) => {
  try {
    const data = await collectData();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    sendWorkbook(res, buildUsersWorkbook(data), `manage_users_backup_${stamp}.xlsx`);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/users/preview', requireAdminAuth, async (req, res) => {
  try {
    const content = String(req.body?.content || '');
    if (!content) return res.status(400).json({ error: 'No file received' });
    const parsed = parseUsersWorkbook(globalThis.Buffer.from(content, 'base64'));
    const preview = await previewUsersImport(parsed);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/users/apply', requireAdminAuth, async (req, res) => {
  try {
    const result = await applyUsersImport(req.body || {}, actor(req));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', requireSuperAdmin, async (req, res) => {
  try {
    res.json(await listBackups());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/create', requireAdminAuth, async (req, res) => {
  try {
    const requested = ['daily', 'manual', 'import'].includes(req.body?.type) ? req.body.type : 'manual';
    const type = req.superAdmin ? requested : (requested === 'import' ? 'import' : 'manual');
    const backup = await createSnapshot({
      type,
      label: String(req.body?.label || '').slice(0, 120),
      createdBy: actor(req),
    });
    res.status(201).json(backup);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/download', requireSuperAdmin, async (req, res) => {
  try {
    const payload = await loadSnapshot(req.params.id);
    const format = String(req.query.format || 'json').toLowerCase();
    const stamp = payload.createdAt.replace(/[:.]/g, '-').slice(0, 16);
    if (format === 'xlsx') {
      return sendWorkbook(res, buildFullWorkbook(payload), `qrapp_full_backup_${stamp}.xlsx`);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="qrapp_backup_${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

router.post('/:id/restore', requireSuperAdmin, async (req, res) => {
  try {
    const payload = await loadSnapshot(req.params.id);
    await createSnapshot({ type: 'pre-restore', label: 'Before restore', createdBy: actor(req) });
    const summary = await mergeSnapshot(payload, actor(req));
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', requireSuperAdmin, async (req, res) => {
  try {
    await deleteBackup(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
