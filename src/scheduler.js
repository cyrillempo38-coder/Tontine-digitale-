/**
 * Scheduler — automatisation des tâches quotidiennes.
 * Nécessite : npm install node-cron bullmq ioredis
 *
 * Rôle :
 *  - à l'heure limite (cutoff) de chaque groupe : verrouille les nouveaux paiements
 *  - 2h30 après le cutoff (grace period) : clôture définitivement la journée
 *    et déclenche le Payout Engine automatiquement
 *  - les tâches sont mises en file (BullMQ) pour être rejouables et traçables,
 *    plutôt que d'exécuter la logique métier directement dans le cron.
 */
const cron = require('node-cron');
const { Queue, Worker } = require('bullmq');

const connection = { host: process.env.REDIS_HOST || '127.0.0.1', port: process.env.REDIS_PORT || 6379 };

const payoutQueue = new Queue('daily-payout', { connection });
const penaltyQueue = new Queue('penalty-processing', { connection });

/** Vérifie chaque minute si un groupe atteint son heure de clôture (cutoff + grâce). */
function startCutoffWatcher(getActiveGroups) {
  cron.schedule('* * * * *', async () => {
    const now = new Date();
    const groups = await getActiveGroups(); // ex: SELECT * FROM groups WHERE status='ACTIVE'

    for (const group of groups) {
      const cutoffTotalMin = group.cutoffHour * 60 + group.cutoffMinute;
      const lockTotalMin = cutoffTotalMin + group.gracePeriodMinutes;
      const nowTotalMin = now.getHours() * 60 + now.getMinutes();

      if (nowTotalMin === cutoffTotalMin) {
        // Verrouille les paiements "à l'heure", bascule les retardataires en fenêtre de pénalité
        await penaltyQueue.add('lock-on-time-window', { groupId: group.id, day: group.currentDay });
      }
      if (nowTotalMin === lockTotalMin) {
        // Verrouillage final + déclenchement du versement automatique
        await payoutQueue.add('close-day', { groupId: group.id, day: group.currentDay }, {
          jobId: `payout-${group.id}-${group.currentDay}`, // idempotence : un seul job par jour/groupe
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
        });
      }
    }
  });
}

/** Worker qui consomme la file et exécute réellement le Payout Engine. */
function startPayoutWorker(processGroupPayout) {
  return new Worker('daily-payout', async job => {
    const { groupId, day } = job.data;
    return processGroupPayout(groupId, day); // appelle PayoutEngine.closeDay(...)
  }, { connection });
}

module.exports = { startCutoffWatcher, startPayoutWorker, payoutQueue, penaltyQueue };
