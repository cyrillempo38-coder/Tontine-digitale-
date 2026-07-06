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

    async wallet(req, res, next) {
      try {
        res.json({ balance: walletRepository.getBalance(req.user.sub) });
      } catch (err) { next(err); }
    },
  };
}

module.exports = { createUserController };
