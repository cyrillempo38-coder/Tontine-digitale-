/** User Controller — profil et informations du compte connecté. */
function createUserController({ userRepository, walletRepository }) {
  return {
    async me(req, res, next) {
      try {
        const user = await userRepository.findById(req.user.sub);
        if (!user) return res.status(404).json({ message: 'Utilisateur introuvable.' });
        const { password_hash, ...pub } = user;
        res.json(pub);
      } catch (err) { next(err); }
    },

    async updateLanguage(req, res, next) {
      try {
        const { preferredLang } = req.body;
        const allowed = ['fr', 'en', 'ar', 'es', 'pt'];
        if (!allowed.includes(preferredLang)) return res.status(400).json({ message: `Langue invalide. Choix possibles : ${allowed.join(', ')}.` });
        const user = await userRepository.updateLanguage(req.user.sub, preferredLang);
        res.json({ preferredLang: user.preferred_lang });
      } catch (err) { next(err); }
    },

    async wallet(req, res, next) {
      try {
        res.json({ balance: walletRepository.getBalance(req.user.sub) });
      } catch (err) { next(err); }
    },
  };
}

module.exports = { createUserController };
