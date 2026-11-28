import crypto from 'crypto';
import mongoose from 'mongoose';
import * as XLSX from 'xlsx';

import User from '../models/User.js';
import Admin from '../models/Admin.js';
import CommitteeSession from '../models/CommitteeSession.js';
import Scan from '../models/Scan.js';
import SuperAdminSettings from '../models/SuperAdminSettings.js';
import { Backup, BackupChunk, RestoreLog } from '../models/Backup.js';

const CHUNK_SIZE = 600000;
const FORMAT = 'qr-app-backup';
const VERSION = 1;

const normId = (value) => {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value.toHexString === 'function' || value._bsontype === 'ObjectID') return value.toString();
  return String(value).trim();
};

const clean = (value) => String(value ?? '').trim();

const normKey = (value) => clean(value).toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, '').replace(/\s+/g, ' ');
const compactKey = (value) => normKey(value).replace(/\s+/g, '');

const sameName = (a, b) => {
  const ka = compactKey(a);
  const kb = compactKey(b);
  if (!ka || !kb) return false;
  return ka === kb || normKey(a).split(' ').sort().join(' ') === normKey(b).split(' ').sort().join(' ');
};

const sameDays = (a, b) => {
  const na = (Array.isArray(a) ? a : []).map(Number).sort((x, y) => x - y).join(',');
  const nb = (Array.isArray(b) ? b : []).map(Number).sort((x, y) => x - y).join(',');
  return na === nb;
};

const daysToText = (days) => (Array.isArray(days) ? days.map(Number).filter(n => Number.isInteger(n)).join(',') : '');

const parseDays = (value) => {
  if (Array.isArray(value)) {
    return [...new Set(value.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 31))];
  }
  const text = clean(value);
  if (!text) return [];
  const found = [];
  const labelled = /\bD[1-4]\s*:?\s*(\d{1,2})\b/gi;
  let match;
  while ((match = labelled.exec(text))) found.push(Number(match[1]));
  if (!found.length) {
    const plain = /\b(\d{1,2})\b/g;
    while ((match = plain.exec(text))) found.push(Number(match[1]));
  }
  return [...new Set(found.filter(n => n >= 1 && n <= 31))];
};

const toPlain = (value) => {
  if (value === undefined || value === null) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value.toHexString === 'function' || value._bsontype === 'ObjectID') return value.toString();
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === '__v' || key === 'id') continue;
      out[key] = toPlain(item);
    }
    return out;
  }
  return value;
};

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

export const collectData = async () => {
  const [users, admins, sessions, scans, settings] = await Promise.all([
    User.find().sort({ createdAt: 1 }).lean(),
    Admin.find().sort({ createdAt: 1 }).lean(),
    CommitteeSession.find().sort({ createdAt: 1 }).lean(),
    Scan.find().sort({ scannedAt: 1 }).lean(),
    SuperAdminSettings.find().sort({ createdAt: 1 }).lean(),
  ]);

  return {
    users: users.map(toPlain),
    admins: admins.map(toPlain),
    committeeSessions: sessions.map(toPlain),
    scans: scans.map(toPlain),
    superAdminSettings: settings.map(toPlain),
  };
};

const countData = (data) => ({
  users: data.users.length,
  admins: data.admins.length,
  committeeSessions: data.committeeSessions.length,
  scans: data.scans.length,
  superAdminSettings: data.superAdminSettings.length,
});

const pruneBackups = async () => {
  const all = await Backup.find({}).sort({ createdAt: -1 }).lean();
  const expired = [
    ...all.filter(item => item.type === 'daily').slice(30),
    ...all.filter(item => item.type !== 'daily').slice(20),
  ];
  if (!expired.length) return;
  const keys = expired.map(item => item.key);
  await Backup.deleteMany({ key: { $in: keys } });
  await BackupChunk.deleteMany({ backupId: { $in: keys } });
};

