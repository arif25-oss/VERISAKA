/**
 * Konfigurasi Firebase Modular SDK untuk aplikasi Web Penilaian Keamanan Informasi.
 * Terhubung ke proyek dan database Firestore bernama yang sama persis dengan aplikasi Android.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

/**
 * Konfigurasi proyek Firebase diambil langsung dari app/google-services.json.
 */
export const firebaseConfig = {
  apiKey: "AIzaSyCh_Pa0W08F-_ErA2syfBKRZvseZ4VlpEg",
  authDomain: "gen-lang-client-0241660854.firebaseapp.com",
  projectId: "gen-lang-client-0241660854",
  storageBucket: "gen-lang-client-0241660854.firebasestorage.app",
  messagingSenderId: "767522562679",
  appId: "1:767522562679:android:3499211c6cfcb56b32dc72"
};

/**
 * ID database Firestore bernama sesuai firebase_applet_config.xml pada aplikasi Android.
 */
export const FIRESTORE_DATABASE_ID =
  "ai-studio-android-penilaia-cc642e30-2686-4331-93ba-9f7f105f88d3";

/** Inisialisasi instance Firebase App, Auth, dan Firestore. */
export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp, FIRESTORE_DATABASE_ID);
export const googleProvider = new GoogleAuthProvider();
