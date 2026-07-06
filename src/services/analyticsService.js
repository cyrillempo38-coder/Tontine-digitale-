/**
 * Analytics Service — statistiques agrégées pour le tableau de bord admin.
 * Implémentation simple sur des collections en mémoire ; en prod, remplacer
 * par des requêtes SQL agrégées (COUNT/SUM/GROUP BY) sur PostgreSQL.
 */
class AnalyticsService {
  constructor({ userRepository, walletTransactions = [], groups = [] }) {
    this.userRepository = userRepository;
    this.walletTransactions = walletTransactions; // référence partagée, alimentée par paymentService
    this.groups = groups;
  }

  async dashboardStats() {
    const users = await this.userRepository.listAll();
    const activeUsers = users.filter(u => u.status === 'ACTIVE').length;
    const pendingKyc = users.filter(u => u.status === 'PENDING_REVIEW').length;
    const suspended = users.filter(u => u.status === 'SUSPENDED').length;

    const totalDeposits = this.walletTransactions.filter(t => t.type === 'DEPOSIT' && t.status === 'SUCCESS').reduce((s, t) => s + t.amount, 0);
    const totalWithdrawals = this.walletTransactions.filter(t => t.type === 'WITHDRAWAL' && t.status === 'SUCCESS').reduce((s, t) => s + t.amount, 0);

    return {
      users: { total: users.length, active: activeUsers, pendingKyc, suspended },
      transactions: { totalDeposits, totalWithdrawals, count: this.walletTransactions.length },
      groups: { total: this.groups.length, active: this.groups.filter(g => g.status === 'ACTIVE').length },
    };
  }
}

module.exports = { AnalyticsService };
