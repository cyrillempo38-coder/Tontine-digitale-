/**
 * OCR Service — extraction automatique des données d'un document d'identité.
 * MOCK ici (aucun modèle OCR réel branché) : à remplacer en production par
 * un vrai moteur (AWS Textract, Google Document AI, Tesseract self-hosted...).
 */
async function extractDocumentData(documentImage) {
  if (!documentImage) throw new Error('Image du document manquante.');

  // Simule un traitement OCR : en prod, ceci ferait un vrai appel au moteur OCR
  // et retournerait les champs réellement lus sur le document.
  return {
    fullNameGuess: null,     // à remplir par le vrai moteur OCR en prod
    documentNumberGuess: null,
    expirationDateGuess: null,
    confidence: 0.0,
    engine: 'MOCK_OCR',
    note: 'Extraction simulée — aucun moteur OCR réel connecté dans cet environnement.',
  };
}

module.exports = { extractDocumentData };
