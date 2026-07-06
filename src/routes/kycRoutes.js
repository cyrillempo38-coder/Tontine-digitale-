const { Router } = require('express');

function kycRoutes({ kycController, requireAuth }) {
  const router = Router();
  router.post('/submit', requireAuth, kycController.submit);
  router.get('/status', requireAuth, kycController.status);
  return router;
}

module.exports = { kycRoutes };
