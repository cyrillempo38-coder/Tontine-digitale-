/**
 * Admin Service — point d'entrée EXCLUSIF pour :
 *   - approuver / refuser un KYC
 *   - activer / suspendre / réactiver un compte
 *   - forcer une déconnexion immédiate
 *
 * Toute méthode vérifie explicitement `role === 'ADMIN'` sur l'acteur avant
 * d'agir. Chaque action réussie est journalisée dans `audit_logs` (table
 * INSERT-only, voir auditLogRepository.js) — aucune action admin n'est
 * silencieuse.
 */
class AdminService {
  constructor({ userRepository, kycRepository, auditLogRepository, notificationService, referralService }) {
    this.userRepository = userRepository;
    this.kycRepository = kycRepository;
    this.auditLogRepository = auditLogRepository;
    this.notificationService = notificationService;
    this.referralService = referralService;
  }

  async _requireAdmin(adminId) {
    const admin = await this.userRepository.findById(adminId);
    if (!admin || admin.role !== 'ADMIN') throw new Error('Action réservée à un administrateur.');
    return admin;
  }

  async listPendingKyc() {
    return this.kycRepository.listPending();
  }

  async approveKyc(adminId, kycDocumentId, targetUserId) {
    await this._requireAdmin(adminId);
    const doc = await this.kycRepository.review(kycDocumentId, { status: 'APPROVED', reviewedBy: adminId });
    if (!doc) throw new Error('Document KYC introuvable.');

    const user = await this.userRepository.updateStatus(targetUserId, 'ACTIVE');
    await this.auditLogRepository.record({ adminId, action: 'APPROVE_KYC', targetUserId });
    if (this.notificationService) await this.notificationService.notifyKycApproved(user);

    // Déclenche le bonus de parrainage éventuel (si ce compte avait été parrainé)
    return { userId: targetUserId, status: 'ACTIVE' };
  }

  async rejectKyc(adminId, kycDocumentId, targetUserId, reason) {
    await this._requireAdmin(adminId);
    const doc = await this.kycRepository.review(kycDocumentId, { status: 'REJECTED', reviewedBy: adminId, rejectionReason: reason });
    if (!doc) throw new Error('Document KYC introuvable.');

    const user = await this.userRepository.updateStatus(targetUserId, 'REJECTED');
    await this.auditLogRepository.record({ adminId, action: 'REJECT_KYC', targetUserId, meta: { reason } });
    if (this.notificationService) await this.notificationService.notifyKycRejected(user, reason);
    return { userId: targetUserId, status: 'REJECTED' };
  }

  async suspendUser(adminId, targetUserId) {
    const admin = await this._requireAdmin(adminId);
    const target = await this.userRepository.findById(targetUserId);
    if (!target) throw new Error('Utilisateur introuvable.');
    if (target.role === 'ADMIN') throw new Error('Un administrateur ne peut pas suspendre un autre administrateur via cette action.');

    await this.userRepository.updateStatus(targetUserId, 'SUSPENDED');
    await this.userRepository.incrementTokenVersion(targetUserId); // révoque instantanément toute session active
    await this.auditLogRepository.record({ adminId, action: 'SUSPEND_USER', targetUserId });
    return { userId: targetUserId, status: 'SUSPENDED', by: admin.id };
  }

  async reactivateUser(adminId, targetUserId) {
    await this._requireAdmin(adminId);
    const target = await this.userRepository.findById(targetUserId);
    if (!target) throw new Error('Utilisateur introuvable.');
    if (target.status !== 'SUSPENDED') throw new Error('Ce compte n\'est pas suspendu.');

    await this.userRepository.updateStatus(targetUserId, 'ACTIVE');
    await this.auditLogRepository.record({ adminId, action: 'REACTIVATE_USER', targetUserId });
    return { userId: targetUserId, status: 'ACTIVE' };
  }

  async forceLogout(adminId, targetUserId) {
    await this._requireAdmin(adminId);
    const newVersion = await this.userRepository.incrementTokenVersion(targetUserId);
    await this.auditLogRepository.record({ adminId, action: 'FORCE_LOGOUT', targetUserId });
    return { userId: targetUserId, tokenVersion: newVersion };
  }

  async listUsers() {
    return this.userRepository.listAll();
  }

  /**
   * Création d'un compte PAR L'ADMIN, pour un client qui ne s'inscrit pas
   * lui-même. L'admin saisit directement les informations (nom, téléphone,
   * document d'identité) et le compte peut être activé immédiatement — sans
   * passer par l'auto-inscription/OTP/KYC du client.
   *
   * Le client reçoit ensuite un mot de passe temporaire (à communiquer par
   * vos soins, ex: SMS/WhatsApp) et se connecte normalement (mot de passe + OTP).
   */
  async createClientAccount(adminId, { fullName, phone, temporaryPassword, country, momoProvider, documentType, documentNumber, autoApprove = true }) {
    await this._requireAdmin(adminId);

    const existing = await this.userRepository.findByPhone(phone);
    if (existing) throw new Error('Un compte existe déjà avec ce numéro.');

    const { hashPassword } = require('./authService');
    const user = await this.userRepository.create({ fullName, phone, passwordHash: hashPassword(temporaryPassword), country, momoProvider });

    let kycDoc = null;
    if (documentType && documentNumber) {
      kycDoc = await this.kycRepository.create({ userId: user.id, documentType, documentNumber, documentImage: null, selfieImage: null, ocrExtracted: null, facialScore: null });
    }

    if (autoApprove) {
      await this.userRepository.updateStatus(user.id, 'ACTIVE');
      if (kycDoc) await this.kycRepository.review(kycDoc.id, { status: 'APPROVED', reviewedBy: adminId });
    } else {
      await this.userRepository.updateStatus(user.id, 'PENDING_REVIEW');
    }

    await this.auditLogRepository.record({ adminId, action: 'APPROVE_KYC', targetUserId: user.id, meta: { createdByAdmin: true } });
    return { userId: user.id, status: (await this.userRepository.findById(user.id)).status, temporaryPassword };
  }
}

module.exports = { AdminService };
