/**
 * Configuration Pays -> Devise -> Opérateurs Mobile Money pris en charge.
 *
 * Sert à :
 *  1. Valider qu'un utilisateur choisit bien un opérateur disponible dans son pays
 *  2. Déterminer automatiquement la devise de son compte à l'inscription
 *  3. Calculer les frais de transfert (voir transferCompatibilityService.js) :
 *     - même opérateur + même devise -> frais quasi nuls
 *     - opérateur différent + même devise -> frais modérés
 *     - devise différente -> conversion requise, frais plus élevés
 *
 * ⚠️ Le "FCFA" recouvre DEUX devises distinctes qui ne doivent jamais être
 * traitées comme identiques dans le code : XOF (zone BCEAO, Afrique de l'Ouest)
 * et XAF (zone BEAC, Afrique Centrale). Elles sont alignées 1:1 à l'EUR mais
 * restent deux codes ISO différents.
 */
const COUNTRIES = {
  GH: { name: 'Ghana', currency: 'GHS', providers: ['MTN', 'VODAFONE', 'AIRTELTIGO'] },
  CI: { name: "Côte d'Ivoire", currency: 'XOF', providers: ['MTN', 'ORANGE', 'MOOV'] },
  SN: { name: 'Sénégal', currency: 'XOF', providers: ['ORANGE', 'FREE', 'EXPRESSO'] },
  ML: { name: 'Mali', currency: 'XOF', providers: ['ORANGE', 'MOOV'] },
  BJ: { name: 'Bénin', currency: 'XOF', providers: ['MTN', 'MOOV'] },
  TG: { name: 'Togo', currency: 'XOF', providers: ['MOOV', 'TOGOCOM'] },
  BF: { name: 'Burkina Faso', currency: 'XOF', providers: ['ORANGE', 'MOOV', 'TELECEL'] },
  NE: { name: 'Niger', currency: 'XOF', providers: ['ORANGE', 'MOOV', 'AIRTEL'] },
  CM: { name: 'Cameroun', currency: 'XAF', providers: ['MTN', 'ORANGE'] },
  GA: { name: 'Gabon', currency: 'XAF', providers: ['AIRTEL', 'MOOV'] },
  TD: { name: 'Tchad', currency: 'XAF', providers: ['AIRTEL', 'MOOV'] },
  NG: { name: 'Nigeria', currency: 'NGN', providers: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'] },
};

function getCountry(countryCode) {
  const c = COUNTRIES[(countryCode || '').toUpperCase()];
  if (!c) throw new Error(`Pays non pris en charge: ${countryCode}`);
  return c;
}

function isProviderValidForCountry(countryCode, provider) {
  const c = getCountry(countryCode);
  return c.providers.includes((provider || '').toUpperCase());
}

function currencyForCountry(countryCode) {
  return getCountry(countryCode).currency;
}

module.exports = { COUNTRIES, getCountry, isProviderValidForCountry, currencyForCountry };
