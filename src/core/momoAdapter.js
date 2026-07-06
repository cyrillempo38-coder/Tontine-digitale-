/**
 * Mobile Money Adapter
 * -----------------------------------------------------------------
 * Interface commune pour tous les fournisseurs (MTN MoMo, Vodafone Cash,
 * AirtelTigo Money). En production, chaque adaptateur appelle la vraie
 * API (collections/disbursements) avec les identifiants marchands.
 *
 * Ici : implémentation MOCK (aucun appel réseau réel) pour permettre
 * de tester tout le système de bout en bout sans compte marchand.
 *
 * IMPORTANT (sécurité) :
 *  - idempotencyKey obligatoire sur CHAQUE opération -> protection anti
 *    double paiement, même en cas de retry réseau.
 *  - Toute vérification de statut de paiement DOIT être refaite côté
 *    backend (webhook + polling), jamais faire confiance au frontend.
 */

class MockMomoAdapter {
  constructor(providerName = 'MOCK') {
    this.providerName = providerName;
    this.processedKeys = new Set(); // garde-fou anti double-paiement en mémoire
    this.transactions = [];
  }

  /** Simule la réception d'une cotisation depuis le numéro d'un membre. */
  async collectMoney({ idempotencyKey, phone, provider, amount }) {
    if (this.processedKeys.has(idempotencyKey)) {
      const existing = this.transactions.find(t => t.idempotencyKey === idempotencyKey);
      return { ...existing, replay: true };
    }
    // Simule un délai réseau + un taux de succès réaliste (95%)
    const success = Math.random() > 0.05;
    const result = {
      idempotencyKey,
      transactionId: `MOMO-${provider}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      phone,
      provider,
      amount,
      status: success ? 'SUCCESS' : 'FAILED',
      direction: 'COLLECTION',
      timestamp: new Date().toISOString(),
    };
    this.processedKeys.add(idempotencyKey);
    this.transactions.push(result);
    return result;
  }

  /** Simule l'envoi automatique de l'argent au bénéficiaire du jour. */
  async sendMoney({ idempotencyKey, phone, provider, amount }) {
    if (this.processedKeys.has(idempotencyKey)) {
      const existing = this.transactions.find(t => t.idempotencyKey === idempotencyKey);
      return { ...existing, replay: true };
    }
    const success = Math.random() > 0.02;
    const result = {
      idempotencyKey,
      transactionId: `MOMO-PAYOUT-${provider}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      phone,
      provider,
      amount,
      status: success ? 'SUCCESS' : 'FAILED',
      direction: 'DISBURSEMENT',
      timestamp: new Date().toISOString(),
    };
    this.processedKeys.add(idempotencyKey);
    this.transactions.push(result);
    return result;
  }

  /** En prod : interroge l'API du fournisseur pour confirmer le statut réel d'une transaction. */
  async checkStatus(transactionId) {
    const tx = this.transactions.find(t => t.transactionId === transactionId);
    return tx ? { transactionId, status: tx.status } : { transactionId, status: 'UNKNOWN' };
  }
}

/**
 * Factory : retourne le bon adaptateur selon le fournisseur.
 * En production, remplacer chaque mock par le vrai client API
 * (MTN MoMo Collections/Disbursements API, Vodafone Cash API, AirtelTigo API).
 */
function getMomoAdapter(provider) {
  const key = (provider || 'MOCK').toUpperCase();
  if (!getMomoAdapter._cache) getMomoAdapter._cache = {};
  if (!getMomoAdapter._cache[key]) {
    getMomoAdapter._cache[key] = new MockMomoAdapter(key);
  }
  return getMomoAdapter._cache[key];
}

module.exports = { MockMomoAdapter, getMomoAdapter };
