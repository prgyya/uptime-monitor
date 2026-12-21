const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true },
    intervalMinutes: { type: Number, enum: [1, 5, 10, 15, 30, 60], default: 5 },
    isActive: { type: Boolean, default: true },
    lastStatus: { type: String, enum: ['up', 'down', 'unknown'], default: 'unknown' },
    lastCheckedAt: { type: Date },
    lastResponseTime: { type: Number },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);