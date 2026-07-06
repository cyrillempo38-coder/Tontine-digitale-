const { buildApp } = require('./app');

const app = buildApp();
const PORT = process.env.PORT || 4000;

app.listen(PORT, () => console.log(`Tontine Digitale API (v2) démarrée sur le port ${PORT}`));

module.exports = app;
