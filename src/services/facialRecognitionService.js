/**
 * Facial Recognition Service — compare la photo du document et le selfie.
 * MOCK ici : à remplacer en production par un vrai fournisseur (AWS Rekognition,
 * Azure Face API, ou un modèle self-hosted comme FaceNet/InsightFace).
 *
 * IMPORTANT (conformité) : la reconnaissance faciale traite des données
 * biométriques sensibles. Vérifier les obligations légales locales (consentement
 * explicite, durée de conservation, droit à l'effacement) avant mise en prod.
 */
async function compareFaces(documentImage, selfieImage) {
  if (!documentImage || !selfieImage) throw new Error('Document et selfie requis pour la comparaison faciale.');

  // Simulation : ne fait AUCUNE vraie comparaison biométrique. Renvoie un score
  // neutre qui doit être traité comme "non concluant" tant qu'un vrai moteur
  // n'est pas branché — ne jamais interpréter ce score comme une preuve réelle.
  return {
    score: 0,
    engine: 'MOCK_FACE_MATCH',
    note: 'Comparaison simulée — brancher un vrai fournisseur avant toute décision d\'approbation automatique.',
  };
}

module.exports = { compareFaces };
