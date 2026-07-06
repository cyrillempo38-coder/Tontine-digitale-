/** Gestionnaire d'erreurs global — placé en dernier dans app.js. */
function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 400;
  res.status(status).json({ message: err.message || 'Erreur interne.' });
}

module.exports = { errorHandler };
