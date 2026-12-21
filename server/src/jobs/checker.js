const axios = require('axios');
const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const ipaddr = require('ipaddr.js');
const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');

const MAX_CONCURRENT_CHECKS = 10;
let isChecking = false;

// Resolve a hostname and reject private or reserved IP addresses.
async function validatePublicUrl(url) {
  const parsed = new URL(url);

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP and HTTPS URLs are allowed');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local')
  ) {
    throw new Error('Local addresses are not allowed');
  }

  let addresses;

  if (ipaddr.isValid(hostname)) {
    addresses = [{ address: hostname }];
  } else {
    addresses = await dns.lookup(hostname, { all: true });
  }

  if (!addresses.length) {
    throw new Error('Hostname did not resolve');
  }

  for (const item of addresses) {
    const address = ipaddr.process(item.address);

    if (address.range() !== 'unicast') {
      throw new Error('Private or reserved IP addresses are not allowed');
    }
  }

  return addresses;
}

// Check a URL using only the IP address already validated.
async function checkUrl(url) {
  const start = Date.now();
  let agent;

  try {
    const addresses = await validatePublicUrl(url);
    const parsed = new URL(url);

    const approvedAddress = addresses[0].address;
    const family = ipaddr.parse(approvedAddress).kind() === 'ipv4' ? 4 : 6;

    const lookup = (hostname, options, callback) => {
      if (options && options.all) {
        return callback(null, [{ address: approvedAddress, family }]);
      }

      callback(null, approvedAddress, family);
    };

    const agentOptions = { lookup };

    agent =
      parsed.protocol === 'https:'
        ? new https.Agent(agentOptions)
        : new http.Agent(agentOptions);

    const res = await axios.get(url, {
      timeout: 10000,
      maxRedirects: 0,
      httpAgent: agent,
      httpsAgent: agent,
      validateStatus: () => true,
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
  } finally {
    if (agent) agent.destroy();
  }
}

// Check one service, save the result, and update its current status.
async function runCheck(service) {
  const result = await checkUrl(service.url);

  await CheckResult.create({
    service: service._id,
    ...result,
  });

  service.lastStatus = result.isUp ? 'up' : 'down';
  service.lastCheckedAt = new Date();
  service.lastResponseTime = result.responseTime;

  await service.save();

  return result;
}

// Called every minute. Checks only services whose interval has elapsed.
async function runDueChecks() {
  // Prevent another scheduler run from starting while this one is active.
  if (isChecking) return;

  isChecking = true;

  try {
    const services = await Service.find({ isActive: true });
    const now = Date.now();

    const due = services.filter(
      (service) =>
        !service.lastCheckedAt ||
        now - service.lastCheckedAt.getTime() >=
          service.intervalMinutes * 60000 - 5000
    );

    // Process services in batches of at most 10.
    for (let i = 0; i < due.length; i += MAX_CONCURRENT_CHECKS) {
      const batch = due.slice(i, i + MAX_CONCURRENT_CHECKS);

      const results = await Promise.allSettled(batch.map(runCheck));

      // Log failures such as database errors.
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          console.error(
            `Check failed for service ${batch[index]._id}:`,
            result.reason
          );
        }
      });
    }
  } catch (err) {
    console.error('Monitor scheduler failed:', err);
  } finally {
    isChecking = false;
  }
}

module.exports = {
  validatePublicUrl,
  checkUrl,
  runCheck,
  runDueChecks,
};
