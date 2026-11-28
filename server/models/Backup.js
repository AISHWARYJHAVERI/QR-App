import mongoose from 'mongoose';

const backupSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  label: { type: String, default: '' },
  type: {
    type: String,
    enum: ['daily', 'manual', 'import', 'restore', 'pre-restore'],
    default: 'manual',
  },
  createdBy: { type: String, default: '' },
  format: { type: String, default: 'qr-app-backup' },
  version: { type: Number, default: 1 },
  counts: { type: Object, default: {} },
  checksum: { type: String, default: '' },
  size: { type: Number, default: 0 },
  chunks: { type: Number, default: 0 },
}, { timestamps: true });

const backupChunkSchema = new mongoose.Schema({
  backupId: { type: String, required: true, index: true },
  index: { type: Number, required: true },
  data: { type: String, required: true },
}, { timestamps: true });

const restoreLogSchema = new mongoose.Schema({
  kind: { type: String, required: true },
  backupId: { type: String, default: '' },
  createdBy: { type: String, default: '' },
  summary: { type: Object, default: {} },
}, { timestamps: true });

export const Backup = mongoose.model('Backup', backupSchema);
export const BackupChunk = mongoose.model('BackupChunk', backupChunkSchema);
export const RestoreLog = mongoose.model('RestoreLog', restoreLogSchema);

export default Backup;
