# RIFQA : audit de mise en production

Date : 8 décembre 2026. Branche : `chore/production-ready`.
Point de départ : commit `508a7eff` de `main`.

## Légende

- **FAIT + VÉRIFIÉ** : corrigé, et vérifié par un test automatique, un build ou une capture d'écran dans cette session.
- **FAIT, NON VÉRIFIÉ** : corrigé, mais pas exécuté dans un environnement réel (voir la raison).
- **À FAIRE (toi)** : action à faire dans la console Firebase / GraphHopper / GitHub.

## Environnement de vérification

- Sandbox Linux, Node 22. Lint, 34 tests unitaires et build de production : **OK**.
- Navigateur Chromium headless (Playwright) sur le build de production : landing, écran de connexion, écran carte, erreur hors-ligne.
- **Pas d'accès réseau à Firebase ni aux tuiles de carte depuis le sandbox** : le temps réel (Firestore) et la carte n'ont pas pu être testés de bout en bout.
- **Les tests des règles Firestore n'ont pas pu tourner ici** : le téléchargement de l'émulateur Firestore est bloqué. Ils sont écrits (`tests/firestore.rules.test.js`, 20 cas) et tournent dans la CI GitHub Actions (job *Firestore security rules*). **Vérifier que ce job est vert avant de déployer les règles.**

## 1. Sécurité et vie privée

| # | Problème | Gravité | Correction | Statut |
|---|---|---|---|---|
| 1 | `firestore.rules` : `allow read, write: if true`. N'importe qui pouvait lire la position GPS de tous les utilisateurs de toutes les sessions (requête *collection group*), les modifier ou les supprimer. | Critique | Règles par groupe : seuls les membres lisent, chacun n'écrit que sa propre position, validation de chaque champ, pas de requête inter-groupes. | FAIT, NON VÉRIFIÉ (CI) |
| 2 | XSS : les noms des membres et des lieux étaient insérés en HTML brut dans les infobulles Leaflet. Un membre nommé `<img src=x onerror=…>` exécutait du code chez tout le groupe. Même chose avec le champ `color`. | Critique | `escapeHtml()` et `safeColor()` partout où du texte utilisateur entre dans du HTML Leaflet, et validation de la couleur dans les règles. | FAIT + VÉRIFIÉ (tests) |
| 3 | En cas d'erreur de connexion (réseau, etc.), l'app faisait entrer l'utilisateur dans `demo-session`, un groupe public, et commençait à y diffuser sa position. | Critique | Plus aucun repli silencieux : un message d'erreur clair par cas (`auth/network-request-failed`, mot de passe faux, etc.). | FAIT + VÉRIFIÉ (Playwright, hors-ligne) |
| 4 | Identifiants de groupe : prénom + 5 caractères `Math.random()`, faciles à deviner. | Élevée | 10 caractères via Web Crypto (~51 bits), alphabet sans caractères ambigus. Format validé côté client et dans les règles. | FAIT + VÉRIFIÉ (tests) |
| 5 | `signInAnonymously()` appelé à chaque ouverture de la carte : un utilisateur connecté par email était remplacé par un compte anonyme. | Moyenne | Connexion anonyme seulement si personne n'est connecté. | FAIT, NON VÉRIFIÉ (Firebase injoignable) |
| 6 | La landing page promettait « position jamais stockée / jamais conservée après la session », ce qui était faux : la dernière position restait dans Firestore pour toujours. | Élevée (loi 09-08 / RGPD) | *Quitter* supprime la position. Champ `expiresAt` (24 h) + politique TTL Firestore. Texte corrigé dans les 4 langues. | FAIT, NON VÉRIFIÉ (TTL à activer) |
| 7 | Clé GraphHopper en dur dans `MapView.jsx`, donc publique (dépôt + bundle). | Moyenne | Plus aucune clé de routage dans l'app : serveur OSRM configurable (`VITE_ROUTING_URL`), une clé payante passera par une fonction backend. | FAIT + VÉRIFIÉ (tests, grep) |
| 8 | Tuiles Google chargées via `mt0.google.com/vt`, une utilisation non autorisée hors des SDK Google Maps. | Moyenne | OpenStreetMap + Esri World Imagery, avec attribution. | FAIT, NON VÉRIFIÉ (tuiles bloquées en sandbox) |
| 9 | Pas d'en-têtes de sécurité HTTP. | Faible | `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` dans `firebase.json`, plus le cache long des assets. | FAIT, NON VÉRIFIÉ (au déploiement) |

