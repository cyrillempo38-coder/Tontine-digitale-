const crypto = require('crypto');
const { isProviderValidForCountry, currencyForCountry, getCountry } = require('../config/countryConfig');

/**
 * Hachage de mot de passe — implémentation native (crypto.scrypt), sans
 * dépendance externe, pour que ce service soit testable directement avec
 * `node` dans n'importe quel environnement. bcrypt/argon2 restent des choix
 * tout à fait valables en production si vous préférez une librairie dédiée ;
 * scrypt (natif à Node.js depuis la v10) offre des garanties équivalentes.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = (stored || '').split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

/**
 * Auth Service — inscription (nom, téléphone, mot de passe, pays, opérateur MoMo),
 * connexion par mot de passe + OTP SMS (2FA), émission/vérification de JWT avec
 * contrôle de version de session (tokenVersion) pour permettre la déconnexion
 * forcée par un administrateur (voir adminService.js).
 *
 * Cycle de statut du compte (plus fin que le schéma générique fourni, mais
 * compatible avec lui) :
 *   PENDING -> PENDING_KYC -> PENDING_REVIEW -> ACTIVE -> (SUSPENDED | REJECTED | CLOSED)
 */
class AuthService {
  constructor({ userRepository, jwtSecret, notificationService }) {
    this.userRepository = userRepository;
    this.jwtSecret = jwtSecret;
    this.notificationService = notificationService;
    this.otpStore = new Map(); // phone -> { hash, expiresAt, purpose }  (à déplacer vers la table otp_codes en prod)
    this.MAX_FAILED_ATTEMPTS = 5;
  }

  _hashOtp(code) { return crypto.createHash('sha256').update(code).digest('hex'); }

  async register({ fullName, phone, password, countryCode, momoProvider, preferredLang = 'fr' }) {
    const existing = await this.userRepository.findByPhone(phone);
    if (existing) throw new Error('Un compte existe déjà avec ce numéro.');
    if (!password || password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');

    // Valide que l'opérateur choisi existe bien dans le pays sélectionné
    // (ex: refuse "Vodafone" pour un utilisateur en Côte d'Ivoire)
    const country = getCountry(countryCode); // lève une erreur si le pays n'est pas pris en charge
    if (!isProviderValidForCountry(countryCode, momoProvider)) {
      throw new Error(`${momoProvider} n'est pas disponible en ${country.name}. Opérateurs disponibles : ${country.providers.join(', ')}.`);
    }
    if (!['fr', 'en', 'ar', 'es', 'pt'].includes(preferredLang)) preferredLang = 'fr';

    const passwordHash = hashPassword(password);
    const currency = currencyForCountry(countryCode);
    const user = await this.userRepository.create({
      fullName, phone, passwordHash, country: country.name, countryCode: countryCode.toUpperCase(),
      momoProvider: momoProvider.toUpperCase(), currency, preferredLang,
    });
    await this._issueOtp(phone, 'REGISTER');
    return { userId: user.id, status: user.status, currency, country: country.name };
  }

  async _issueOtp(phone, purpose) {
    const code = String(crypto.randomInt(100000, 999999));
    this.otpStore.set(phone, { hash: this._hashOtp(code), expiresAt: Date.now() + 5 * 60 * 1000, purpose });
    if (this.notificationService) await this.notificationService.sendSms(phone, `Code Tontine Digitale (${purpose}) : ${code}`);
    return code; // en prod : ne jamais retourner ce code dans une réponse API
  }

  async requestOtp(phone, purpose = 'LOGIN') {
    const user = await this.userRepository.findByPhone(phone);
    if (!user) throw new Error('Aucun compte associé à ce numéro.');
    const code = await this._issueOtp(phone, purpose);
    return { sent: true, devOtpForTesting: code };
  }

  /** Étape 1 de connexion : téléphone + mot de passe -> déclenche l'OTP si correct. */
  async loginStep1(phone, password) {
    const user = await this.userRepository.findByPhone(phone);
    if (!user) throw new Error('Identifiants invalides.');
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new Error('Compte temporairement verrouillé suite à plusieurs échecs. Réessayez plus tard.');
    }
    const valid = verifyPassword(password, user.password_hash);
    if (!valid) {
      const attempts = await this.userRepository.registerFailedLogin(user.id);
      if (attempts >= this.MAX_FAILED_ATTEMPTS) {
        await this.userRepository.updateStatus(user.id, user.status); // statut inchangé, seul locked_until protège
      }
      throw new Error('Identifiants invalides.');
    }
    if (user.status === 'SUSPENDED') throw new Error('Compte suspendu par un administrateur. Connexion refusée.');
    if (user.status === 'REJECTED') throw new Error('KYC refusé. Veuillez resoumettre votre pièce d\'identité.');

    await this._issueOtp(phone, 'LOGIN');
    return { requiresOtp: true, status: user.status };
  }

