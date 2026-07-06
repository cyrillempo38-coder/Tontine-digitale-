# Tontine Digitale — Backend v2 (architecture MVC)

Restructuration complète selon le cahier des charges : contrôleurs / routes /
services / middleware / models, + tous les services v2 (OCR, reconnaissance
faciale, anti-fraude, parrainage, notifications, analytique, Mobile Money
multi-opérateurs).

## Démarrage rapide (sans rien installer)

Toute la logique métier est testable directement, sans Postgres ni `npm install` :

```bash
node src/demo/demo-full-flow.js     # inscription -> OTP -> KYC -> admin -> paiement -> fraude -> suspension
node src/demo/demo-tontine-cycle.js # moteur de rotation/pénalités/versement de la tontine
```

## Arborescence

```
src/
  app.js               # composition root : instancie tout et assemble les routes
  server.js             # démarre le serveur HTTP
  config/
    db.js                # pool PostgreSQL (null si DATABASE_URL absent -> bascule mémoire)
  controllers/
    authController.js       # inscription, connexion (mot de passe + OTP)
    userController.js        # profil, portefeuille
    kycController.js          # soumission KYC par l'utilisateur
    paymentController.js       # dépôts / retraits Mobile Money
    adminController.js          # toutes les actions réservées à l'admin
  routes/                        # un fichier de routes par contrôleur
  middleware/
    authMiddleware.js               # requireAuth (vérifie JWT + tokenVersion)
    requireAdmin.js                  # exactement le middleware fourni dans le cahier des charges
    rateLimiter.js                    # anti brute-force
    errorHandler.js                    # gestionnaire d'erreurs global
  models/                                # repositories — Pg si DATABASE_URL, sinon mémoire
    userRepository.js
    kycRepository.js
    referralRepository.js
    auditLogRepository.js
  services/
    authService.js        # mot de passe (scrypt natif) + OTP + JWT + tokenVersion
    kycService.js           # soumission KYC + contrôle automatique (OCR + facial)
    adminService.js          # approbation KYC, suspension, réactivation, déconnexion forcée
    paymentService.js         # dépôts/retraits + anti-fraude + règle "retrait vers numéro KYC uniquement"
    mobileMoneyService.js      # MTN / Orange / Moov / Airtel (mock, prêt pour la prod)
    ocrService.js                # extraction automatique (mock)
    facialRecognitionService.js   # comparaison document/selfie (mock)
    aiFraudService.js              # fraudDetection() + détection de comptes multiples
    referralService.js              # parrainage + bonus
    notificationService.js           # SMS / WhatsApp / Push / Email (mock)
    analyticsService.js               # statistiques du tableau de bord admin
  core/                                 # moteur de tontine (rotation, pénalités, versement) — inchangé
  demo/
    demo-full-flow.js                     # démo bout-en-bout de toute l'architecture v2
    demo-tontine-cycle.js                   # démo du moteur de rotation/pénalités
schema.sql                                    # schéma PostgreSQL complet
```

## Flux d'authentification (conforme au cahier des charges)

```
Inscription (nom, téléphone, mot de passe, pays, opérateur MoMo)
   → OTP SMS (inscription)
   → statut PENDING_KYC
   → soumission KYC (document + selfie)
   → contrôle automatique (OCR + score de correspondance faciale) — informatif seulement
   → statut PENDING_REVIEW
   → SEUL un ADMIN peut approuver/refuser (adminService.approveKyc / rejectKyc)
   → statut ACTIVE → connexion possible (mot de passe + OTP)
```

À tout moment, l'admin peut suspendre (`tokenVersion++` → toute session active
invalidée instantanément), réactiver, ou forcer une déconnexion sans suspendre
le compte.

## Sécurité des retraits

- `paymentService.withdraw` refuse tout retrait si `phone !== kycVerifiedPhone`
  (le numéro doit être celui validé au KYC).
- Un OTP dédié (`purpose: WITHDRAWAL`) est requis avant tout retrait.
- `aiFraudService.fraudDetection` marque les montants > 5000 comme `HIGH` et
  les met en attente de validation manuelle (`HELD_FOR_REVIEW`) plutôt que de
  les exécuter automatiquement.

## Ce qui reste mocké (à brancher en production)

- **OCR / reconnaissance faciale** (`ocrService.js`, `facialRecognitionService.js`) :
  aucun modèle réel connecté. Brancher AWS Textract/Rekognition, Google Document AI,
  ou un modèle self-hosted. Le score retourné est actuellement toujours `0` —
  ne jamais l'utiliser pour une approbation automatique tant qu'un vrai moteur
  n'est pas branché.
- **Mobile Money** (`mobileMoneyService.js`) : simulation, prêt à recevoir les
  vrais clients API MTN/Orange/Moov/Airtel.
- **Notifications** (`notificationService.js`) : SMS/WhatsApp/Push/Email mockés
  en `console.log`, à brancher sur Twilio/Hubtel/FCM/SendGrid.
- **Base de données** : en mémoire par défaut. Définir `DATABASE_URL` pour
  basculer automatiquement sur PostgreSQL (voir `config/db.js` et `schema.sql`).

## Variables d'environnement

- `JWT_SECRET` — obligatoire en production
- `DATABASE_URL` — connexion PostgreSQL (absent = mode mémoire, pour tester)
- `PORT` — port HTTP (défaut 4000)
- `REDIS_HOST` / `REDIS_PORT` — pour le scheduler BullMQ (voir `scheduler.js`)

## ⚠️ Conformité réglementaire (rappel)

Cette plateforme collecte, détient et redistribue des fonds : selon les
volumes, une autorisation de la banque centrale du pays d'opération (ex.
Bank of Ghana) peut être requise, ou un partenariat avec un émetteur de
monnaie électronique agréé. La reconnaissance faciale traite des données
biométriques sensibles : vérifier les obligations de consentement et de
conservation des données avant toute mise en production. Ceci n'est pas un
avis juridique.
