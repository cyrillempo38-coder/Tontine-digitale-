/**
 * Referral Service — programme de parrainage.
 * Crédite un bonus au parrain lorsque le filleul devient ACTIVE (KYC validé).
 */
const DEFAULT_SIGNUP_BONUS = 5; // GHS, configurable

class ReferralService {
  constructor({ referralRepository }) {
    this.referralRepository = referralRepository;
  }

  async registerReferral(sponsorId, referredId) {
    if (sponsorId === referredId) throw new Error('Un utilisateur ne peut pas se parrainer lui-même.');
    return this.referralRepository.create({ sponsorId, referredId, bonus: 0 });
  }

  /** À appeler quand le filleul passe en ACTIVE (KYC approuvé) -> déclenche le bonus. */
  async creditSignupBonus(referral) {
    referral.bonus = DEFAULT_SIGNUP_BONUS;
    return this.referralRepository.markCredited(referral.id);
  }

  async getLeaderboard() {
    return this.referralRepository.leaderboard();
  }
}

module.exports = { ReferralService, DEFAULT_SIGNUP_BONUS };
