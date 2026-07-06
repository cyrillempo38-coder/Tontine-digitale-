const { Router } = require('express');

function userRoutes({ userController, requireAuth }) {
  const router = Router();
  router.get('/me', requireAuth, userController.me);
  router.put('/me/language', requireAuth, userController.updateLanguage);
  router.get('/wallet', requireAuth, userController.wallet);
  return router;
}

module.exports = { userRoutes };