## 2. Bugs fonctionnels

| # | Problème | Correction | Statut |
|---|---|---|---|
| 10 | **Le build échouait depuis un clone propre** : `framer-motion` absent de `package.json`, et `@import "tailwindcss"` sans Tailwind installé. | Dépendance ajoutée, import Tailwind retiré (une seule classe l'utilisait, remplacée). | FAIT + VÉRIFIÉ (build) |
| 11 | Chat : `orderBy asc` + `limit(100)` renvoyait les **100 premiers** messages. Au-delà, les nouveaux messages n'apparaissaient plus. | `limitToLast(100)`. | FAIT, NON VÉRIFIÉ (Firebase injoignable) |
| 12 | Un regroupement déclenché il y a des heures sonnait chez tout nouveau membre (le document reste `active: true`). Pareil pour les pings. | Les alertes de plus de 2 min sont ignorées. | FAIT + VÉRIFIÉ (tests) |
| 13 | Membres fantômes : fermer l'onglet ou perdre le réseau laissait le membre « en ligne » pour toujours (le README parlait d'un heartbeat de 12 s qui n'existait pas). | Heartbeat 15 s, hors-ligne après 45 s sans signal. | FAIT + VÉRIFIÉ (tests) |
| 14 | Itinéraires : à chaque mise à jour GPS de n'importe quel membre, chaque téléphone redemandait l'itinéraire de tous les membres (N² requêtes toutes les 4 s). Quota GraphHopper gratuit épuisé en quelques minutes. | Cache par membre, nouvel itinéraire seulement après 25 m (soi) / 60 m (autres) ou si le RDV change. Réponses obsolètes ignorées. | FAIT, NON VÉRIFIÉ (APIs injoignables) |
| 15 | Le repli OSRM (`router.project-osrm.org`) n'a que le profil **voiture** : il renvoyait des trajets en voiture affichés « à pied ». | Serveur OSRM *foot* de FOSSGIS (`routing.openstreetmap.de/routed-foot`). | FAIT, NON VÉRIFIÉ |
| 16 | « RDV Central » : moyenne des positions présentée comme « minimisant la distance totale (Dijkstra) ». C'est faux : la moyenne minimise la somme des distances **au carré**, et il n'y a pas de Dijkstra. | Médiane géométrique (algorithme de Weiszfeld), qui minimise vraiment la distance totale. Un test le prouve sur un groupe avec un membre éloigné. | FAIT + VÉRIFIÉ (tests) |
| 17 | Écritures Firestore toutes les 4 s même immobile (≈ 900 écritures/heure/personne ; le quota gratuit de 20 000/jour tient ~22 personnes-heures). | Écriture seulement si déplacement ≥ 10 m, sinon heartbeat toutes les 15 s (immobile : 240 écritures/h au lieu de 900 ; en marchant : ~500/h). | FAIT + VÉRIFIÉ (tests) |
| 18 | Les notifications système utilisaient `new Notification()`, qui lève une erreur sur Chrome Android. Le README promettait des alertes sur téléphone verrouillé. | Service worker + `showNotification()`. README honnête : un vrai push (téléphone verrouillé) demande FCM, à la feuille de route. | FAIT, NON VÉRIFIÉ (à tester sur Android) |
| 19 | Un membre sans GPS était dessiné à une position **inventée** à côté de soi (aléatoire, qui sautait à chaque rendu). | Pas de marqueur sans GPS (le membre reste dans la liste). | FAIT, NON VÉRIFIÉ |
| 20 | Les étiquettes « ⚠️ Éloigné » ne se mettaient jamais à jour (créées une seule fois). | Mise à jour de l'infobulle à chaque changement. | FAIT, NON VÉRIFIÉ |
| 21 | GPS en `enableHighAccuracy: false` avec 5 s de timeout : position Wi-Fi/antenne (imprécise en médina) et statut « indisponible » au moindre timeout. | Haute précision, 20 s, les timeouts ne cassent plus le statut. | FAIT, NON VÉRIFIÉ |
| 22 | Mobile : le bouton « S'inscrire » sortait de l'écran (sélecteur de langue en double). Sur ordinateur, les contrôles flottants doublaient ceux du header. Le bouton des calques couvrait le zoom de la carte. | Corrigé. | FAIT + VÉRIFIÉ (captures) |
| 23 | « Connexion… » affiché indéfiniment quand Firebase est injoignable. | « Hors ligne » en rouge. | FAIT + VÉRIFIÉ (Playwright) |

## 3. Qualité du dépôt

| # | Avant | Après | Statut |
|---|---|---|---|
| 24 | `dist/`, `.firebase/` commités ; `src/deprecated/` (5 fichiers), `MeetingPointModal.jsx` et une modale d'auth dans `LandingPage.jsx` jamais utilisés (~1 700 lignes mortes) ; `database.rules.json` pour une Realtime Database non utilisée. | Supprimés. | FAIT + VÉRIFIÉ |
| 25 | Ni lint, ni tests, ni CI. | ESLint (React + hooks), 34 tests unitaires, 20 tests de règles, GitHub Actions (lint, tests, règles, build), déploiement auto optionnel. | FAIT + VÉRIFIÉ (sauf règles : CI) |
| 26 | Un seul bundle de 1,27 Mo (353 Ko gzip) téléchargé dès la landing. | Découpage : la landing charge ~110 Ko gzip, Firebase et Leaflet seulement à l'ouverture de la carte. | FAIT + VÉRIFIÉ (build) |
| 27 | `index.html` : `lang="en"`, titre seul, pas de description, d'icône ni d'aperçu de partage. | Meta SEO + Open Graph, favicon, icônes, manifest, `theme-color`. | FAIT + VÉRIFIÉ |
| 28 | Écran blanc en cas de crash React. | `ErrorBoundary` avec bouton « Relancer ». | FAIT + VÉRIFIÉ (build) |
| 29 | README : fichiers inexistants (`RegroupModal.jsx`), affirmations fausses (Dijkstra, alertes sur téléphone verrouillé, heartbeat 12 s). | README au format de PrintFlow / AYYUR : badges, captures, architecture réelle, modèle de données, sécurité, tests, déploiement, roadmap. | FAIT + VÉRIFIÉ |
| 30 | `version: 0.0.0`, pas de `.env.example`, pas de modèles d'issues/PR. | `1.0.0`, `.env.example` commenté, modèles GitHub. | FAIT + VÉRIFIÉ |

## 4. À FAIRE (toi), dans cet ordre

1. **Vérifier que la CI est verte** sur la branche, surtout le job *Firestore security rules*.
2. **Firebase Console > Authentication > Sign-in method** : vérifier que *Anonymous* et *Email/Password* sont activés.
3. **Déployer** : `npm run deploy` (hosting + règles en même temps : l'ancienne version de l'app ne fonctionne pas avec les nouvelles règles).
4. **Activer la suppression automatique (TTL)**, une fois :
   ```bash
   gcloud firestore fields ttls update expiresAt --collection-group=members  --enable-ttl --project=rifka-demo
   gcloud firestore fields ttls update expiresAt --collection-group=messages --enable-ttl --project=rifka-demo
   gcloud firestore fields ttls update expiresAt --collection-group=meta     --enable-ttl --project=rifka-demo
   gcloud firestore fields ttls update expiresAt --collection-group=sessions --enable-ttl --project=rifka-demo
   ```
5. **Purger les anciennes données** (créées avant le correctif, sans `expiresAt`) : Firestore Console > supprimer la collection `sessions`.
6. **GraphHopper** : révoquer l'ancienne clé (publique dans l'historique git et dans le site déployé). L'app n'en utilise plus ; pour un routage payant, passer par une fonction backend.
7. **Google Cloud Console > Credentials** : restreindre la clé API Firebase **par API** (Identity Toolkit, Token Service, Cloud Firestore), **pas par référent** : l'app Android l'utilise depuis `https://localhost` et en HTTP natif sans référent. Même logique pour GraphHopper : une clé restreinte au domaine bloquerait l'app.
8. **Tester sur deux téléphones** : rejoindre par QR, RDV, REGROUP, ping, chat, *Quitter*.
9. **Android** : créer la clé de signature et les 4 secrets GitHub (docs/ANDROID.md), puis faire la checklist « À tester sur un vrai téléphone ».
10. Choisir une **licence** (MIT si vous voulez que d'autres réutilisent le code).

## 5. Application Android (ajoutée le même jour)

Objectif : que le groupe continue de voir un membre quand son app est fermée ou son écran verrouillé, et que les alertes sonnent téléphone en poche. Impossible sur le web (le navigateur coupe le GPS en arrière-plan), d'où une app Capacitor qui réutilise tout le code React.

| # | Élément | Statut |
|---|---|---|
| 31 | Projet Capacitor 9 (`android/`), id `ma.rifqa.app`, icônes, écran de démarrage, icône de notification | FAIT, NON VÉRIFIÉ : l'APK n'a pas pu être compilé ici (SDK Android et Maven Google bloqués). Le workflow *Android APK* le compile. |
| 32 | Localisation en arrière-plan : service de premier plan + notification permanente, sans `ACCESS_BACKGROUND_LOCATION` | FAIT, NON VÉRIFIÉ (téléphone) |
| 33 | En arrière-plan : écritures et lecture des alertes via l'API REST Firestore en HTTP natif (contourne le ralentissement réseau de la WebView après 5 min) | FAIT, encodage vérifié par tests ; appel réel NON VÉRIFIÉ |
| 34 | Alertes REGROUP / ping en notifications système (son, vibration, écran verrouillé), dédoublonnées | FAIT, NON VÉRIFIÉ (téléphone) |
| 35 | Écran d'explication avant les permissions (exigence Google Play), bandeau « Réglages » si la localisation est refusée | FAIT + VÉRIFIÉ (simulation Playwright) |
| 36 | Liens d'invitation : toujours l'adresse publique (pas `localhost`), ouverture dans l'app (App Links), bouton Partager natif | FAIT ; App Links à finaliser avec `assetlinks.json` |
| 37 | L'app s'ouvre sur la connexion (pas la landing marketing) | FAIT + VÉRIFIÉ (simulation) |
| 38 | Workflow GitHub *Android APK* : APK à chaque push, signé si les secrets existent, joint aux releases `v*` | FAIT, NON VÉRIFIÉ (premier run à surveiller) |

**Le site web ne change pas de comportement** : tout le code natif est chargé à la demande, uniquement dans l'app (vérifié : build web et tests Playwright identiques).

## 6. Non traité (à discuter)

- **Nom** : le dépôt et l'URL disent *RIFKA*, l'app dit *RIFQA*. Choisir une seule orthographe.
- **Écran carte en français seulement**, alors que la landing a 4 langues : environ 60 chaînes à extraire vers `i18n.js`.
- **Styles inline** partout (composants de 300 à 800 lignes) : à migrer progressivement vers des fichiers CSS par composant ; aucun impact pour l'utilisateur.
- **Push pour le site web** : Firebase Cloud Messaging + Cloud Function, plan Blaze (l'app Android n'en a pas besoin).
- **iOS** : même code, mais il faut un Mac et un compte Apple Developer (99 $/an).
- **Google Play** : fiche, politique de confidentialité publique (obligatoire pour la localisation), vidéo de démonstration de l'usage en arrière-plan demandée par Google.
- **App Check** (reCAPTCHA Enterprise) pour bloquer les scripts qui utilisent la config Firebase publique.
- **Serveurs publics** (OSRM, Nominatim, Overpass) : usage léger uniquement. Pour un vrai lancement (ex. Coupe du monde 2030), il faut un serveur de routage à vous ou un plan payant.
