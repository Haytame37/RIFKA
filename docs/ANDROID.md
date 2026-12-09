# Application Android

L'app Android est le même code React que le site, emballé avec [Capacitor 9](https://capacitorjs.com).
Ce qu'elle apporte en plus du site :

| | Site web | App Android |
|---|---|---|
| Position partagée app ouverte | ✅ | ✅ |
| Position partagée **app fermée / écran verrouillé** | ❌ (le navigateur coupe le GPS) | ✅ service de premier plan + notification permanente |
| Alertes REGROUP / ping **téléphone dans la poche** | ❌ | ✅ notification avec son et vibration (≤ 15 s) |
| Lien d'invitation ouvre directement l'app | — | ✅ (après la configuration App Links ci-dessous) |
| Partage natif (WhatsApp, SMS…) | si le navigateur le permet | ✅ |

## Comment ça marche

1. En entrant dans un groupe, l'app affiche un écran d'explication (exigé par Google Play pour la localisation en arrière-plan), puis Android demande la permission de localisation et celle des notifications.
2. `@capacitor-community/background-geolocation` démarre un **service de premier plan** : Android garde le GPS actif et affiche la notification *« RIFQA partage votre position »* tant que vous êtes dans le groupe.
3. **App au premier plan** : tout passe par le SDK Firebase, comme sur le site.
4. **App en arrière-plan** : après ~5 min, Android ralentit le réseau de la WebView. Chaque position est donc écrite via l'**API REST de Firestore en HTTP natif** (`src/native/firestoreRest.js`), et à chaque battement (15 s) l'app lit les alertes du groupe pour afficher une notification système (`src/native/locationService.js`). Les mêmes règles de sécurité s'appliquent (jeton Firebase de l'utilisateur).
5. **« Quitter »** arrête le service, retire la notification et supprime la position.

La permission `ACCESS_BACKGROUND_LOCATION` n'est **pas** utilisée : le service démarre pendant que l'app est à l'écran, ce que Google Play préfère.

## Récupérer l'APK

Chaque push sur `main` lance le workflow **Android APK** :
GitHub > **Actions** > *Android APK* > dernier run > **Artifacts** > `rifqa-android`.
Sur un tag `v1.1.0`, l'APK est aussi joint à une **Release**.

Installer : ouvrir le `.apk` sur le téléphone et autoriser « installer des applications inconnues ».

> Sans clé de signature (ci-dessous), le workflow produit un APK *debug* signé avec une clé différente à chaque run : désinstaller l'ancienne version avant d'installer la nouvelle.

## Signer les versions (une seule fois)

```bash
keytool -genkeypair -v -keystore rifqa.jks -alias rifqa -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 rifqa.jks > rifqa.jks.b64
```

GitHub > Settings > Secrets and variables > Actions > *New repository secret* :

| Secret | Valeur |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | contenu de `rifqa.jks.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | mot de passe du keystore |
| `ANDROID_KEY_ALIAS` | `rifqa` |
| `ANDROID_KEY_PASSWORD` | mot de passe de la clé |

**Gardez `rifqa.jks` et ses mots de passe hors du dépôt, en lieu sûr.** Si cette clé est perdue, vous ne pourrez plus publier de mise à jour de l'app.

## Liens d'invitation qui ouvrent l'app (App Links)

Le manifeste déclare `https://rifka-demo.web.app`. Pour qu'Android ouvre l'app sans demander :

1. Récupérer l'empreinte SHA-256 de la clé : `keytool -list -v -keystore rifqa.jks -alias rifqa`
2. Créer `public/.well-known/assetlinks.json` :
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "ma.rifqa.app",
       "sha256_cert_fingerprints": ["AA:BB:…"]
     }
   }]
   ```
3. `npm run deploy`. Sans ce fichier, le lien ouvre le navigateur. On peut aussi l'activer à la main : Paramètres > Applications > RIFQA > Ouvrir par défaut.

## Développer en local

Prérequis : Node 24, JDK 21, Android Studio (SDK 37).

```bash
npm run android:sync   # build web + copie dans android/
npm run android:open   # ouvre Android Studio (Run ▶ sur un téléphone en USB)
npm run android:apk    # APK debug en ligne de commande
```

## À tester sur un vrai téléphone

- [ ] Rejoindre un groupe : écran d'explication, puis permission de localisation, puis de notifications.
- [ ] La notification « RIFQA partage votre position » apparaît.
- [ ] Verrouiller l'écran 10 min en marchant : la position avance sur un 2e téléphone.
- [ ] Téléphone verrouillé : REGROUP depuis le 2e téléphone fait sonner et vibrer en moins de 20 s.
- [ ] Ping, même chose.
- [ ] « Quitter » retire la notification, et le membre disparaît chez les autres.
- [ ] Refuser la localisation : le bandeau « Réglages » apparaît et ouvre les paramètres.
- [ ] Lien d'invitation reçu sur WhatsApp ouvre l'app (après App Links).

## Limites connues

- **Économie de batterie des constructeurs** (Xiaomi/MIUI, Oppo, Huawei, certains Samsung) : ils peuvent tuer même un service de premier plan. Si la position s'arrête écran verrouillé : Paramètres > Batterie > RIFQA > **Aucune restriction** (et « Démarrage automatique » sur Xiaomi).
- Le GPS haute précision en continu consomme de la batterie : c'est le prix du suivi de groupe. « Quitter » l'arrête.
- **iOS** n'est pas encore généré (il faut un Mac et un compte Apple Developer). Le code JS est prêt : `npx cap add ios`, puis les clés `Info.plist` du README du plugin.
- Clés restreintes par domaine (fournisseur de tuiles, clé API Firebase) : l'app parle depuis `https://localhost` ou en HTTP natif sans référent. Restreindre plutôt par API (voir AUDIT.md).
