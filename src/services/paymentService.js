const crypto = require('crypto');
const { fraudDetection } = require('./aiFraudService');
const { evaluateTransfer } = require('./transferCompatibilityService');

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

  /**
   * Transfert d'argent entre DEUX utilisateurs (ex: un membre qui envoie de
   * l'argent à un autre membre). C'est ici que la règle "même réseau + même
   * devise = frais quasi nuls" s'applique — un retrait vers son PROPRE numéro
   * (méthode withdraw ci-dessus) n'en a pas besoin puisque l'expéditeur et le
   * destinataire sont la même personne.
   */
  async transferToUser({ sender, receiver, amount }) {
    const evaluation = evaluateTransfer(
      { provider: sender.momo_provider, currency: sender.currency },
      { provider: receiver.momo_provider, currency: receiver.currency },
      amount
    );

    if (evaluation.requiresManualReview) {
      const tx = {
        id: `tx-${crypto.randomUUID()}`, type: 'TRANSFER', fromUserId: sender.id, toUserId: receiver.id,
        amount, fee: evaluation.feeAmount, tier: evaluation.tier, status: 'HELD_FOR_REVIEW', createdAt: new Date().toISOString(),
      };
      this.walletRepository.recordTransaction(tx);
      return { ...tx, evaluation, message: 'Transfert avec conversion de devise mis en attente de validation manuelle.' };
    }

    const idempotencyKey = `transfer-${sender.id}-${receiver.id}-${Date.now()}`;
    const result = await this.mobileMoneyService.withdraw({ idempotencyKey, phone: receiver.phone, provider: receiver.momo_provider, amount: evaluation.netAmount });

    const tx = {
      id: `tx-${crypto.randomUUID()}`, type: 'TRANSFER', fromUserId: sender.id, toUserId: receiver.id,
      amount, fee: evaluation.feeAmount, netAmount: evaluation.netAmount, tier: evaluation.tier,
      momoTransactionId: result.transactionId, status: result.status, createdAt: new Date().toISOString(),
    };
    this.walletRepository.recordTransaction(tx);
    return { ...tx, evaluation };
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
