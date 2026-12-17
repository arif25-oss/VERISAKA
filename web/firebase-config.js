/**
 * Konfigurasi Firebase Modular SDK untuk aplikasi Web Penilaian Keamanan Informasi (VERISAKA Web).
 * Terhubung ke proyek dan database Firestore bernama yang sama dengan aplikasi Android,
 * dengan identitas Web App terpisah serta proteksi Firebase App Check (Fraud Defense / reCAPTCHA Enterprise).
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  ReCaptchaEnterpriseProvider,
  initializeAppCheck
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app-check.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

/**
 * Konfigurasi resmi VERISAKA Web App dari Firebase Console (terpisah dari Android API Key).
 */
export const firebaseConfig = {
  apiKey: "AIzaSyBJRyugykjJhtQ4O-6MZPkdgtjmLhDj4DM",
  authDomain: "gen-lang-client-0241660854.firebaseapp.com",
  projectId: "gen-lang-client-0241660854",
  storageBucket: "gen-lang-client-0241660854.firebasestorage.app",
  messagingSenderId: "767522562679",
  appId: "1:767522562679:web:4acbcd97fba50a5532dc72"
};

/**
 * ID database Firestore bernama sesuai firebase.json dan aplikasi Android.
 */
export const FIRESTORE_DATABASE_ID =
  "ai-studio-android-penilaia-cc642e30-2686-4331-93ba-9f7f105f88d3";

/**
 * Site Key publik Google Cloud Fraud Defense (reCAPTCHA Enterprise) untuk Firebase App Check Web.
 */
export const RECAPTCHA_ENTERPRISE_SITE_KEY = "6LewBEouAAAAANRvmTz2rRAZIMufpUdFx9pls495";

/** Inisialisasi instance Firebase App, App Check, Auth, dan Firestore. */
export const firebaseApp = initializeApp(firebaseConfig);

export const appCheck =
  typeof window !== "undefined" && RECAPTCHA_ENTERPRISE_SITE_KEY
    ? initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      })
    : null;

export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp, FIRESTORE_DATABASE_ID);
export const googleProvider = new GoogleAuthProvider();
