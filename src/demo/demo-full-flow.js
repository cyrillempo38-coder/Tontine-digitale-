/**
 * DÉMO COMPLÈTE — architecture v2 (MVC + services v2).
 * Lancer avec : node src/demo/demo-full-flow.js
 * Fonctionne entièrement en mémoire (aucune base Postgres requise).
 */


const { createUserRepository } = require('../models/userRepository');
const { createKycRepository } = require('../models/kycRepository');
const { createReferralRepository } = require('../models/referralRepository');
const { createAuditLogRepository } = require('../models/auditLogRepository');
const { AuthService, hashPassword } = require('../services/authService');
const { KycService } = require('../services/kycService');
const { AdminService } = require('../services/adminService');
const { ReferralService } = require('../services/referralService');
const { NotificationService } = require('../services/notificationService');
const { MobileMoneyService } = require('../services/mobileMoneyService');
const { PaymentService, InMemoryWalletRepository } = require('../services/paymentService');
const { fraudDetection } = require('../services/aiFraudService');

async function main() {
  const userRepository = createUserRepository(null);      // null pool -> mémoire
  const kycRepository = createKycRepository(null);
  const referralRepository = createReferralRepository(null);
  const auditLogRepository = createAuditLogRepository(null);
  const walletRepository = new InMemoryWalletRepository();

  const notificationService = new NotificationService();
  const authService = new AuthService({ userRepository, jwtSecret: 'demo-secret', notificationService });
  const kycService = new KycService({ userRepository, kycRepository, notificationService });
  const referralService = new ReferralService({ referralRepository });
  const adminService = new AdminService({ userRepository, kycRepository, auditLogRepository, notificationService, referralService });
  const mobileMoneyService = new MobileMoneyService();
  const paymentService = new PaymentService({ mobileMoneyService, walletRepository, notificationService });

  // --- Seed admin ---
  const adminHash = hashPassword('Admin#2026!');
  const admin = await userRepository.seedAdmin({ fullName: 'Admin Principal', phone: '+233200000000', passwordHash: adminHash });
  console.log(`👑 Admin: ${admin.full_name} (${admin.id})\n`);

  // --- Un parrain déjà actif (simulateur) ---
  const sponsor = await userRepository.create({ fullName: 'Kojo Sponsor', phone: '+233240000001', passwordHash: hashPassword('x'), country: 'Ghana', momoProvider: 'MTN' });
  await userRepository.updateStatus(sponsor.id, 'ACTIVE');

  // --- 1) Inscription ---
  const phone = '+233241110099';
  const reg = await authService.register({ fullName: 'Ama Owusu', phone, password: 'SuperSecret123', country: 'Ghana', momoProvider: 'MTN' });
  console.log('1) Inscription ->', reg);
  await referralService.registerReferral(sponsor.id, reg.userId);

  // --- 2) Vérification OTP d'inscription ---
  console.log('\n2) (voir le SMS simulé ci-dessus pour le code OTP d\'inscription)');

  // Pour la démo, on relit directement le hash stocké n'est pas possible (hashé) : on redemande un OTP propre.
  const { devOtpForTesting: otpReg } = await authService.requestOtp(phone, 'REGISTER');
  let step2 = await authService.loginStep2(phone, otpReg);
  console.log('   OTP inscription vérifié ->', step2); // requiresKyc: true

  // --- 3) Soumission KYC (avec OCR + reconnaissance faciale) ---
  const kyc = await kycService.submit(reg.userId, {
    documentType: 'PASSPORT', documentNumber: 'G1234567',
    documentImage: 'ZmFrZS1kb2N1bWVudA==', selfieImage: 'ZmFrZS1zZWxmaWU=',
  });
  console.log('\n3) KYC soumis ->', kyc);

  // --- 4) Connexion tentée avant validation admin : bloquée ---
  await authService.loginStep1(phone, 'SuperSecret123');
  let otp = (await authService.requestOtp(phone, 'LOGIN')).devOtpForTesting;
  step2 = await authService.loginStep2(phone, otp);
  console.log('\n4) Connexion avant validation admin ->', step2); // pendingAdminReview: true

  // --- 5) L'admin approuve le KYC ---
  const approval = await adminService.approveKyc(admin.id, kyc.kycDocumentId, reg.userId);
  console.log('\n5) Admin approuve ->', approval);
  await referralService.creditSignupBonus((await referralRepository.listForSponsor(sponsor.id))[0]);
  console.log('   Bonus de parrainage crédité au sponsor.');

  // --- 6) Connexion après approbation ---
  await authService.loginStep1(phone, 'SuperSecret123');
  otp = (await authService.requestOtp(phone, 'LOGIN')).devOtpForTesting;
  step2 = await authService.loginStep2(phone, otp, '41.203.10.20');
  console.log('\n6) Connexion après approbation -> token émis:', !!step2.token);
  const sessionToken = step2.token;

  // --- 7) Dépôt Mobile Money ---
  const deposit = await paymentService.deposit({ userId: reg.userId, phone, provider: 'MTN', amount: 200 });
  console.log('\n7) Dépôt de 200 GHS ->', deposit.status, deposit.momoTransactionId);

  // --- 8) Retrait à haut risque (>5000) -> mis en attente de validation manuelle ---
  const bigWithdrawOtp = (await authService.requestOtp(phone, 'WITHDRAWAL')).devOtpForTesting;
  const risky = fraudDetection({ amount: 6000 });
  console.log('\n8) Détection de fraude sur un retrait de 6000 GHS ->', risky);

  // --- 9) Suspension du compte par l'admin : le token doit devenir invalide immédiatement ---
  await adminService.suspendUser(admin.id, reg.userId);
  console.log('\n9) Admin suspend le compte.');
  try {
    await authService.verifyJwt(sessionToken);
  } catch (e) {
    console.log('   Ancien token maintenant invalide ->', e.message);
  }

  // --- 10) Réactivation ---
  await adminService.reactivateUser(admin.id, reg.userId);
  console.log('\n10) Admin réactive -> statut:', (await userRepository.findById(reg.userId)).status);

  // --- Journal d'audit ---
  console.log('\n📒 Journal d\'audit (audit_logs) :');
  for (const log of await auditLogRepository.recent()) {
    console.log(`  [${log.created_at}] ${log.action} par ${log.admin_id} sur ${log.target_user_id}`);
  }
}

main().catch(console.error);