  /** Étape 2 de connexion : vérifie l'OTP puis applique les règles d'accès selon le statut du compte. */
  async loginStep2(phone, otp, ip) {
    const record = this.otpStore.get(phone);
    if (!record) throw new Error('Aucune demande OTP en cours.');
    if (Date.now() > record.expiresAt) throw new Error('Code OTP expiré.');
    if (this._hashOtp(otp) !== record.hash) throw new Error('Code OTP invalide.');
    this.otpStore.delete(phone);

    const user = await this.userRepository.findByPhone(phone);
    if (!user) throw new Error('Utilisateur introuvable.');

    if (user.status === 'SUSPENDED') throw new Error('Compte suspendu par un administrateur. Connexion refusée.');
    if (user.status === 'REJECTED') throw new Error('KYC refusé. Veuillez resoumettre votre pièce d\'identité.');
    if (user.status === 'PENDING') {
      await this.userRepository.updateStatus(user.id, 'PENDING_KYC'); // OTP d'inscription validé -> passage au KYC
      return { requiresKyc: true, status: 'PENDING_KYC' };
    }
    if (user.status === 'PENDING_KYC') return { requiresKyc: true, status: user.status };
    if (user.status === 'PENDING_REVIEW') return { requiresKyc: false, pendingAdminReview: true, status: user.status };

    // ACTIVE uniquement à partir d'ici
    await this.userRepository.recordLogin(user.id, ip);
    const token = this._signJwt({ sub: user.id, phone: user.phone, role: user.role, tokenVersion: user.token_version });
    return { token, user: this._publicUser(user) };
  }

  _publicUser(user) {
    const { password_hash, ...pub } = user;
    return pub;
  }

  _signJwt(payload, expiresInSec = 24 * 3600) {
    const header = { alg: 'HS256', typ: 'JWT' };
    const body = { ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + expiresInSec };
    const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const unsigned = `${b64(header)}.${b64(body)}`;
    const signature = crypto.createHmac('sha256', this.jwtSecret).update(unsigned).digest('base64url');
    return `${unsigned}.${signature}`;
  }

  /**
   * Vérifie signature + expiration + tokenVersion en temps réel.
   * Si un admin a suspendu le compte ou forcé une déconnexion, tokenVersion a
   * été incrémenté en base -> ce token, même valide cryptographiquement,
   * est immédiatement rejeté.
   */
  async verifyJwt(token) {
    const [headerB64, bodyB64, signature] = (token || '').split('.');
    if (!headerB64 || !bodyB64 || !signature) throw new Error('Token malformé.');
    const expected = crypto.createHmac('sha256', this.jwtSecret).update(`${headerB64}.${bodyB64}`).digest('base64url');
    if (expected !== signature) throw new Error('Signature JWT invalide.');
    const payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString());
    if (Math.floor(Date.now() / 1000) > payload.exp) throw new Error('Session expirée.');

    const user = await this.userRepository.findById(payload.sub);
    if (!user) throw new Error('Utilisateur introuvable.');
    if (user.status === 'SUSPENDED') throw new Error('Session révoquée : compte suspendu par un administrateur.');
    if (payload.tokenVersion !== user.token_version) throw new Error('Session révoquée par un administrateur. Veuillez vous reconnecter.');

    return { ...payload, status: user.status };
  }
}

module.exports = { AuthService, hashPassword, verifyPassword };
