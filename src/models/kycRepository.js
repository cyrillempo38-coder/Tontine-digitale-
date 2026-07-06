const crypto = require('crypto');

/**
 * Repository KYC — correspond à la table `kyc_documents` fournie :
 *   id, user_id, document_type, document_number, document_image, status
 * (+ champs étendus : selfie_image, ocr_extracted, facial_score, rejection_reason,
 *  reviewed_by, reviewed_at)
 */
function createKycRepository(pool) {
  return pool ? new PgKycRepository(pool) : new InMemoryKycRepository();
}

class PgKycRepository {
  constructor(pool) { this.pool = pool; }

  async create({ userId, documentType, documentNumber, documentImage, selfieImage, ocrExtracted, facialScore }) {
    const { rows } = await this.pool.query(
      `INSERT INTO kyc_documents (user_id, document_type, document_number, document_image, selfie_image, ocr_extracted, facial_score, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'PENDING') RETURNING *`,
      [userId, documentType, documentNumber, documentImage, selfieImage, ocrExtracted, facialScore]
    );
    return rows[0];
  }

  async findLatestForUser(userId) {
    const { rows } = await this.pool.query(
      `SELECT * FROM kyc_documents WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [userId]
    );
    return rows[0] || null;
  }

  async listPending() {
    const { rows } = await this.pool.query(`SELECT * FROM kyc_documents WHERE status = 'PENDING' ORDER BY created_at ASC`);
    return rows;
  }

  async review(id, { status, reviewedBy, rejectionReason }) {
    const { rows } = await this.pool.query(
      `UPDATE kyc_documents SET status=$1, reviewed_by=$2, rejection_reason=$3, reviewed_at=NOW() WHERE id=$4 RETURNING *`,
      [status, reviewedBy, rejectionReason || null, id]
    );
    return rows[0];
  }
}

class InMemoryKycRepository {
  constructor() { this.docs = new Map(); }

  async create({ userId, documentType, documentNumber, documentImage, selfieImage, ocrExtracted, facialScore }) {
    const doc = {
      id: `kyc-${crypto.randomUUID()}`, user_id: userId, document_type: documentType, document_number: documentNumber,
      document_image: documentImage, selfie_image: selfieImage, ocr_extracted: ocrExtracted, facial_score: facialScore,
      status: 'PENDING', rejection_reason: null, reviewed_by: null, reviewed_at: null,
      created_at: new Date().toISOString(),
    };
    this.docs.set(doc.id, doc);
    return doc;
  }

  async findLatestForUser(userId) {
    const docs = [...this.docs.values()].filter(d => d.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return docs[0] || null;
  }

  async listPending() { return [...this.docs.values()].filter(d => d.status === 'PENDING'); }

  async review(id, { status, reviewedBy, rejectionReason }) {
    const d = this.docs.get(id); if (!d) return null;
    d.status = status; d.reviewed_by = reviewedBy; d.rejection_reason = rejectionReason || null; d.reviewed_at = new Date().toISOString();
    return d;
  }
}

module.exports = { createKycRepository };
