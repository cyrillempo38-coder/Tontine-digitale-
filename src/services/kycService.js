const { extractDocumentData } = require('./ocrService');
const { compareFaces } = require('./facialRecognitionService');

/**
 * KYC Service — soumission d'une pièce d'identité + contrôle automatique
 * (OCR + reconnaissance faciale) avant mise en file d'attente pour un admin.
 *
 * IMPORTANT : le contrôle automatique est une AIDE à la décision, jamais un
 * remplacement de la validation humaine. Même avec un bon score, le compte
 * passe en PENDING_REVIEW et attend une approbation manuelle explicite —
 * conformément à la règle "seul l'administrateur peut approuver un KYC".
 */
class KycService {
  constructor({ userRepository, kycRepository, notificationService }) {
    this.userRepository = userRepository;
    this.kycRepository = kycRepository;
    this.notificationService = notificationService;
  }

  async submit(userId, { documentType, documentNumber, documentImage, selfieImage }) {
    if (!['ID_CARD', 'PASSPORT', 'RESIDENT_CARD'].includes(documentType)) {
      throw new Error('Type de document invalide.');
    }
    if (!documentNumber || !documentImage) throw new Error('Numéro de document et photo requis.');

    const user = await this.userRepository.findById(userId);
    if (!user) throw new Error('Utilisateur introuvable.');
    if (user.status === 'SUSPENDED') throw new Error('Compte suspendu : soumission KYC impossible.');

    // Contrôle automatique (résultat informatif, joint au dossier pour l'admin)
    const ocrResult = await extractDocumentData(documentImage);
    let facialResult = { score: null, note: 'Selfie non fourni — comparaison faciale ignorée.' };
    if (selfieImage) facialResult = await compareFaces(documentImage, selfieImage);

    const doc = await this.kycRepository.create({
      userId, documentType, documentNumber, documentImage, selfieImage,
      ocrExtracted: ocrResult, facialScore: facialResult.score,
    });

    await this.userRepository.updateStatus(userId, 'PENDING_REVIEW');
    return { kycDocumentId: doc.id, status: 'PENDING_REVIEW', ocrResult, facialResult };
  }

  async getStatus(userId) {
    const doc = await this.kycRepository.findLatestForUser(userId);
    const user = await this.userRepository.findById(userId);
    return { accountStatus: user?.status, kyc: doc };
  }
}

module.exports = { KycService };
