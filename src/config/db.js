/**
 * Connexion PostgreSQL.
 * Si DATABASE_URL n'est pas défini (ex: dans cet environnement de démo sans
 * réseau), `pool` reste `null` et chaque repository bascule automatiquement
 * sur son implémentation en mémoire — voir src/models/*.js.
 */
const { Pool } = require('pg');

let pool = null;
if (process.env.DATABASE_URL) {
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false });
}

module.exports = { pool };
