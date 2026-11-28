import mongoose from 'mongoose';

const entrySchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  phone: { type: String, default: '' },
  city: { type: String, default: '' },
  days: { type: [Number], default: [] },
}, { _id: false });

const committeeSessionSchema = new mongoose.Schema({
  name: { type: String, required: true },
  days: { type: [Number], default: [] },
  plannedCount: { type: Number, default: 0 },
  kind: { type: String, enum: ['days', 'custom'], default: 'days' },
  entries: { type: [entrySchema], default: [] },
}, { timestamps: true, toJSON: { virtuals: true } });

committeeSessionSchema.virtual('id').get(function () {
  return this._id.toString();
});

committeeSessionSchema.index({ createdAt: -1 });

export default mongoose.model('CommitteeSession', committeeSessionSchema);
