/** Auth Controller — inscription, connexion (mot de passe + OTP), rafraîchissement. */
function createAuthController({ authService, referralService }) {
  return {
    async register(req, res, next) {
      try {
        const { fullName, phone, password, country, momoProvider, sponsorPhone } = req.body;
        const result = await authService.register({ fullName, phone, password, country, momoProvider });

        // Parrainage optionnel : si un code/numéro de parrain est fourni
        if (sponsorPhone && referralService) {
          const sponsor = await authService.userRepository.findByPhone(sponsorPhone);
          if (sponsor) await referralService.registerReferral(sponsor.id, result.userId);
        }
        res.status(201).json(result);
      } catch (err) { next(err); }
    },

    async requestOtp(req, res, next) {
      try {
        const { phone, purpose } = req.body;
        res.json(await authService.requestOtp(phone, purpose));
      } catch (err) { next(err); }
    },

    async loginStep1(req, res, next) {
      try {
        const { phone, password } = req.body;
        res.json(await authService.loginStep1(phone, password));
      } catch (err) { next(err); }
    },

    async loginStep2(req, res, next) {
      try {
        const { phone, otp } = req.body;
        res.json(await authService.loginStep2(phone, otp, req.ip));
      } catch (err) { next(err); }
    },
  };
}

module.exports = { createAuthController };
