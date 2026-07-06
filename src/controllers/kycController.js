/** KYC Controller — soumission de la pièce d'identité par l'utilisateur connecté. */
function createKycController({ kycService }) {
  return {
    async submit(req, res, next) {
      try {
        const { documentType, documentNumber, documentImage, selfieImage } = req.body;
        const result = await kycService.submit(req.user.sub, { documentType, documentNumber, documentImage, selfieImage });
        res.status(201).json(result);
      } catch (err) { next(err); }
    },

    async status(req, res, next) {
      try {
        res.json(await kycService.getStatus(req.user.sub));
      } catch (err) { next(err); }
    },
  };
}

module.exports = { createKycController };
