import { initializeApp } from "firebase/app";
import { Capacitor } from "@capacitor/core";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot,
  collection, getDocs, serverTimestamp, query, where, orderBy, limitToLast, arrayUnion, writeBatch,
} from "firebase/firestore";
import {
  getAuth, connectAuthEmulator, initializeAuth, indexedDBLocalPersistence, signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, onAuthStateChanged, deleteUser, sendEmailVerification, sendPasswordResetEmail,
} from "firebase/auth";

// The Firebase web config is NOT a secret: it ships in every browser bundle and only
// identifies the project. Data is protected by firestore.rules (and, optionally,
// App Check). Values can be overridden with VITE_FIREBASE_* variables to point a
// fork or a staging build at another project.
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || "AIzaSyBbvvPccMUEnL9kS3RTn0TFWzzcuiTyJz0",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "rifka-demo.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "rifka-demo",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "rifka-demo.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "827234412551",
  appId: env.VITE_FIREBASE_APP_ID || "1:827234412551:web:edd0bb20db3e933b5fe2a2",
};

const app = initializeApp(firebaseConfig);

// App Check (website): proves requests come from this site, not from a script reusing
// the public config. Off unless VITE_APPCHECK_SITE_KEY (reCAPTCHA v3) is set.
// Local development: set VITE_APPCHECK_DEBUG_TOKEN and register it in the console.
// Enforcement is a console switch for the owner; the Android app needs the Play
// Integrity provider first (docs/native-plan.md), so do not enforce before that.
if (env.VITE_APPCHECK_SITE_KEY && !Capacitor.isNativePlatform() && env.VITE_USE_EMULATORS !== "true") {
  if (env.DEV && env.VITE_APPCHECK_DEBUG_TOKEN) {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = env.VITE_APPCHECK_DEBUG_TOKEN === "true" ? true : env.VITE_APPCHECK_DEBUG_TOKEN;
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(env.VITE_APPCHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}
const db = getFirestore(app);
// In the Android app, use IndexedDB persistence directly: the default getAuth() also
// loads the popup/redirect resolver, which is useless in a WebView.
const auth = Capacitor.isNativePlatform()
  ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
  : getAuth(app);

// Local emulators for end-to-end tests (`npm run test:e2e`): never touch real data.
if (env.VITE_USE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export {
  firebaseConfig, app, db, auth,
  signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile,
  onAuthStateChanged, deleteUser, sendEmailVerification, sendPasswordResetEmail,
  doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, collection, getDocs, serverTimestamp,
  query, where, orderBy, limitToLast, arrayUnion, writeBatch,
};
