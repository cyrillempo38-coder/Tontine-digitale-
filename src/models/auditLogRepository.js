const crypto = require('crypto');

/**
 * Repository du journal d'audit — table `audit_logs` : id, admin_id, action, target_user_id, created_at.
 * INSERT-only : aucune méthode de mise à jour ou de suppression n'est exposée,
 * volontairement, pour garantir l'immutabilité du journal.
 */
function createAuditLogRepository(pool) {
  return pool ? new PgAuditLogRepository(pool) : new InMemoryAuditLogRepository();
}

const VALID_ACTIONS = ['APPROVE_KYC', 'REJECT_KYC', 'SUSPEND_USER', 'REACTIVATE_USER', 'FORCE_LOGOUT', 'UPDATE_SETTINGS', 'CLOSE_ACCOUNT'];

class PgAuditLogRepository {
  constructor(pool) { this.pool = pool; }

  async record({ adminId, action, targetUserId, meta }) {
    if (!VALID_ACTIONS.includes(action)) throw new Error(`Action d'audit invalide: ${action}`);
    const { rows } = await this.pool.query(
      `INSERT INTO audit_logs (admin_id, action, target_user_id, meta) VALUES ($1,$2,$3,$4) RETURNING *`,
      [adminId, action, targetUserId, meta || {}]
    );
    return rows[0];
  }

  async forTargetUser(targetUserId) {
    const { rows } = await this.pool.query(`SELECT * FROM audit_logs WHERE target_user_id=$1 ORDER BY created_at DESC`, [targetUserId]);
    return rows;
  }

  async recent(limit = 100) {
    const { rows } = await this.pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`, [limit]);
    return rows;
  }
}

class InMemoryAuditLogRepository {
  constructor() { this.logs = []; }

  async record({ adminId, action, targetUserId, meta }) {
    if (!VALID_ACTIONS.includes(action)) throw new Error(`Action d'audit invalide: ${action}`);
    const entry = Object.freeze({ id: `log-${crypto.randomUUID()}`, admin_id: adminId, action, target_user_id: targetUserId, meta: meta || {}, created_at: new Date().toISOString() });
    this.logs.push(entry);
    return entry;
  }

  async forTargetUser(targetUserId) { return this.logs.filter(l => l.target_user_id === targetUserId); }
  async recent(limit = 100) { return this.logs.slice(-limit).reverse(); }
}

module.exports = { createAuditLogRepository, VALID_ACTIONS };
