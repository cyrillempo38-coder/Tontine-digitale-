const crypto = require('crypto');

/**
 * Repository utilisateurs — correspond exactement à la table `users` fournie :
 *   id, full_name, phone, password_hash, role, status, token_version, created_at
 * (+ champs étendus : country, momo_provider, last_login_at, last_login_ip,
 *  failed_login_attempts, locked_until, preferred_lang)
 *
 * `createUserRepository(pool)` retourne l'implémentation Postgres si un pool
 * est fourni, sinon une implémentation en mémoire (utilisée par les démos).
 */
function createUserRepository(pool) {
  if (pool) return new PgUserRepository(pool);
  return new InMemoryUserRepository();
}

class PgUserRepository {
  constructor(pool) { this.pool = pool; }

  async create({ fullName, phone, passwordHash, country, countryCode, momoProvider, currency, preferredLang = 'fr' }) {
    const { rows } = await this.pool.query(
      `INSERT INTO users (full_name, phone, password_hash, country, country_code, momo_provider, currency, preferred_lang, role, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'USER','PENDING') RETURNING *`,
      [fullName, phone, passwordHash, country, countryCode, momoProvider, currency, preferredLang]
    );
    return rows[0];
  }

  async findByPhone(phone) {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE phone = $1`, [phone]);
    return rows[0] || null;
  }

  async findById(id) {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
    return rows[0] || null;
  }

  async updateStatus(id, status) {
    const { rows } = await this.pool.query(`UPDATE users SET status = $1 WHERE id = $2 RETURNING *`, [status, id]);
    return rows[0];
  }

  async updateLanguage(id, preferredLang) {
    const { rows } = await this.pool.query(`UPDATE users SET preferred_lang = $1 WHERE id = $2 RETURNING *`, [preferredLang, id]);
    return rows[0];
  }

  async incrementTokenVersion(id) {
    const { rows } = await this.pool.query(`UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING token_version`, [id]);
    return rows[0]?.token_version;
  }

  async recordLogin(id, ip) {
    await this.pool.query(`UPDATE users SET last_login_at = NOW(), last_login_ip = $2, failed_login_attempts = 0 WHERE id = $1`, [id, ip]);
  }

  async registerFailedLogin(id) {
    const { rows } = await this.pool.query(
      `UPDATE users SET failed_login_attempts = failed_login_attempts + 1 WHERE id = $1 RETURNING failed_login_attempts`, [id]
    );
    return rows[0]?.failed_login_attempts;
  }

  async listAll() {
    const { rows } = await this.pool.query(`SELECT * FROM users ORDER BY created_at DESC`);
    return rows;
  }

  async listByStatus(status) {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE status = $1`, [status]);
    return rows;
  }
}

/** Implémentation en mémoire — utilisée automatiquement sans DATABASE_URL (démos/tests). */
class InMemoryUserRepository {
  constructor() { this.byId = new Map(); this.byPhone = new Map(); }

  async create({ fullName, phone, passwordHash, country, countryCode, momoProvider, currency, preferredLang = 'fr' }) {
    const user = {
      id: `usr-${crypto.randomUUID()}`, full_name: fullName, phone, password_hash: passwordHash,
      country, country_code: countryCode, momo_provider: momoProvider, currency, role: 'USER', status: 'PENDING',
      token_version: 0, last_login_at: null, last_login_ip: null,
      failed_login_attempts: 0, locked_until: null, preferred_lang: preferredLang,
      created_at: new Date().toISOString(),
    };
    this.byId.set(user.id, user);
    this.byPhone.set(user.phone, user);
    return user;
  }

  async findByPhone(phone) { return this.byPhone.get(phone) || null; }
  async findById(id) { return this.byId.get(id) || null; }

  async updateStatus(id, status) {
    const u = this.byId.get(id); if (!u) return null;
    u.status = status; return u;
  }

  async updateLanguage(id, preferredLang) {
    const u = this.byId.get(id); if (!u) return null;
    u.preferred_lang = preferredLang; return u;
  }

  async incrementTokenVersion(id) {
    const u = this.byId.get(id); if (!u) return null;
    u.token_version += 1; return u.token_version;
  }

  async recordLogin(id, ip) {
    const u = this.byId.get(id); if (!u) return;
    u.last_login_at = new Date().toISOString(); u.last_login_ip = ip; u.failed_login_attempts = 0;
  }

  async registerFailedLogin(id) {
    const u = this.byId.get(id); if (!u) return null;
    u.failed_login_attempts += 1; return u.failed_login_attempts;
  }

  async listAll() { return [...this.byId.values()]; }
  async listByStatus(status) { return [...this.byId.values()].filter(u => u.status === status); }

  /** Seed d'un compte admin — utilitaire propre aux démos/tests. */
  async seedAdmin({ fullName, phone, passwordHash }) {
    const user = {
      id: `adm-${crypto.randomUUID()}`, full_name: fullName, phone, password_hash: passwordHash,
      role: 'ADMIN', status: 'ACTIVE', token_version: 0, created_at: new Date().toISOString(),
      failed_login_attempts: 0, locked_until: null,
    };
    this.byId.set(user.id, user); this.byPhone.set(phone, user);
    return user;
  }
}

module.exports = { createUserRepository, PgUserRepository, InMemoryUserRepository };
