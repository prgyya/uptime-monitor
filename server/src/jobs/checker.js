const axios = require('axios');
const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');

// Pings one URL. Never throws: failures become a "down" result.
async function checkUrl(url) {
  const start = Date.now();
  try {
    const res = await axios.get(url, {
      timeout: 10000,
      maxRedirects: 5,
      validateStatus: () => true, // 404/500 come back as responses, not exceptions
    });
    return {
      isUp: res.status >= 200 && res.status < 400,
      statusCode: res.status,
      responseTime: Date.now() - start,
      error: null,
    };
  } catch (err) {
    return {
      isUp: false,
      statusCode: null,
      responseTime: Date.now() - start,
      error: err.code || err.message,
    };
  }
}

// Checks one service, saves the result, updates the service summary
async function runCheck(service) {
  const result = await checkUrl(service.url);
  await CheckResult.create({ service: service._id, ...result });
  service.lastStatus = result.isUp ? 'up' : 'down';
  service.lastCheckedAt = new Date();
  service.lastResponseTime = result.responseTime;
  await service.save();
  return result;
}

// Called every minute: checks only services whose interval has elapsed
async function runDueChecks() {
  const services = await Service.find({ isActive: true });
  const now = Date.now();
  const due = services.filter(
    (s) => !s.lastCheckedAt || now - s.lastCheckedAt.getTime() >= s.intervalMinutes * 60000 - 5000
  );
  // allSettled: one failing service never stops the others
  await Promise.allSettled(due.map(runCheck));
}

module.exports = { checkUrl, runCheck, runDueChecks };