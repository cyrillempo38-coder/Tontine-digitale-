const { LedgerEntry } = require('./models');

/**
 * Payout Engine
 * À la clôture de la journée :
 *  1. calcule le total collecté (contributions - pénalités reversées au pot ou non selon règle du groupe)
 *  2. identifie le bénéficiaire du jour selon l'ordre de rotation
 *  3. déclenche l'envoi Mobile Money vers son numéro (via l'adaptateur MoMo)
 *  4. journalise l'opération (ledger immuable) — jamais de paiement sans entrée de journal correspondante
 */
class PayoutEngine {
  constructor({ momoAdapter, ledger }) {
    this.momoAdapter = momoAdapter; // adaptateur Mobile Money (mock ou réel)
    this.ledger = ledger;           // référence au tableau/service de journal
  }

  async closeDay(group, dayContributions, now) {
    const day = group.currentDay;
    const beneficiaryId = group.beneficiaryForDay(day);
    const beneficiary = group.members.find(m => m.id === beneficiaryId);
    if (!beneficiary) throw new Error('Bénéficiaire introuvable pour ce jour.');

    // 1. Total collecté = somme des contributions effectivement payées ce jour
    const totalCollected = dayContributions.reduce((sum, c) => sum + c.amountPaid, 0);
    group.walletBalance += totalCollected;

    for (const c of dayContributions) {
      this.ledger.record(new LedgerEntry({
        type: 'CONTRIBUTION', groupId: group.id, memberId: c.memberId,
        amount: c.amountPaid, day, timestamp: now, meta: { lateness: c.lateness },
      }));
      if (c.penalty > 0) {
        group.penaltyPool += c.penalty;
        this.ledger.record(new LedgerEntry({
          type: 'PENALTY', groupId: group.id, memberId: c.memberId,
          amount: c.penalty, day, timestamp: now, meta: { lateness: c.lateness },
        }));
      }
      if (c.lateness === 'MISSED') {
        const member = group.members.find(m => m.id === c.memberId);
        if (member) member.arrears += group.dailyAmount;
        this.ledger.record(new LedgerEntry({
          type: 'ARREARS', groupId: group.id, memberId: c.memberId,
          amount: group.dailyAmount, day, timestamp: now, meta: {},
        }));
      }
    }

    // 2. Anti-double-paiement : on ne débite jamais plus que le solde disponible
    const payoutAmount = Math.min(totalCollected, group.walletBalance);
    group.walletBalance -= payoutAmount;

    // 3. Envoi automatique Mobile Money (idempotent : une seule tentative par (groupId, day))
    const momoResult = await this.momoAdapter.sendMoney({
      idempotencyKey: `${group.id}-payout-day-${day}`,
      phone: beneficiary.phone,
      provider: beneficiary.momoProvider,
      amount: payoutAmount,
    });

    beneficiary.totalReceived += payoutAmount;
    beneficiary.timesReceived += 1;

    this.ledger.record(new LedgerEntry({
      type: 'PAYOUT', groupId: group.id, memberId: beneficiary.id,
      amount: payoutAmount, day, timestamp: now,
      meta: { momoTransactionId: momoResult.transactionId, status: momoResult.status },
    }));

    group.currentDay += 1;
    if (group.currentDay > group.durationDays) group.status = 'COMPLETED';

    return { beneficiary, payoutAmount, momoResult, totalCollected };
  }
}

module.exports = { PayoutEngine };
