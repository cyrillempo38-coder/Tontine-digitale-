/**
 * app.js — composition root : instancie les repositories, services et
 * contrôleurs, puis assemble les routes Express. Sépare la construction de
 * l'app (testable) du démarrage du serveur (server.js).
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { pool } = require('./config/db');
const { createUserRepository } = require('./models/userRepository');
const { createKycRepository } = require('./models/kycRepository');
const { createReferralRepository } = require('./models/referralRepository');
const { createAuditLogRepository } = require('./models/auditLogRepository');

const { AuthService } = require('./services/authService');
const { KycService } = require('./services/kycService');
const { AdminService } = require('./services/adminService');
const { ReferralService } = require('./services/referralService');
const { NotificationService } = require('./services/notificationService');
const { AnalyticsService } = require('./services/analyticsService');
const { MobileMoneyService } = require('./services/mobileMoneyService');
const { PaymentService, InMemoryWalletRepository } = require('./services/paymentService');

const { createAuthMiddleware } = require('./middleware/authMiddleware');
const { requireAdmin } = require('./middleware/requireAdmin');
const { authLimiter } = require('./middleware/rateLimiter');
const { errorHandler } = require('./middleware/errorHandler');

const { createAuthController } = require('./controllers/authController');
const { createUserController } = require('./controllers/userController');
const { createKycController } = require('./controllers/kycController');
const { createPaymentController } = require('./controllers/paymentController');
const { createAdminController } = require('./controllers/adminController');

const { authRoutes } = require('./routes/authRoutes');
const { userRoutes } = require('./routes/userRoutes');
const { kycRoutes } = require('./routes/kycRoutes');
const { paymentRoutes } = require('./routes/paymentRoutes');
const { adminRoutes } = require('./routes/adminRoutes');

function buildApp() {
  // ---------- Repositories (Postgres si DATABASE_URL défini, sinon mémoire) ----------
  const userRepository = createUserRepository(pool);
  const kycRepository = createKycRepository(pool);
  const referralRepository = createReferralRepository(pool);
  const auditLogRepository = createAuditLogRepository(pool);
  const walletRepository = new InMemoryWalletRepository(); // remplacer par tables wallets/wallet_transactions en prod

  // ---------- Services ----------
  const notificationService = new NotificationService();
  const authService = new AuthService({ userRepository, jwtSecret: process.env.JWT_SECRET || 'CHANGE_ME_IN_PROD', notificationService });
  const kycService = new KycService({ userRepository, kycRepository, notificationService });
  const referralService = new ReferralService({ referralRepository });
  const adminService = new AdminService({ userRepository, kycRepository, auditLogRepository, notificationService, referralService });
  const mobileMoneyService = new MobileMoneyService();
  const paymentService = new PaymentService({ mobileMoneyService, walletRepository, notificationService });
  const analyticsService = new AnalyticsService({ userRepository, walletTransactions: walletRepository.transactions, groups: [] });

  // ---------- Middleware ----------
  const requireAuth = createAuthMiddleware(authService);

  // ---------- Contrôleurs ----------
  const authController = createAuthController({ authService, referralService });
  const userController = createUserController({ userRepository, walletRepository });
  const kycController = createKycController({ kycService });
  const paymentController = createPaymentController({ paymentService, userRepository, authService });
  const adminController = createAdminController({ adminService, analyticsService });

  // ---------- App Express ----------
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '8mb' })); // KYC : images en base64

  app.use('/api/auth', authRoutes({ authController, authLimiter }));
  app.use('/api/users', userRoutes({ userController, requireAuth }));
  app.use('/api/kyc', kycRoutes({ kycController, requireAuth }));
  app.use('/api/payments', paymentRoutes({ paymentController, requireAuth }));
  app.use('/api/admin', adminRoutes({ adminController, requireAuth, requireAdmin }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use(errorHandler);

  // Exposé pour les tests/démos qui veulent injecter un admin de seed, etc.
  app.locals = { userRepository, kycRepository, referralRepository, auditLogRepository, authService, adminService, kycService, paymentService, referralService, analyticsService };

  return app;
}

module.exports = { buildApp };
