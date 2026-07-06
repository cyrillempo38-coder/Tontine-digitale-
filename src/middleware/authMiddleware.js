/**
 * Middleware requireAuth — vérifie le JWT (signature + expiration + tokenVersion)
 * via authService.verifyJwt, qui rejette automatiquement les sessions révoquées
 * par un administrateur (suspension ou déconnexion forcée).
 */
function createAuthMiddleware(authService) {
  return async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Token manquant.' });

    try {
      req.user = await authService.verifyJwt(token);
      next();
    } catch (err) {
      res.status(401).json({ message: err.message });
    }
  };
}

module.exports = { createAuthMiddleware };
