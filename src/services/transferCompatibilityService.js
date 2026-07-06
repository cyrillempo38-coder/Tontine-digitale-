/**
 * Transfer Compatibility Service
 * -----------------------------------------------------------------
 * Détermine le niveau de frais d'un transfert Mobile Money entre deux
 * personnes, selon la règle métier demandée :
 *
 *   - Même opérateur (MTN->MTN, Moov->Moov...) ET même devise
 *       -> transfert "on-net", frais quasi nuls
 *   - Opérateur différent MAIS même devise (ex: MTN Ghana -> AirtelTigo Ghana)
 *       -> transfert "off-net", frais modérés
 *   - Devise différente (ex: GHS -> XOF)
 *       -> conversion de change nécessaire, frais plus élevés + validation
 *          manuelle recommandée au-delà d'un certain montant
 *
 * Ce service est un calcul PUR (aucun accès réseau/DB) : facile à tester et
 * à réutiliser aussi bien dans paymentService (retraits) que dans
 * payoutEngine (versement du pot de la tontine au bénéficiaire).
 */

const FEE_TIERS = {
  SAME_NETWORK: { code: 'SAME_NETWORK', label: 'Même réseau, même pays', feePercent: 0.5 },
  CROSS_NETWORK: { code: 'CROSS_NETWORK', label: 'Réseaux différents, même devise', feePercent: 1.5 },
  CROSS_CURRENCY: { code: 'CROSS_CURRENCY', label: 'Devises différentes (conversion requise)', feePercent: 3.5 },
};

/**
 * @param {{provider: string, currency: string, country: string}} sender
 * @param {{provider: string, currency: string, country: string}} receiver
 * @param {number} amount
 */
function evaluateTransfer(sender, receiver, amount) {
  const sameCurrency = sender.currency === receiver.currency;
  const sameProvider = sender.provider?.toUpperCase() === receiver.provider?.toUpperCase();

  let tier;
  if (!sameCurrency) {
    tier = FEE_TIERS.CROSS_CURRENCY;
  } else if (sameProvider) {
    tier = FEE_TIERS.SAME_NETWORK;
  } else {
    tier = FEE_TIERS.CROSS_NETWORK;
  }

  const fee = Math.round((amount * tier.feePercent) / 100 * 100) / 100;
  const requiresConversion = !sameCurrency;
  // Les transferts avec conversion de change et un montant élevé passent en
  // validation manuelle, comme pour l'anti-fraude (voir aiFraudService.js)
  const requiresManualReview = requiresConversion && amount > 1000;

  return {
    tier: tier.code,
    label: tier.label,
    feePercent: tier.feePercent,
    feeAmount: fee,
    netAmount: Math.round((amount - fee) * 100) / 100,
    requiresConversion,
    requiresManualReview,
    sourceCurrency: sender.currency,
    targetCurrency: receiver.currency,
  };
}

module.exports = { evaluateTransfer, FEE_TIERS };
