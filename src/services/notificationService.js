/**
 * Notification Service — SMS, WhatsApp, Push, Email (tous mockés ici).
 * En prod : brancher Twilio/Hubtel/Africa's Talking (SMS + WhatsApp Business API),
 * Firebase Cloud Messaging (push), et un fournisseur transactionnel (SendGrid, SES).
 */
class NotificationService {
  async sendSms(phone, message) {
    console.log(`[SMS -> ${phone}] ${message}`);
    return { channel: 'SMS', delivered: true };
  }

  async sendWhatsapp(phone, message) {
    console.log(`[WHATSAPP -> ${phone}] ${message}`);
    return { channel: 'WHATSAPP', delivered: true };
  }

  async sendPush(userId, title, body) {
    console.log(`[PUSH -> ${userId}] ${title}: ${body}`);
    return { channel: 'PUSH', delivered: true };
  }

  async sendEmail(email, subject, body) {
    console.log(`[EMAIL -> ${email}] ${subject}`);
    return { channel: 'EMAIL', delivered: true };
  }

  // Raccourcis métier
  async notifyKycApproved(user) { return this.sendSms(user.phone, 'Votre KYC a été approuvé. Vous pouvez maintenant vous connecter.'); }
  async notifyKycRejected(user, reason) { return this.sendSms(user.phone, `Votre KYC a été refusé. Motif: ${reason || 'non précisé'}.`); }
  async notifyPaymentReceived(user, amount) { return this.sendSms(user.phone, `Paiement reçu: GHS ${amount}.`); }
  async notifyContributionReminder(user, amount, cutoff) { return this.sendSms(user.phone, `Rappel: cotisation de GHS ${amount} due avant ${cutoff}.`); }
}

module.exports = { NotificationService };
