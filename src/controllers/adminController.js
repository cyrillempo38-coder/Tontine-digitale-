/** Admin Controller — toutes les routes réservées à requireAdmin. */
function createAdminController({ adminService, analyticsService }) {
  return {
    async listPendingKyc(req, res, next) {
      try { res.json(await adminService.listPendingKyc()); } catch (err) { next(err); }
    },
    async approveKyc(req, res, next) {
      try {
        const { kycDocumentId, targetUserId } = req.body;
        res.json(await adminService.approveKyc(req.user.sub, kycDocumentId, targetUserId));
      } catch (err) { next(err); }
    },
    async rejectKyc(req, res, next) {
      try {
        const { kycDocumentId, targetUserId, reason } = req.body;
        res.json(await adminService.rejectKyc(req.user.sub, kycDocumentId, targetUserId, reason));
      } catch (err) { next(err); }
    },
    async suspendUser(req, res, next) {
      try { res.json(await adminService.suspendUser(req.user.sub, req.params.userId)); } catch (err) { next(err); }
    },
    async reactivateUser(req, res, next) {
      try { res.json(await adminService.reactivateUser(req.user.sub, req.params.userId)); } catch (err) { next(err); }
    },
    async forceLogout(req, res, next) {
      try { res.json(await adminService.forceLogout(req.user.sub, req.params.userId)); } catch (err) { next(err); }
    },
    async listUsers(req, res, next) {
      try { res.json(await adminService.listUsers()); } catch (err) { next(err); }
    },
    async createClient(req, res, next) {
      try {
        const { fullName, phone, temporaryPassword, country, momoProvider, documentType, documentNumber, autoApprove } = req.body;
        res.status(201).json(await adminService.createClientAccount(req.user.sub, { fullName, phone, temporaryPassword, country, momoProvider, documentType, documentNumber, autoApprove }));
      } catch (err) { next(err); }
    },
    async dashboardStats(req, res, next) {
      try { res.json(await analyticsService.dashboardStats()); } catch (err) { next(err); }
    },
  };
}

module.exports = { createAdminController };
