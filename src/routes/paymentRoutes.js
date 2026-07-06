const { Router } = require('express');

function paymentRoutes({ paymentController, requireAuth }) {
  const router = Router();
  router.post('/deposit', requireAuth, paymentController.deposit);
  router.post('/withdraw/otp', requireAuth, paymentController.requestWithdrawalOtp);
  router.post('/withdraw', requireAuth, paymentController.withdraw);
  router.post('/transfer', requireAuth, paymentController.transfer);
  return router;
}

module.exports = { paymentRoutes };
