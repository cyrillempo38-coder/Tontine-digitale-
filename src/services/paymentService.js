const crypto = require('crypto');
const { fraudDetection } = require('./aiFraudService');

/**
 * Payment Service — dépôts et retraits Mobile Money.
 *
 * Règles de sécurité (cahier des charges §6) :
 *  - le retrait ne peut se faire que vers le numéro Mobile Money validé au KYC
 *  - OTP obligatoire avant tout retrait
 *  - les gros montants (détectés par aiFraudService) sont mis en attente de
 *    validation manuelle plutôt qu'exécutés automatiquement
 */
class PaymentService {
  constructor({ mobileMoneyService, walletRepository, userService, notificationService }) {
    this.mobileMoneyService = mobileMoneyService;
    this.walletRepository = walletRepository; // { getOrCreate(userId), credit(userId, amount), debit(userId, amount), recordTransaction(tx) }
    this.userService = userService;
    this.notificationService = notificationService;
  }

  async deposit({ userId, phone, provider, amount }) {
    const idempotencyKey = `deposit-${userId}-${Date.now()}`;
    const risk = fraudDetection({ amount });

    const result = await this.mobileMoneyService.deposit({ idempotencyKey, phone, provider, amount });

    const status = risk.reviewRequired ? 'HELD_FOR_REVIEW' : result.status;
    const tx = { id: `tx-${crypto.randomUUID()}`, userId, type: 'DEPOSIT', amount, provider, momoTransactionId: result.transactionId, idempotencyKey, risk: risk.risk, reviewRequired: risk.reviewRequired, status, createdAt: new Date().toISOString() };
    this.walletRepository.recordTransaction(tx);

    if (status === 'SUCCESS') {
      this.walletRepository.credit(userId, amount);
      if (this.notificationService) await this.notificationService.notifyPaymentReceived({ phone }, amount);
    }
    return { ...tx, fraud: risk };
  }

  /**
   * Retrait. `verifiedOtp` doit être `true` (vérifié en amont par authController
   * via un OTP de type WITHDRAWAL) et `destinationPhone` doit correspondre au
   * numéro validé au KYC — sinon le retrait est refusé.
   */
  async withdraw({ userId, phone, kycVerifiedPhone, provider, amount, verifiedOtp }) {
    if (!verifiedOtp) throw new Error('Vérification OTP requise avant tout retrait.');
    if (phone !== kycVerifiedPhone) throw new Error('Le retrait doit se faire vers le numéro Mobile Money validé lors du KYC.');

    const balance = this.walletRepository.getBalance(userId);
    if (balance < amount) throw new Error('Solde insuffisant.');

    const idempotencyKey = `withdraw-${userId}-${Date.now()}`;
    const risk = fraudDetection({ amount });

    if (risk.reviewRequired) {
      const tx = { id: `tx-${crypto.randomUUID()}`, userId, type: 'WITHDRAWAL', amount, provider, idempotencyKey, risk: risk.risk, reviewRequired: true, status: 'HELD_FOR_REVIEW', createdAt: new Date().toISOString() };
      this.walletRepository.recordTransaction(tx);
      return { ...tx, fraud: risk, message: 'Retrait mis en attente de validation manuelle (montant élevé).' };
    }

    this.walletRepository.debit(userId, amount); // débit immédiat, remboursé si l'envoi échoue
    const result = await this.mobileMoneyService.withdraw({ idempotencyKey, phone, provider, amount });

    if (result.status !== 'SUCCESS') {
      this.walletRepository.credit(userId, amount); // remboursement automatique en cas d'échec MoMo
    }

    const tx = { id: `tx-${crypto.randomUUID()}`, userId, type: 'WITHDRAWAL', amount, provider, momoTransactionId: result.transactionId, idempotencyKey, risk: risk.risk, reviewRequired: false, status: result.status, createdAt: new Date().toISOString() };
    this.walletRepository.recordTransaction(tx);
    return { ...tx, fraud: risk };
  }
}

/** Repository de portefeuille en mémoire (à remplacer par les tables wallets/wallet_transactions en prod). */
class InMemoryWalletRepository {
  constructor() { this.balances = new Map(); this.transactions = []; }
  getOrCreate(userId) { if (!this.balances.has(userId)) this.balances.set(userId, 0); return this.balances.get(userId); }
  getBalance(userId) { return this.balances.get(userId) || 0; }
  credit(userId, amount) { this.getOrCreate(userId); this.balances.set(userId, this.balances.get(userId) + amount); }
  debit(userId, amount) { this.getOrCreate(userId); this.balances.set(userId, this.balances.get(userId) - amount); }
  recordTransaction(tx) { this.transactions.push(tx); }
}

module.exports = { PaymentService, InMemoryWalletRepository };
