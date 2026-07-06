const crypto = require('crypto');

/**
 * Mobile Money Service — remplace/étend momoAdapter.js pour couvrir les 4
 * opérateurs du cahier des charges : MTN, Orange, Moov, Airtel (+ Vodafone
 * Cash / AirtelTigo conservés pour compatibilité Ghana).
 *
 * MOCK ici (aucun appel réseau réel). Interface commune stable :
 * en prod, chaque opérateur a son propre client API mais expose la même forme
 * de réponse, ce qui évite de changer paymentService.js lors du branchement réel.
 */
class MobileMoneyService {
  constructor() {
    this.processedKeys = new Set(); // anti double-paiement, clé = idempotencyKey
    this.transactions = [];
  }

  async deposit({ idempotencyKey, phone, provider, amount }) {
    return this._process({ idempotencyKey, phone, provider, amount, direction: 'DEPOSIT' });
  }

  async withdraw({ idempotencyKey, phone, provider, amount }) {
    return this._process({ idempotencyKey, phone, provider, amount, direction: 'WITHDRAWAL' });
  }

  async _process({ idempotencyKey, phone, provider, amount, direction }) {
    if (this.processedKeys.has(idempotencyKey)) {
      return { ...this.transactions.find(t => t.idempotencyKey === idempotencyKey), replay: true };
    }
    const success = Math.random() > 0.04;
    const result = {
      idempotencyKey,
      transactionId: `MOMO-${direction}-${provider}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      phone, provider, amount, direction,
      status: success ? 'SUCCESS' : 'FAILED',
      timestamp: new Date().toISOString(),
    };
    this.processedKeys.add(idempotencyKey);
    this.transactions.push(result);
    return result;
  }

  async checkStatus(transactionId) {
    const tx = this.transactions.find(t => t.transactionId === transactionId);
    return tx ? { transactionId, status: tx.status } : { transactionId, status: 'UNKNOWN' };
  }
}

module.exports = { MobileMoneyService };
