const { Router } = require('express');

function adminRoutes({ adminController, requireAuth, requireAdmin }) {
  const router = Router();
  router.use(requireAuth, requireAdmin); // toutes les routes ci-dessous exigent le rôle ADMIN

  router.get('/kyc/pending', adminController.listPendingKyc);
  router.post('/kyc/approve', adminController.approveKyc);
  router.post('/kyc/reject', adminController.rejectKyc);
  router.post('/users/:userId/suspend', adminController.suspendUser);
  router.post('/users/:userId/reactivate', adminController.reactivateUser);
  router.post('/users/:userId/force-logout', adminController.forceLogout);
  router.get('/users', adminController.listUsers);
  router.post('/clients', adminController.createClient);
  router.get('/dashboard', adminController.dashboardStats);
  return router;
}

module.exports = { adminRoutes };
