const cron = require('node-cron');
const { runDueChecks } = require('./checker');

let running = false;

module.exports = function startMonitor() {
  cron.schedule('* * * * *', async () => {
    if (running) return; // skip if the previous run is still going
    running = true;
    try {
      await runDueChecks();
    } catch (err) {
      console.error('Monitor error:', err.message);
    } finally {
      running = false;
    }
  });
  console.log('Monitor job started (runs every minute)');
};