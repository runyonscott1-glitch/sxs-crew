/**
 * SXS CREW — Optional Default Firebase Web Config
 *
 * Leave null to keep per-device setup via the in-app "Firebase Sync" modal
 * (or 1-tap crew invite link: ?fb_cfg=<base64>).
 *
 * When you create a free Firebase Spark project at https://console.firebase.google.com:
 * Paste your public web config below (never commit a service account JSON!).
 */
window.SXS_FIREBASE_DEFAULT_CONFIG = null;
/*
Example:
window.SXS_FIREBASE_DEFAULT_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
*/
