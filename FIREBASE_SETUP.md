# SXS CREW — Firebase Setup Guide (Free Spark Plan, $0/month)

SXS CREW uses **Firebase Authentication** (Email/Password) and **Cloud Firestore** on Firebase's **free Spark plan** — **no credit card or paid Blaze plan required.**

> **Paid Services Rule:** Do **not** upgrade to the Blaze plan unless you explicitly decide to add paid extras later (like Cloud Functions or SMS gateways). Everything in this app works on the free Spark tier.

---

## Step 1 — Create Your Free Firebase Project (~2 min)
1. Go to https://console.firebase.google.com and click **Create a project**.
2. Name it **`sxs-crew`** (you can disable Google Analytics to keep it simple & privacy-friendly).
3. Keep the project on the **Spark (Free)** plan.

---

## Step 2 — Turn On Authentication & Firestore
1. **Authentication → Get started → Sign-in method:** Enable **Email/Password** and click **Save**.
2. **Firestore Database → Create database:**
   - Choose location (e.g., `us-west1` Oregon — closest to Oregon Dunes!).
   - Start in **Production mode**, then open the **Rules** tab, paste the entire contents of [`firestore.rules`](./firestore.rules), and click **Publish**.
3. **Authentication → Settings → Authorized domains:**
   - Add **`runyonscott1-glitch.github.io`** (so live sign-in works from your GitHub Pages HTTPS link!).

---

## Step 3 — Grab Your Public Web App Config
1. Click the **gear icon → Project settings → General → Your apps → Web (`</>`)**.
2. Register app name **`SXS CREW Web`** (no paid features needed).
3. Copy the **`firebaseConfig`** object (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
   *(These Firebase Web config values are public client identifiers — data protection comes from [`firestore.rules`](./firestore.rules), NOT hiding the web config.)*

---

## Step 4 — Connect It Inside SXS CREW (2 ways)
- **Fastest (in-app, no code editing):**
  1. Open **https://runyonscott1-glitch.github.io/sxs-crew/**
  2. Tap **Firebase** (top bar) or **Profile → Firebase Crew Sync**
  3. Paste your `firebaseConfig` JSON (or fill in the fields) and tap **Save & Connect**.
  4. Tap **Copy 1-Tap Crew Link** to text friends — opening it connects their phones automatically!
- **Optional (baked into repo for all visitors):**
  Paste your config into `backend/firebase-config.js` and push to GitHub (no secrets involved; never commit a service account JSON!).

---

## Privacy Architecture Summary
| Collection | Who Can Read | Who Can Write | Private Data Protected? |
| :--- | :--- | :--- | :--- |
| `users_private/{uid}` | **Owner ONLY** | **Owner ONLY** | Stores `email`, `emergencyContactName`, `emergencyContactPhone`, `vhfChannel`, `safetyGearItems`, private last GPS |
| `rider_profiles/{uid}` | Signed-in crew | **Owner ONLY** | **Rules block** `email`, `phone`, `emergencyContact*`, and any `approxLat`/`approxLng` when `shareLocation == false` |
| `group_rides/{rideId}` | Public/crew | Host (edit/delete) | `hostUid` is immutable |
| `ride_requests/{id}` | **Requester & Host ONLY** | Requester creates; Host confirms/declines | Private between passenger & driver |
| `mayday_alerts/{id}` | Signed-in crew | Creator & crew ack | GPS coords omitted unless `locationShared == true` |
