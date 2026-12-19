const dotenv = require('dotenv');

dotenv.config();

module.exports = {
  appName: 'ApiLatency',
  port: Number(process.env.PORT) || 3000,
  env: process.env.NODE_ENV || 'development',
  defaults: {
    fastThresholdMs: 300,
    slowThresholdMs: 1000,
    requestTimeoutMs: 10000
  }
};
