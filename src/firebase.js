import { initializeApp } from "firebase/app";
import { connectFirestoreEmulator } from "firebase/firestore";
import { connectAuthEmulator } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, writeBatch, Timestamp
} from "firebase/firestore";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence
} from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAG5kZogmGmW_n3gZVu4mC73eE8nz9Ky_k",
  authDomain: "colonia-de-ferias-c0a04.firebaseapp.com",
  projectId: "colonia-de-ferias-c0a04",
  storageBucket: "colonia-de-ferias-c0a04.firebasestorage.app",
  messagingSenderId: "719214045939",
  appId: "1:719214045939:web:35434a0105e0468c2c2586"
};

export const app = initializeApp(firebaseConfig);
let _db;
try {
  _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({}) }) });
} catch (e) {
  console.warn("Cache offline indisponível", e);
  _db = initializeFirestore(app, {});
}
export const db = _db;
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});
// Ambiente de teste local (emulador): abra com ?emu=1 em localhost.
export const EMU = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("emu");
if (EMU) { window.__tc = { db: _db, doc, getDoc, setDoc, getDocFromServer: null }; connectFirestoreEmulator(db, "127.0.0.1", 8085); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); }

export {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, writeBatch, Timestamp,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail
};

// Endereços (e-mails) com acesso de Administrador antes de qualquer cadastro.
// Precisa ser igual à lista em firestore.rules.
