/**
 * Modèles de domaine — Tontine App
 * Aucune dépendance externe : testable directement avec `node`.
 */

class Member {
  constructor({ id, name, phone, momoProvider }) {
    this.id = id;
    this.name = name;
    this.phone = phone;           // numéro Mobile Money
    this.momoProvider = momoProvider; // 'MTN' | 'VODAFONE' | 'AIRTELTIGO'
    this.status = 'ACTIVE';       // ACTIVE | SUSPENDED
    this.reliabilityScore = 100;  // réputation (0-100)
    this.totalContributed = 0;
    this.totalReceived = 0;
    this.timesReceived = 0;
    this.arrears = 0;             // dette cumulée (retards non régularisés)
  }
}

class Group {
  constructor({ id, name, dailyAmount, participantCount, durationDays, cutoffHour, cutoffMinute, rotationMode }) {
    this.id = id;
    this.name = name;
    this.dailyAmount = dailyAmount;
    this.participantCount = participantCount;
    this.durationDays = durationDays;
    this.cutoffHour = cutoffHour;       // heure limite ex 18
    this.cutoffMinute = cutoffMinute;   // ex 0
    this.gracePeriodMinutes = 150;      // 2h30 -> verrouillage définitif
    this.rotationMode = rotationMode;   // 'FIXED' | 'RANDOM'
    this.members = [];
    this.rotationOrder = [];            // liste d'ids dans l'ordre de passage
    this.currentDay = 1;
    this.status = 'PENDING';            // PENDING | ACTIVE | COMPLETED
    this.walletBalance = 0;             // solde du compte principal (wallet système)
    this.penaltyPool = 0;               // pénalités collectées
  }

  addMember(member) {
    if (this.members.length >= this.participantCount) {
      throw new Error('Le groupe est déjà complet.');
    }
    this.members.push(member);
  }

  start() {
    if (this.members.length !== this.participantCount) {
      throw new Error(`Il faut exactement ${this.participantCount} membres pour démarrer (actuellement ${this.members.length}).`);
    }
    this.rotationOrder = this.members.map(m => m.id);
    if (this.rotationMode === 'RANDOM') {
      for (let i = this.rotationOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.rotationOrder[i], this.rotationOrder[j]] = [this.rotationOrder[j], this.rotationOrder[i]];
      }
    }
    this.status = 'ACTIVE';
  }

  beneficiaryForDay(day) {
    const idx = (day - 1) % this.rotationOrder.length;
    return this.rotationOrder[idx];
  }
}

/** Représente une transaction dans le grand livre (ledger) — immuable une fois créée. */
class LedgerEntry {
  constructor({ type, groupId, memberId, amount, day, timestamp, meta }) {
    this.id = `${groupId}-${day}-${type}-${memberId || 'system'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this.type = type;           // CONTRIBUTION | PENALTY | PAYOUT | ARREARS
    this.groupId = groupId;
    this.memberId = memberId;
    this.amount = amount;
    this.day = day;
    this.timestamp = timestamp;
    this.meta = meta || {};
    Object.freeze(this); // journal immuable : aucune entrée ne peut être modifiée après coup
  }
}

module.exports = { Member, Group, LedgerEntry };
