/**
 * Ledger Service — journal d'audit immuable.
 * En production : chaque entrée est aussi persistée en base (table `ledger_entries`,
 * INSERT-only, aucun UPDATE/DELETE autorisé au niveau des permissions SQL).
 */
class LedgerService {
  constructor() {
    this.entries = [];
  }

  record(entry) {
    this.entries.push(entry);
    return entry;
  }

  forGroup(groupId) {
    return this.entries.filter(e => e.groupId === groupId);
  }

  forMember(memberId) {
    return this.entries.filter(e => e.memberId === memberId);
  }
}

module.exports = { LedgerService };
