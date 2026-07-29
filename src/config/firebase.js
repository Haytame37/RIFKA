import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, addDoc, deleteDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, collection, serverTimestamp, query, orderBy, limit } from "firebase/firestore";
import { getAuth, signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile, onAuthStateChanged } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBbvvPccMUEnL9kS3RTn0TFWzzcuiTyJz0",
  authDomain: "rifka-demo.firebaseapp.com",
  projectId: "rifka-demo",
  storageBucket: "rifka-demo.firebasestorage.app",
  messagingSenderId: "827234412551",
  appId: "1:827234412551:web:edd0bb20db3e933b5fe2a2"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

export {
  db, auth,
  signInAnonymously, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile, onAuthStateChanged,
  doc, setDoc, addDoc, deleteDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, collection, serverTimestamp,
  query, orderBy, limit
};
