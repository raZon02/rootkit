const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const rawClientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const clientOrigins = rawClientOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL || '',
  dbSsl: process.env.DB_SSL === 'true' || isProd,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_production',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_in_production',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  clientOrigin: clientOrigins[0] || 'http://localhost:5173',
  clientOrigins,
  cookie: {
    secure: process.env.COOKIE_SECURE === 'true' || isProd,
    sameSite: process.env.COOKIE_SAME_SITE || (isProd ? 'none' : 'lax'),
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
  },
  rateLimit: {
    authWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    authMaxRequests: Number(process.env.AUTH_RATE_LIMIT_MAX) || 30,
  },
};

function validateProductionEnv() {
  if (!env.isProd) return;

  const missingOrWeak = [];
  if (!env.databaseUrl) missingOrWeak.push('DATABASE_URL');
  if (
    !process.env.JWT_ACCESS_SECRET ||
    process.env.JWT_ACCESS_SECRET.includes('change_in_production') ||
    process.env.JWT_ACCESS_SECRET.length < 32
  ) {
    missingOrWeak.push('JWT_ACCESS_SECRET (must be >= 32 chars)');
  }
  if (
    !process.env.JWT_REFRESH_SECRET ||
    process.env.JWT_REFRESH_SECRET.includes('change_in_production') ||
    process.env.JWT_REFRESH_SECRET.length < 32
  ) {
    missingOrWeak.push('JWT_REFRESH_SECRET (must be >= 32 chars)');
  }

  if (missingOrWeak.length > 0) {
    throw new Error(
      `Invalid production environment configuration: ${missingOrWeak.join(', ')}`
    );
  }
}

module.exports = env;
module.exports.validateProductionEnv = validateProductionEnv;
