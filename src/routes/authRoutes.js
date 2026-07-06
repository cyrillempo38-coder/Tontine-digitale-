const { Router } = require('express');

function authRoutes({ authController, authLimiter }) {
  const router = Router();
  router.post('/register', authLimiter, authController.register);
  router.post('/otp/request', authLimiter, authController.requestOtp);
  router.post('/login/step1', authLimiter, authController.loginStep1);
  router.post('/login/step2', authLimiter, authController.loginStep2);
  return router;
}

module.exports = { authRoutes };