export const createSnapshot = async ({ type = 'manual', label = '', createdBy = '' }) => {
  const data = await collectData();
  const payload = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    app: 'QRAPP',
    type,
    label,
    createdBy,
    counts: countData(data),
    data,
  };
  payload.checksum = sha256(JSON.stringify(payload));

  const json = JSON.stringify(payload, null, 2);
  const chunks = [];
  for (let index = 0; index < Math.max(1, Math.ceil(json.length / CHUNK_SIZE)); index += 1) {
    chunks.push({
      backupId: '',
      index,
      data: json.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
    });
  }

  const key = `bk_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  chunks.forEach(chunk => { chunk.backupId = key; });
  try {
    await BackupChunk.insertMany(chunks);
    const meta = await Backup.create({
      key,
      label,
      type,
      createdBy,
      format: FORMAT,
      version: VERSION,
      counts: payload.counts,
      checksum: payload.checksum,
      size: json.length,
      chunks: chunks.length,
    });
    await pruneBackups();
    return meta;
  } catch (err) {
    await BackupChunk.deleteMany({ backupId: key });
    throw err;
  }
};

export const listBackups = async () => Backup.find({}).sort({ createdAt: -1 }).lean();

export const loadSnapshot = async (id) => {
  const meta = await Backup.findOne({ key: id }).lean();
  if (!meta) throw new Error('Backup not found');
  const chunks = await BackupChunk.find({ backupId: id }).sort({ index: 1 }).lean();
  if (!chunks.length) throw new Error('Backup data is missing');

  const payload = JSON.parse(chunks.map(chunk => chunk.data).join(''));
  if (payload.format !== FORMAT || payload.version !== VERSION) {
    throw new Error('Unsupported backup format');
  }
  const check = { ...payload };
  delete check.checksum;
  if (sha256(JSON.stringify(check)) !== payload.checksum) {
    throw new Error('Backup checksum does not match');
  }
  return payload;
};

const mergeCollection = async ({ Model, records, timeField = 'updatedAt' }) => {
  const result = { inserted: 0, updated: 0, skipped: 0 };
  const prepared = [];
  for (const raw of records || []) {
    const id = normId(raw._id);
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      result.skipped += 1;
      continue;
    }
    const value = toPlain(raw);
    delete value._id;
    delete value.id;
    delete value.__v;
    prepared.push({ id, value });
  }
  if (!prepared.length) return result;

  const ids = prepared.map(item => new mongoose.Types.ObjectId(item.id));
  const existingDocs = await Model.find({ _id: { $in: ids } }).lean();
  const existing = new Map(existingDocs.map(doc => [normId(doc._id), doc]));
  const operations = [];

  for (const item of prepared) {
    const current = existing.get(item.id);
    if (!current) {
      operations.push({ insertOne: { document: { ...item.value, _id: new mongoose.Types.ObjectId(item.id) } } });
      result.inserted += 1;
      continue;
    }
    const backupTime = new Date(item.value[timeField] || item.value.updatedAt || 0).getTime() || 0;
    const currentTime = new Date(current[timeField] || current.updatedAt || 0).getTime() || 0;
    if (backupTime <= currentTime) {
      result.skipped += 1;
      continue;
    }
    operations.push({ updateOne: { filter: { _id: item.id }, update: { $set: item.value } } });
    result.updated += 1;
  }

  if (!operations.length) return result;
  try {
    await Model.bulkWrite(operations, { ordered: false });
  } catch {
    for (const operation of operations) {
      try {
        if (operation.insertOne) await Model.create(operation.insertOne.document);
        else await Model.updateOne(operation.updateOne.filter, operation.updateOne.update);
      } catch {
        if (operation.insertOne) result.inserted -= 1;
        else result.updated -= 1;
      }
    }
  }
  return result;
};

export const mergeSnapshot = async (payload, createdBy = '') => {
  const result = {
    users: await mergeCollection({ Model: User, records: payload.data.users }),
    admins: await mergeCollection({ Model: Admin, records: payload.data.admins }),
    committeeSessions: await mergeCollection({ Model: CommitteeSession, records: payload.data.committeeSessions }),
    scans: await mergeCollection({ Model: Scan, records: payload.data.scans, timeField: 'scannedAt' }),
    settings: { inserted: 0, updated: 0, skipped: 0 },
  };

  for (const raw of payload.data.superAdminSettings || []) {
    const value = toPlain(raw);
    const id = normId(value._id);
    if (clean(value.key) !== 'main' || !mongoose.Types.ObjectId.isValid(id)) {
      result.settings.skipped += 1;
      continue;
    }
    const existing = await SuperAdminSettings.findById(id).lean();
    if (!existing) {
      try {
        await SuperAdminSettings.create({ ...value, _id: new mongoose.Types.ObjectId(id) });
        result.settings.inserted += 1;
      } catch {
        result.settings.skipped += 1;
      }
      continue;
    }
    const backupTime = new Date(value.updatedAt || 0).getTime() || 0;
    const currentTime = new Date(existing.updatedAt || 0).getTime() || 0;
    if (backupTime > currentTime) {
      const update = { ...value };
      delete update._id;
      await SuperAdminSettings.updateOne({ _id: id }, { $set: update });
      result.settings.updated += 1;
    } else {
      result.settings.skipped += 1;
    }
  }

  await RestoreLog.create({ kind: 'snapshot-merge', createdBy, summary: result });
  return result;
};

const sheetFromRows = (rows) => XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No records' }], { defval: '' });

export const buildFullWorkbook = (payload) => {
  const wb = XLSX.utils.book_new();
  const data = payload.data || {};

  const readme = [
    { Field: 'Format', Value: payload.format },
    { Field: 'Version', Value: payload.version },
    { Field: 'Created At', Value: payload.createdAt },
    { Field: 'Created By', Value: payload.createdBy || '' },
    { Field: 'Type', Value: payload.type || '' },
    { Field: 'Note', Value: 'This workbook is for reading and bulk import. Use the JSON snapshot for exact restore.' },
  ];
  XLSX.utils.book_append_sheet(wb, sheetFromRows(readme), 'Readme');

  XLSX.utils.book_append_sheet(wb, sheetFromRows((data.users || []).map(item => ({
    'Record ID': normId(item._id),
    Name: item.name || '',
    'Mobile Number': item.phone || '',
    City: item.city || '',
    Days: daysToText(item.days),
    Group: item.group || '',
    'Created At': item.createdAt || '',
    'Updated At': item.updatedAt || '',
  }))), 'Users');

  XLSX.utils.book_append_sheet(wb, sheetFromRows((data.admins || []).map(item => ({
    'Record ID': normId(item._id),
    Name: item.name || '',
    Username: item.username || '',
    Role: item.role || '',
    'Mobile Number': item.phone || '',
    City: item.city || '',
    'QR Only': !!item.qrOnly,
    Origin: item.origin || '',
    'Created At': item.createdAt || '',
  }))), 'Admins');

  XLSX.utils.book_append_sheet(wb, sheetFromRows((data.committeeSessions || []).map(item => ({
    'Record ID': normId(item._id),
    Name: item.name || '',
    Days: daysToText(item.days),
    'Planned Count': item.plannedCount || 0,
    Kind: item.kind || 'days',
    'Created At': item.createdAt || '',
  }))), 'Sessions');

  const entries = [];
  for (const session of data.committeeSessions || []) {
    for (const entry of session.entries || []) {
      entries.push({
        'Session ID': normId(session._id),
        'Session Name': session.name || '',
        'Entry ID': entry.id || '',
        Name: entry.name || '',
        'Mobile Number': entry.phone || '',
        City: entry.city || '',
        Days: daysToText(entry.days),
        Group: entry.group || '',
      });
    }
  }
  XLSX.utils.book_append_sheet(wb, sheetFromRows(entries), 'Session Entries');

  XLSX.utils.book_append_sheet(wb, sheetFromRows((data.scans || []).map(item => ({
    'Record ID': normId(item._id),
    'QR Value': item.qrValue || '',
    'Scanned By': item.scannedBy || '',
    'Time Slot': item.timeSlot || '',
    'Scanned At': item.scannedAt || '',
    'Day Status': item.dayStatus || '',
    Source: item.source || '',
  }))), 'Scans');

  XLSX.utils.book_append_sheet(wb, sheetFromRows((data.superAdminSettings || []).map(item => ({
    'Record ID': normId(item._id),
    Key: item.key || '',
    Days: daysToText(item.days),
    Month: item.month || '',
    Year: item.year || '',
    Times: (item.times || []).join(','),
    Permissions: JSON.stringify(item.permissions || {}),
  }))), 'Settings');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

export const buildUsersWorkbook = (data) => {
  const wb = XLSX.utils.book_new();
  const usersSheet = sheetFromRows((data.users || []).map((item, index) => ({
    ID: index + 1,
    Name: item.name || '',
    'Mobile Number': item.phone || '',
    City: item.city || '',
    Days: daysToText(item.days),
    'Record ID': normId(item._id),
    'Group / Folder': item.group || '',
  })));
  usersSheet['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { hidden: true }, { hidden: true }];
  XLSX.utils.book_append_sheet(wb, usersSheet, 'Manage Users');

  const folderSheet = sheetFromRows((data.committeeSessions || []).map((item, index) => ({
    ID: index + 1,
    'Record ID': normId(item._id),
    Name: item.name || '',
    Days: daysToText(item.days),
    'Planned Count': item.plannedCount || 0,
    Kind: item.kind || 'days',
    'Created At': item.createdAt || '',
  })));
  folderSheet['!cols'] = [{ wch: 6 }, { hidden: true }, { wch: 26 }, { wch: 18 }, { wch: 14 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, folderSheet, 'Folders & Groups');

  const entries = [];
  for (const session of data.committeeSessions || []) {
    for (const entry of session.entries || []) {
      entries.push({
        'Session ID': normId(session._id),
        'Session Name': session.name || '',
        'Entry ID': entry.id || '',
        Name: entry.name || '',
        'Mobile Number': entry.phone || '',
        City: entry.city || '',
        Days: daysToText(entry.days),
        Group: entry.group || '',
      });
    }
  }
  XLSX.utils.book_append_sheet(wb, sheetFromRows(entries), 'Session Entries');

  XLSX.utils.book_append_sheet(wb, sheetFromRows([
    { Instruction: 'Do not delete the Record ID columns. They are used to match existing data.' },
    { Instruction: 'Days can be written as 17,18,19 or D1 17, D2 18.' },
    { Instruction: 'Missing rows are added. Conflicts are shown one by one before import.' },
    { Instruction: 'For a same-name user with different city/days, choose Add as new to keep the existing row.' },
    { Instruction: 'Nothing is deleted by this import.' },
  ]), 'Instructions');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

export const buildUsersTemplate = () => {
  const wb = XLSX.utils.book_new();
  const sample = {
    ID: 1,
    Name: 'Example User',
    'Mobile Number': '9876543210',
    City: 'Mumbai',
    Days: '17,18',
    'Record ID': '',
    'Group / Folder': '',
  };
  const ws = sheetFromRows([sample]);
  ws['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { hidden: true }, { hidden: true }];
  XLSX.utils.book_append_sheet(wb, ws, 'Manage Users');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([{ 'Record ID': '', Name: 'Example Group', Days: '17,18', 'Planned Count': 10, Kind: 'custom' }]), 'Folders & Groups');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([{ 'Session ID': '', 'Session Name': 'Example Group', 'Entry ID': '', Name: 'Example User', 'Mobile Number': '9876543210', City: 'Mumbai', Days: '17,18', Group: '' }]), 'Session Entries');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([{ Instruction: 'Fill this template and upload it with Import Users Backup.' }]), 'Instructions');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

export const parseUsersWorkbook = (buffer) => {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheet = (names) => {
    const exact = wb.SheetNames.find(name => names.some(target => name.toLowerCase() === target.toLowerCase()));
    if (exact) return wb.Sheets[exact];
    const partial = wb.SheetNames.find(name => names.some(target => name.toLowerCase().includes(target.toLowerCase())));
    return partial ? wb.Sheets[partial] : null;
  };
  const rows = (ws) => (ws ? XLSX.utils.sheet_to_json(ws, { defval: '' }) : []);

  const users = rows(sheet(['Manage Users', 'Users', 'Template'])).map((row, index) => ({
    key: `u_${index}`,
    recordId: normId(row['Record ID'] || row.recordId || row._id),
    name: clean(row.Name || row['Full Name'] || row.name),
    phone: clean(row['Mobile Number'] || row.Phone || row.phone),
    city: clean(row.City || row.city),
    days: parseDays(row.Days || row.days),
    group: clean(row['Group / Folder'] || row.Group || row.group),
  })).filter(row => row.name);

  const folders = rows(sheet(['Folders & Groups', 'Folders', 'Sessions'])).map((row, index) => ({
    key: `f_${index}`,
    recordId: normId(row['Record ID'] || row.recordId || row._id),
    name: clean(row.Name || row.name),
    days: parseDays(row.Days || row.days),
    plannedCount: Number(row['Planned Count'] || row.plannedCount || 0) || 0,
    kind: clean(row.Kind || row.kind) === 'custom' ? 'custom' : 'days',
  })).filter(row => row.name);

  const entries = rows(sheet(['Session Entries', 'Entries'])).map((row, index) => ({
    key: `e_${index}`,
    sessionId: normId(row['Session ID'] || row.sessionId),
    sessionName: clean(row['Session Name'] || row.sessionName),
    entryId: clean(row['Entry ID'] || row.entryId),
    name: clean(row.Name || row.name),
    phone: clean(row['Mobile Number'] || row.Phone || row.phone),
    city: clean(row.City || row.city),
    days: parseDays(row.Days || row.days),
    group: clean(row.Group || row.group),
  })).filter(row => row.name);

  if (!users.length && !folders.length && !entries.length) {
    throw new Error('No supported rows found. Use the Manage Users backup template.');
  }
  return { users, folders, entries };
};

const preparePreview = (rows, status, reason, current = null) => ({
  ...rows,
  status,
  reason,
  current: current ? toPlain(current) : null,
});

export const previewUsersImport = async (parsed) => {
  const [users, sessions] = await Promise.all([
    User.find().lean(),
    CommitteeSession.find().lean(),
  ]);

  const userById = new Map(users.map(item => [normId(item._id), item]));
  const userByPhone = new Map();
  users.forEach(item => {
    const phone = clean(item.phone);
    if (phone && !userByPhone.has(phone)) userByPhone.set(phone, item);
  });

  const previewUsers = parsed.users.map(row => {
    const current = row.recordId ? userById.get(row.recordId) : null;
    if (current) {
      const matches = sameName(current.name, row.name)
        && sameDays(current.days, row.days)
        && normKey(current.city) === normKey(row.city)
        && (!row.phone || clean(current.phone) === row.phone);
      if (matches) return preparePreview(row, 'matched', 'Already up to date', current);
      return preparePreview(row, 'conflict', 'Record ID exists but details differ', current);
    }
    const phoneMatch = row.phone ? userByPhone.get(row.phone) : null;
    if (phoneMatch) return preparePreview(row, 'conflict', 'Mobile number already exists with another Record ID', phoneMatch);
    const nameMatch = users.find(item => sameName(item.name, row.name)
      && (!sameDays(item.days, row.days) || normKey(item.city) !== normKey(row.city)));
    if (nameMatch) return preparePreview(row, 'conflict', 'Same name exists with different city or days', nameMatch);
    return preparePreview(row, 'missing', 'Not found in current data');
  });

  const sessionById = new Map(sessions.map(item => [normId(item._id), item]));
  const sessionByName = new Map();
  sessions.forEach(item => {
    const key = normKey(item.name);
    if (key && !sessionByName.has(key)) sessionByName.set(key, item);
  });

  const previewFolders = parsed.folders.map(row => {
    const current = row.recordId ? sessionById.get(row.recordId) : null;
    if (current) {
      const matches = sameName(current.name, row.name)
        && sameDays(current.days, row.days)
        && Number(current.plannedCount || 0) === row.plannedCount;
      if (matches) return preparePreview(row, 'matched', 'Already up to date', current);
      return preparePreview(row, 'conflict', 'Record ID exists but details differ', current);
    }
    const nameMatch = sessionByName.get(normKey(row.name));
    if (nameMatch) return preparePreview(row, 'conflict', 'Same folder/group name exists with another Record ID', nameMatch);
    return preparePreview(row, 'missing', 'Not found in current data');
  });

  const entryMap = new Map();
  sessions.forEach(session => {
    (session.entries || []).forEach(entry => {
      entryMap.set(`${normId(session._id)}|${clean(entry.id)}`, { session, entry });
    });
  });

  const previewEntries = parsed.entries.map(row => {
    const current = row.sessionId && row.entryId ? entryMap.get(`${row.sessionId}|${row.entryId}`) : null;
    if (current) {
      const entry = current.entry;
      const matches = sameName(entry.name, row.name)
        && sameDays(entry.days, row.days)
        && normKey(entry.city) === normKey(row.city)
        && (!row.phone || clean(entry.phone) === row.phone);
      if (matches) return preparePreview(row, 'matched', 'Already up to date', current.session);
      return preparePreview(row, 'conflict', 'Entry ID exists but details differ', current.session);
    }
    const session = row.sessionId ? sessionById.get(row.sessionId) : sessionByName.get(normKey(row.sessionName));
    const duplicate = session ? (session.entries || []).find(item => sameName(item.name, row.name) && clean(item.phone) === row.phone) : null;
    if (duplicate) return preparePreview(row, 'conflict', 'Same member already exists in this folder', session);
    return preparePreview(row, 'missing', session ? 'Not found in this folder' : 'Folder not found; folder will be created');
  });

  const summary = {
    users: { missing: previewUsers.filter(r => r.status === 'missing').length, conflict: previewUsers.filter(r => r.status === 'conflict').length, matched: previewUsers.filter(r => r.status === 'matched').length },
    folders: { missing: previewFolders.filter(r => r.status === 'missing').length, conflict: previewFolders.filter(r => r.status === 'conflict').length, matched: previewFolders.filter(r => r.status === 'matched').length },
    entries: { missing: previewEntries.filter(r => r.status === 'missing').length, conflict: previewEntries.filter(r => r.status === 'conflict').length, matched: previewEntries.filter(r => r.status === 'matched').length },
  };
  return { users: previewUsers, folders: previewFolders, entries: previewEntries, summary };
};

const safeObjectId = (id) => mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : new mongoose.Types.ObjectId();

const userPayload = (row) => ({
  name: row.name,
  phone: row.phone || '',
  city: row.city || '',
  days: Array.isArray(row.days) ? row.days : [],
  group: row.group || '',
});

export const applyUsersImport = async ({ users = [], folders = [], entries = [], decisions = {}, selectedMissing = {} }, createdBy = '') => {
  const result = { users: { added: 0, updated: 0, skipped: 0 }, folders: { added: 0, updated: 0, skipped: 0 }, entries: { added: 0, updated: 0, skipped: 0 } };
  const sessionIdMap = new Map();

  for (const row of folders) {
    if (row.status === 'matched') continue;
    if (row.status === 'missing' && selectedMissing[row.key] === false) continue;
    const choice = row.status === 'missing' ? 'addNew' : (decisions[row.key] || 'addNew');
    if (choice === 'keep') continue;

    const data = {
      name: row.name,
      days: row.days || [],
      plannedCount: row.plannedCount || 0,
      kind: row.kind || 'days',
    };
    try {
      if (choice === 'update' && row.current?._id) {
        await CommitteeSession.updateOne({ _id: row.current._id }, { $set: data });
        sessionIdMap.set(row.recordId, row.current._id);
        result.folders.updated += 1;
      } else {
        const id = choice === 'addNew' && row.status === 'missing' && mongoose.Types.ObjectId.isValid(row.recordId)
          ? safeObjectId(row.recordId)
          : new mongoose.Types.ObjectId();
        await CommitteeSession.create({ ...data, _id: id });
        if (row.recordId) sessionIdMap.set(row.recordId, id.toString());
        result.folders.added += 1;
      }
    } catch {
      result.folders.skipped += 1;
    }
  }

  for (const row of users) {
    if (row.status === 'matched') continue;
    if (row.status === 'missing' && selectedMissing[row.key] === false) continue;
    const choice = row.status === 'missing' ? 'addNew' : (decisions[row.key] || 'addNew');
    if (choice === 'keep') continue;

    try {
      if (choice === 'update' && row.current?._id) {
        await User.updateOne({ _id: row.current._id }, { $set: userPayload(row) });
        result.users.updated += 1;
      } else {
        const id = row.status === 'missing' && mongoose.Types.ObjectId.isValid(row.recordId)
          ? safeObjectId(row.recordId)
          : new mongoose.Types.ObjectId();
        await User.create({ ...userPayload(row), _id: id });
        result.users.added += 1;
      }
    } catch {
      result.users.skipped += 1;
    }
  }

  const sessionsNow = await CommitteeSession.find().lean();
  const findSession = (row) => {
    if (row.sessionId && sessionIdMap.has(row.sessionId)) return sessionIdMap.get(row.sessionId);
    const byId = sessionsNow.find(item => normId(item._id) === row.sessionId);
    if (byId) return normId(byId._id);
    const byName = sessionsNow.find(item => normKey(item.name) === normKey(row.sessionName));
    return byName ? normId(byName._id) : null;
  };

  for (const row of entries) {
    if (row.status === 'matched') continue;
    if (row.status === 'missing' && selectedMissing[row.key] === false) continue;
    const choice = row.status === 'missing' ? 'addNew' : (decisions[row.key] || 'addNew');
    if (choice === 'keep') continue;

    let sessionId = findSession(row);
    if (!sessionId) {
      try {
        const session = await CommitteeSession.create({
          name: row.sessionName || 'Imported Folder',
          days: row.days || [],
          plannedCount: 0,
          kind: 'custom',
        });
        sessionId = session._id.toString();
        sessionsNow.push({ _id: session._id, name: session.name, entries: [] });
      } catch {
        result.entries.skipped += 1;
        continue;
      }
    }

    const entry = {
      id: row.entryId || crypto.randomUUID(),
      name: row.name,
      phone: row.phone || '',
      city: row.city || '',
      days: row.days || [],
      group: row.group || '',
    };

    if (choice === 'update' && row.current?._id && normId(row.current._id) === sessionId) {
      await CommitteeSession.updateOne({ _id: sessionId }, { $set: { 'entries.$[entry]': entry } }, { arrayFilters: [{ 'entry.id': row.entryId }] });
      result.entries.updated += 1;
      continue;
    }

    try {
      await CommitteeSession.updateOne({ _id: sessionId }, { $push: { entries: entry } });
      result.entries.added += 1;
    } catch {
      result.entries.skipped += 1;
    }
  }

  const snapshot = await createSnapshot({ type: 'import', label: 'After Manage Users import', createdBy });
  await RestoreLog.create({ kind: 'users-import', backupId: snapshot.key, createdBy, summary: result });
  return { ...result, backupId: snapshot.key };
};

export const deleteBackup = async (id) => {
  await Backup.deleteOne({ key: id });
  await BackupChunk.deleteMany({ backupId: id });
};
