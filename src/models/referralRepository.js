const crypto = require('crypto');

/** Repository parrainage — table `referrals` : id, sponsor_id, referred_id, bonus, created_at. */
function createReferralRepository(pool) {
  return pool ? new PgReferralRepository(pool) : new InMemoryReferralRepository();
}

class PgReferralRepository {
  constructor(pool) { this.pool = pool; }

  async create({ sponsorId, referredId, bonus }) {
    const { rows } = await this.pool.query(
      `INSERT INTO referrals (sponsor_id, referred_id, bonus, status) VALUES ($1,$2,$3,'PENDING') RETURNING *`,
      [sponsorId, referredId, bonus]
    );
    return rows[0];
  }

  async markCredited(id) {
    const { rows } = await this.pool.query(`UPDATE referrals SET status='CREDITED' WHERE id=$1 RETURNING *`, [id]);
    return rows[0];
  }

  async listForSponsor(sponsorId) {
    const { rows } = await this.pool.query(`SELECT * FROM referrals WHERE sponsor_id=$1 ORDER BY created_at DESC`, [sponsorId]);
    return rows;
  }

  async leaderboard(limit = 20) {
    const { rows } = await this.pool.query(
      `SELECT sponsor_id, COUNT(*) AS referral_count, SUM(bonus) AS total_bonus
       FROM referrals GROUP BY sponsor_id ORDER BY total_bonus DESC LIMIT $1`, [limit]
    );
    return rows;
  }
}

class InMemoryReferralRepository {
  constructor() { this.referrals = new Map(); }

  async create({ sponsorId, referredId, bonus }) {
    const r = { id: `ref-${crypto.randomUUID()}`, sponsor_id: sponsorId, referred_id: referredId, bonus, status: 'PENDING', created_at: new Date().toISOString() };
    this.referrals.set(r.id, r);
    return r;
  }

  async markCredited(id) {
    const r = this.referrals.get(id); if (!r) return null;
    r.status = 'CREDITED'; return r;
  }

  async listForSponsor(sponsorId) { return [...this.referrals.values()].filter(r => r.sponsor_id === sponsorId); }

  async leaderboard(limit = 20) {
    const bySponsor = {};
    for (const r of this.referrals.values()) {
      bySponsor[r.sponsor_id] = bySponsor[r.sponsor_id] || { sponsor_id: r.sponsor_id, referral_count: 0, total_bonus: 0 };
      bySponsor[r.sponsor_id].referral_count += 1;
      bySponsor[r.sponsor_id].total_bonus += Number(r.bonus);
    }
    return Object.values(bySponsor).sort((a, b) => b.total_bonus - a.total_bonus).slice(0, limit);
  }
}

module.exports = { createReferralRepository };
