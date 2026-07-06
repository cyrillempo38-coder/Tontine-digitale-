/**
 * Penalty Engine
 * Calcule les pénalités de retard selon la règle :
 *  - avant l'heure limite  -> aucune pénalité
 *  - entre heure limite et heure limite + délai de grâce (2h30) -> pénalité (% ou montant fixe)
 *  - après le délai de grâce -> paiement verrouillé pour la journée (considéré manqué + pénalité majorée)
 */

const PENALTY_TYPE = {
  PERCENTAGE: 'PERCENTAGE',
  FIXED: 'FIXED',
};

class PenaltyEngine {
  constructor({ type = PENALTY_TYPE.PERCENTAGE, value = 5, fixedMissedPenalty = null } = {}) {
    this.type = type;       // PERCENTAGE (ex: 5 = 5%) ou FIXED (montant)
    this.value = value;
    // pénalité appliquée si le membre ne paie pas du tout avant verrouillage
    this.fixedMissedPenalty = fixedMissedPenalty;
  }

  /**
   * @param {number} dailyAmount
   * @param {'ON_TIME'|'LATE'|'MISSED'} lateness
   */
  computePenalty(dailyAmount, lateness) {
    if (lateness === 'ON_TIME') return 0;

    if (lateness === 'LATE') {
      return this.type === PENALTY_TYPE.PERCENTAGE
        ? Math.round((dailyAmount * this.value) / 100)
        : this.value;
    }

    if (lateness === 'MISSED') {
      return this.fixedMissedPenalty ?? Math.round(dailyAmount * ((this.value * 2) / 100));
    }

    return 0;
  }

  /**
   * Détermine le statut de retard à partir de l'heure de paiement.
   * @param {{hour:number, minute:number}} paidAt heure virtuelle du paiement
   * @param {{hour:number, minute:number}} cutoff heure limite du groupe
   * @param {number} graceMinutes délai de grâce (défaut 150 = 2h30)
   */
  static classify(paidAt, cutoff, graceMinutes = 150) {
    const toMinutes = t => t.hour * 60 + t.minute;
    const paid = toMinutes(paidAt);
    const limit = toMinutes(cutoff);
    const lockTime = limit + graceMinutes;

    if (paid <= limit) return 'ON_TIME';
    if (paid <= lockTime) return 'LATE';
    return 'MISSED'; // verrouillé, ne devrait plus être payable
  }
}

module.exports = { PenaltyEngine, PENALTY_TYPE };
