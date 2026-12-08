import { initializeApp } from "firebase/app";
import { Capacitor } from "@capacitor/core";
import {
  getFirestore, doc, setDoc, addDoc, deleteDoc, onSnapshot, collection, serverTimestamp,
  query, orderBy, limitToLast,
} from "firebase/firestore";
import {
  getAuth, initializeAuth, indexedDBLocalPersistence, signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, onAuthStateChanged,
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
const db = getFirestore(app);
// In the Android app, use IndexedDB persistence directly: the default getAuth() also
// loads the popup/redirect resolver, which is useless in a WebView.
const auth = Capacitor.isNativePlatform()
  ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
  : getAuth(app);

export {
  firebaseConfig, db, auth,
  signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, onAuthStateChanged,
  doc, setDoc, addDoc, deleteDoc, onSnapshot, collection, serverTimestamp,
  query, orderBy, limitToLast,
};
