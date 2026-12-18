import mongoose from 'mongoose';

const superAdminSettingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'main' },
  days: { type: [Number], default: [] },
  month: { type: Number, default: 12 },
  year: { type: Number, default: 2026 },
  times: { type: [String], default: [] },
  permissions: { type: Object, default: {} },
  // Real-time controls (Super Admin panel)
  scanEnabled: { type: Boolean, default: true },
  timeValidationEnabled: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.model('SuperAdminSettings', superAdminSettingsSchema);
