const app = require('./app');
const connectDB = require('./config/db');
const startMonitor = require('./jobs/monitor.job');

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server on port ${PORT}`));
    startMonitor();
  })
  .catch((err) => {
    console.error('DB connection failed:', err.message);
    process.exit(1);
  });