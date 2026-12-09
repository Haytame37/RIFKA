# RIFQA : rapport de pré-lancement (v1.2.0)

Mis à jour le 9 décembre 2026 (passe de durcissement : docs/HARDENING.md) · Branche `chore/production-ready` · Site + application Android.

## Verdict

**Pas encore prêt pour le public : 8 bloquants, tous des actions de configuration (aucun code à écrire).**
Le code, les tests et la documentation sont prêts. Une fois la section 3 cochée et la CI verte, le lancement est possible.

## 1. Résultats des tests

| Vérification | Où | Résultat |
|---|---|---|
| Lint (ESLint, règles React + hooks) | sandbox | ✅ 0 erreur |
| Tests unitaires + composants (Vitest, Testing Library) | sandbox | ✅ 81/81 |
| Build de production | sandbox | ✅ |
| Tests E2E interface (Playwright, téléphone Pixel 7) : landing, langues, lien d'invitation, validations, mode hors-ligne, app hors réseau, pages légales, suppression de compte | sandbox | ✅ 21/21 |
| Accessibilité (axe-core, WCAG 2.1 AA) : landing, connexion, invité, confidentialité, thèmes clair et sombre | sandbox | ✅ 0 violation grave (corrigées : contrastes, libellés des sélecteurs et boutons, focus clavier) |
| Lighthouse mobile (landing) | sandbox | Performance 89 · Accessibilité 100 · Bonnes pratiques 100 · SEO 100 |
| Dépendances livrées aux utilisateurs (`npm audit --omit=dev`) | sandbox | ✅ 0 vulnérabilité (avant : 5, dont 1 critique) |
| Règles de sécurité Firestore (31 cas) + Realtime Database (4) | **CI uniquement** | ⏳ émulateur non téléchargeable dans le sandbox |
| E2E temps réel (17 tests, jusqu'à 4 téléphones) : lien, consentement, « éloigné », chat, ping, REGROUP, RDV, retardataire, retrait par le créateur, fermeture, pause, membre grisé, quitter et effacer | **CI uniquement** | ⏳ même raison |
| Compilation de l'APK Android | **CI uniquement** | ⏳ SDK Android non disponible dans le sandbox |
| Localisation en arrière-plan, notifications téléphone en poche | **vrai téléphone** | ⏳ voir docs/ANDROID.md |

Restent en dépendances de développement : 1 vulnérabilité « high » dans `tar` (utilisé par les outils `firebase-tools` / Capacitor CLI sur votre PC, jamais livré aux utilisateurs) et 14 « moderate » du même type.

Lancer tout en local : `npm run test:all` (Java 21 requis pour les émulateurs).

## 2. Corrigé pendant ce passage pré-lancement

- **Dépendances** : Firebase 13, Vite 7, Vitest 4, `@grpc/grpc-js` forcé en version corrigée.
- **Accessibilité** : contrastes de couleurs (thèmes clair et sombre), noms accessibles des sélecteurs de langue et des boutons icône (chat, carte), anneau de focus clavier (il était supprimé partout), respect du réglage « réduire les animations ».
- **Performance / vie privée** : polices auto-hébergées (plus d'appel à Google Fonts qui bloquait l'affichage et transmettait l'IP des visiteurs à Google), `robots.txt` et `sitemap.xml` (les liens d'invitation ne sont pas indexés).
- **Coûts** : seuil d'écriture de position passé de 5 m à 10 m (environ 500 écritures/heure en marchant au lieu de 900).
- **Rétention** : le point de RDV, les alertes et les pings expirent aussi après 24 h (ils gardaient une position et un nom indéfiniment).
- **Légal** : politique de confidentialité, conditions d'utilisation, page et formulaire de **suppression de compte** (obligatoire sur Google Play), liens depuis la landing, l'écran de connexion et l'écran d'autorisation de localisation.
- **Image manquante** : `public/tourist-bg.png` est utilisée par la landing mais n'a jamais été commitée. La section se masque maintenant proprement si l'image manque.
- **App Android** : le texte « GPS uniquement quand l'application est ouverte » était faux dans l'app. Il est remplacé par un texte exact dans les 4 langues.

## 3. Bloquants avant le lancement

La liste complète et ordonnée des actions manuelles (règles, clés, App Check, TTL, anciennes données) est dans **docs/HARDENING.md › Manual steps**. Les points ci-dessous en sont le minimum.

- [ ] **Email de contact** dans `public/privacy.html` (marqué `[À COMPLÉTER]`). Obligatoire pour la loi 09-08 et pour Google Play.
- [ ] **Faire relire** la politique de confidentialité et les conditions. Ce sont des brouillons fidèles au code, pas un avis juridique. Vérifier auprès de la **CNDP** si une déclaration préalable est nécessaire (traitement de données de localisation).
- [ ] **CI entièrement verte** sur la branche : jobs *Lint, unit tests, build*, *Firestore security rules*, *End-to-end*, *Android APK*.
- [ ] **Passer le projet Firebase au plan Blaze + alerte budgétaire** (voir section 4). Avec le plan gratuit, l'app cesse de fonctionner dès qu'environ 25 personnes-heures de groupe sont consommées dans la journée.
- [ ] **Déployer** `npm run deploy`, puis activer les 4 politiques TTL (README > Data retention).
- [ ] **Supprimer les anciens groupes** (collection `sessions`) juste après le déploiement : ils n'ont pas de document de groupe et seront refusés.
- [ ] **Tester sur 2 vrais téléphones Android** (checklist de docs/ANDROID.md), dont un Xiaomi ou un Samsung (économie de batterie agressive).
- [ ] **Remettre `public/tourist-bg.png`** depuis votre PC (ou supprimer la section).

## 4. Coûts (Firestore)

Le plan gratuit donne 50 000 lectures et 20 000 écritures par jour. Au-delà, sur le plan Blaze : 0,03 $ pour 100 000 lectures et 0,09 $ pour 100 000 écritures (édition Standard, région US par défaut ; source : https://cloud.google.com/firestore/pricing).

Modèle (réglages actuels) :

| Situation | Écritures/heure/personne | Lectures/heure |
|---|---|---|
| Immobile | 240 (battement toutes les 15 s) | × (taille du groupe − 1) |
| En marche (~1,4 m/s) | ~500 (une écriture tous les 10 m) | × (taille du groupe − 1) |
| App Android en arrière-plan | idem | + 2 lectures par écriture (vérification des alertes) |

**Exemple : un groupe de 5 qui marche 3 h** ≈ 7 500 écritures + 30 000 lectures ≈ **0,02 $**.
1 000 sorties de ce type par mois ≈ **20 $/mois**. Le plan gratuit n'en couvre qu'**une ou deux par jour** (la limite de lectures est atteinte la première).

À faire avec Blaze : Google Cloud Console > Facturation > **Budgets et alertes**, par exemple 10 $/mois avec alertes à 50 %, 90 % et 100 %.

## 5. Google Play : ce qu'il faut préparer

- Compte développeur Google Play (frais d'inscription unique).
- **Fiche** : nom « RIFQA – Groupe en temps réel », courte description (80 caractères max), description, captures d'écran téléphone (au moins 2), icône 512 × 512 (`public/icons/icon-512.png`), bannière 1024 × 500.
- **URL de confidentialité** : `https://rifka-demo.web.app/privacy.html`.
- **URL de suppression de compte** : `https://rifka-demo.web.app/delete-account.html`.
- **Déclaration de service de premier plan** (type *location*) : expliquer l'usage et fournir une courte vidéo montrant la notification et le partage écran verrouillé.
- **Sécurité des données**, réponses correspondant au code :

| Question | Réponse |
|---|---|
| Données collectées | Position précise ; nom (pseudo) ; adresse e-mail (si compte) ; messages dans l'app ; identifiants d'appareil ou autres (UID Firebase) |
| Partagées avec des tiers ? | Non. Les sous-traitants (Firebase, services de carte et d'itinéraire) ne comptent pas comme partage. |
| Finalité | Fonctionnalités de l'application ; position aussi pour l'affichage aux autres membres du groupe choisi par l'utilisateur |
| Chiffrement en transit | Oui |
| Suppression à la demande | Oui (dans l'app et sur la page web) |
| Collecte facultative ? | Nom et position nécessaires au service ; e-mail facultatif (mode invité) |

- **Classification du contenu** : questionnaire IARC (chat entre utilisateurs = interaction entre utilisateurs).
- **Public cible** : 13 ans et plus (ne pas cibler les enfants : la localisation en arrière-plan est interdite dans les apps pour enfants).

## 6. Après le lancement

- Surveiller chaque jour pendant la première semaine : Firebase Console > Firestore > **Usage**, Authentication > utilisateurs, Play Console > **Android vitals** (plantages, ANR).
- **Revenir en arrière** si besoin : Firebase Console > Hosting > historique des versions > *Rollback*. Les règles Firestore ont aussi un historique.
- Recommandé ensuite : **App Check** (bloque les scripts qui utilisent la config publique), un outil de suivi d'erreurs (Sentry ou Crashlytics), le nettoyage automatique des comptes anonymes (Identity Platform).
