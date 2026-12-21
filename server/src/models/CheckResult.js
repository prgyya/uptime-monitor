const mongoose = require('mongoose');

const checkSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  isUp: { type: Boolean, required: true },
  statusCode: { type: Number },
  responseTime: { type: Number },
  error: { type: String },
  checkedAt: { type: Date, default: Date.now },
});

checkSchema.index({ service: 1, checkedAt: -1 });
// Auto-delete checks older than 30 days so the collection does not grow forever
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

module.exports = mongoose.model('CheckResult', checkSchema);