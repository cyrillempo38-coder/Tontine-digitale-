const rateLimit = require('express-rate-limit');

/** Anti brute-force sur les routes sensibles (login, OTP, mot de passe). */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Trop de tentatives. Réessayez plus tard.' },
});

module.exports = { authLimiter };
