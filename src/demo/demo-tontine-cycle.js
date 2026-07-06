/**
 * DÉMO EXÉCUTABLE — simule un cycle complet de tontine sur 3 jours.
 * Lancer avec :  node backend/src/demo.js
 * Aucune dépendance externe requise (Node.js seul suffit).
 */
const { Member, Group } = require('../core/models');
const { PenaltyEngine } = require('../core/penaltyEngine');
const { PayoutEngine } = require('../core/payoutEngine');
const { LedgerService } = require('../core/ledgerService');
const { getMomoAdapter } = require('../core/momoAdapter');

async function main() {
  const ledger = new LedgerService();
  const penaltyEngine = new PenaltyEngine({ type: 'PERCENTAGE', value: 5 });
  const momoAdapter = getMomoAdapter('MTN');
  const payoutEngine = new PayoutEngine({ momoAdapter, ledger });

  const group = new Group({
    id: 'grp-001',
    name: 'Tontine Marché Kaneshie',
    dailyAmount: 20, // GHS
    participantCount: 3,
    durationDays: 3,
    cutoffHour: 18,
    cutoffMinute: 0,
    rotationMode: 'FIXED',
  });

  group.addMember(new Member({ id: 'm1', name: 'Ama', phone: '+233241110001', momoProvider: 'MTN' }));
  group.addMember(new Member({ id: 'm2', name: 'Kojo', phone: '+233241110002', momoProvider: 'VODAFONE' }));
  group.addMember(new Member({ id: 'm3', name: 'Efua', phone: '+233241110003', momoProvider: 'AIRTELTIGO' }));

  group.start();
  console.log(`✅ Tontine démarrée : ${group.name}`);
  console.log(`   Ordre de rotation : ${group.rotationOrder.join(' -> ')}\n`);

  // Simule 3 journées avec des comportements de paiement variés
  const scenarios = [
    [{ id: 'm1', hour: 15, min: 0 }, { id: 'm2', hour: 18, min: 30 }, { id: 'm3', hour: 17, min: 0 }],
    [{ id: 'm1', hour: 12, min: 0 }, { id: 'm2', hour: 12, min: 0 }, { id: 'm3', hour: 21, min: 0 }], // Efua trop tard -> manqué
    [{ id: 'm1', hour: 9, min: 0 }, { id: 'm2', hour: 9, min: 0 }, { id: 'm3', hour: 9, min: 0 }],
  ];

  for (const dayScenario of scenarios) {
    const day = group.currentDay;
    const cutoff = { hour: group.cutoffHour, minute: group.cutoffMinute };
    const dayContributions = [];

    for (const s of dayScenario) {
      const paidAt = { hour: s.hour, minute: s.min };
      const lateness = PenaltyEngine.classify(paidAt, cutoff, group.gracePeriodMinutes);
      const penalty = penaltyEngine.computePenalty(group.dailyAmount, lateness);
      const amountPaid = lateness === 'MISSED' ? 0 : group.dailyAmount;

      if (lateness !== 'MISSED') {
        await momoAdapter.collectMoney({
          idempotencyKey: `${group.id}-day${day}-${s.id}`,
          phone: group.members.find(m => m.id === s.id).phone,
          provider: group.members.find(m => m.id === s.id).momoProvider,
          amount: amountPaid,
        });
      }

      dayContributions.push({ memberId: s.id, amountPaid, penalty, lateness });
      console.log(`Jour ${day} — ${s.id} a payé à ${s.hour}h${s.min.toString().padStart(2, '0')} -> ${lateness}${penalty ? ` (pénalité: ${penalty} GHS)` : ''}`);
    }

    const result = await payoutEngine.closeDay(group, dayContributions, new Date().toISOString());
    console.log(`   💰 Pot du jour: ${result.totalCollected} GHS -> versé à ${result.beneficiary.name} (${result.momoResult.status}, tx=${result.momoResult.transactionId})\n`);
  }

  console.log('📒 Journal d\'audit complet (immuable) :');
  for (const e of ledger.entries) {
    console.log(`  [Jour ${e.day}] ${e.type.padEnd(12)} ${e.memberId || '-'} : ${e.amount} GHS`);
  }

  console.log('\n📊 Résumé des membres :');
  for (const m of group.members) {
    console.log(`  ${m.name}: cotisé=${dayScenarioTotal(ledger, m.id)} GHS | reçu=${m.totalReceived} GHS | fois bénéficiaire=${m.timesReceived} | arriérés=${m.arrears} GHS`);
  }

  console.log(`\nStatut final du groupe : ${group.status}`);
}

function dayScenarioTotal(ledger, memberId) {
  return ledger.entries
    .filter(e => e.type === 'CONTRIBUTION' && e.memberId === memberId)
    .reduce((sum, e) => sum + e.amount, 0);
}

main().catch(err => {
  console.error('Erreur:', err);
  process.exit(1);
});
