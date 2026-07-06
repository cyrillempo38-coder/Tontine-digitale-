/**
 * Middleware requireAdmin — exactement la version fournie dans le cahier des
 * charges, à appliquer après `requireAuth` (qui peuple `req.user`).
 */
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({
      message: 'Access denied'
    });
  }

  next();
};

module.exports = { requireAdmin };
