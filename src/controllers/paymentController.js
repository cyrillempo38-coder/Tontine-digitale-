/** Payment Controller — dépôts et retraits Mobile Money du compte connecté. */
function createPaymentController({ paymentService, userRepository, authService }) {
  return {
    async deposit(req, res, next) {
      try {
        const { phone, provider, amount } = req.body;
        const result = await paymentService.deposit({ userId: req.user.sub, phone, provider, amount });
        res.status(201).json(result);
      } catch (err) { next(err); }
    },

    /** Étape 1 : demande OTP dédié au retrait (purpose=WITHDRAWAL). */
    async requestWithdrawalOtp(req, res, next) {
      try {
        const user = await userRepository.findById(req.user.sub);
        res.json(await authService.requestOtp(user.phone, 'WITHDRAWAL'));
      } catch (err) { next(err); }
    },

    /** Étape 2 : retrait effectif, vers le numéro validé au KYC uniquement. */
    async withdraw(req, res, next) {
      try {
        const { otp, provider, amount } = req.body;
        const user = await userRepository.findById(req.user.sub);

        // Vérification de l'OTP de retrait (magasin interne d'authService)
        const otpRecord = authService.otpStore.get(user.phone);
        const verifiedOtp = !!otpRecord && authService._hashOtp(otp) === otpRecord.hash && Date.now() <= otpRecord.expiresAt;
        if (verifiedOtp) authService.otpStore.delete(user.phone);

        const result = await paymentService.withdraw({
          userId: req.user.sub, phone: user.phone, kycVerifiedPhone: user.phone,
          provider, amount, verifiedOtp,
        });
        res.json(result);
      } catch (err) { next(err); }
    },

    /** Transfert P2P : frais quasi nuls si même opérateur + même devise que le destinataire. */
    async transfer(req, res, next) {
      try {
        const { receiverPhone, amount } = req.body;
        const sender = await userRepository.findById(req.user.sub);
        const receiver = await userRepository.findByPhone(receiverPhone);
        if (!receiver) return res.status(404).json({ message: 'Destinataire introuvable.' });

        const result = await paymentService.transferToUser({ sender, receiver, amount });
        res.json(result);
      } catch (err) { next(err); }
    },
  };
}

module.exports = { createPaymentController };
