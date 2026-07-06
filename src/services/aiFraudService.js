/**
 * AI Fraud Service — détection heuristique de transactions à risque.
 * Version de base (règles simples), conforme au cahier des charges.
 * En production : remplacer/compléter par un vrai modèle de scoring de risque
 * (features : vélocité des transactions, device fingerprint, géolocalisation,
 * historique de retards de paiement, âge du compte...).
 */
function fraudDetection(transaction) {
  const amount = Number(transaction?.amount || 0);

  if (amount > 5000) {
    return { risk: 'HIGH', reviewRequired: true, reason: 'Montant supérieur au seuil de 5000.' };
  }
  if (amount > 1500) {
    return { risk: 'MEDIUM', reviewRequired: false, reason: 'Montant modéré, sous surveillance.' };
  }
  return { risk: 'LOW', reviewRequired: false, reason: 'Transaction dans les seuils normaux.' };
}

/** Détection de comptes multiples liés au même appareil/numéro (placeholder). */
function detectMultipleAccounts(existingUsersForDevice = []) {
  if (existingUsersForDevice.length > 1) {
    return { flagged: true, reason: `${existingUsersForDevice.length} comptes détectés sur le même appareil.` };
  }
  return { flagged: false };
}

module.exports = { fraudDetection, detectMultipleAccounts };
