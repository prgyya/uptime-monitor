const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');
const { runCheck } = require('../jobs/checker');

// Only returns services owned by the logged-in user
const findOwned = async (req, res) => {
  const service = await Service.findOne({ _id: req.params.id, user: req.user._id });
  if (!service) {
    res.status(404);
    throw new Error('Service not found');
  }
  return service;
};

exports.list = async (req, res) => {
  const services = await Service.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ services });
};

exports.create = async (req, res) => {
  const { name, url, intervalMinutes } = req.body;
  const service = await Service.create({ user: req.user._id, name, url, intervalMinutes });
  res.status(201).json({ service });
};

exports.getOne = async (req, res) => {
  res.json({ service: await findOwned(req, res) });
};

exports.update = async (req, res) => {
  const service = await findOwned(req, res);
  const { name, url, intervalMinutes } = req.body;
  service.name = name;
  service.url = url;
  if (intervalMinutes) service.intervalMinutes = intervalMinutes;
  await service.save();
  res.json({ service });
};

exports.remove = async (req, res) => {
  const service = await findOwned(req, res);
  await CheckResult.deleteMany({ service: service._id });
  await service.deleteOne();
  res.json({ message: 'Service deleted' });
};

exports.toggle = async (req, res) => {
  const service = await findOwned(req, res);
  service.isActive = !service.isActive;
  await service.save();
  res.json({ service });
};

// Runs a check right now (handy for demos and testing)
exports.checkNow = async (req, res) => {
  const service = await findOwned(req, res);
  const result = await runCheck(service);
  res.json({ result, service });
};

exports.checks = async (req, res) => {
  const service = await findOwned(req, res);
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
  const filter = { service: service._id };
  if (req.query.status === 'up') filter.isUp = true;
  if (req.query.status === 'down') filter.isUp = false;

  const [checks, total] = await Promise.all([
    CheckResult.find(filter).sort({ checkedAt: -1 }).skip((page - 1) * limit).limit(limit),
    CheckResult.countDocuments(filter),
  ]);
  res.json({ checks, total, page, pages: Math.ceil(total / limit) });
};

exports.stats = async (req, res) => {
  const service = await findOwned(req, res);
  const hours = Math.min(Math.max(parseInt(req.query.hours) || 24, 1), 720);
  const since = new Date(Date.now() - hours * 3600 * 1000);

  const [agg] = await CheckResult.aggregate([
    { $match: { service: service._id, checkedAt: { $gte: since } } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        up: { $sum: { $cond: ['$isUp', 1, 0] } },
        avgResponseTime: { $avg: '$responseTime' },
      },
    },
  ]);

  res.json({
    hours,
    totalChecks: agg ? agg.total : 0,
    uptimePercent: agg ? Math.round((agg.up / agg.total) * 10000) / 100 : null,
    avgResponseTime: agg ? Math.round(agg.avgResponseTime) : null,
  });
};