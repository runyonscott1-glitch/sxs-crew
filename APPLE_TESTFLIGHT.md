# SXS CREW — Apple App Store & TestFlight Launch Guide (No Mac Needed)

Your repo includes [`codemagic.yaml`](./codemagic.yaml), which builds, signs, and uploads **SXS CREW** (`com.sxscrew.app`) straight to **TestFlight** using Codemagic's free macOS cloud minutes (500 min/month free).

---

## Step 1 — Enroll in the Apple Developer Program ($99/year)
1. Go to https://developer.apple.com/programs/ and click **Enroll**.
2. Sign in with your Apple ID (enable Two-Factor Authentication if prompted).
3. Complete identity verification & the **$99/year** payment. *(Approval usually takes 24–48 hours.)*

---

## Step 2 — Register `com.sxscrew.app` in App Store Connect
1. Open https://appstoreconnect.apple.com → **Apps** → **+** → **New App**:
   - **Platform:** iOS
   - **Name:** `SXS CREW`
   - **Primary Language:** English (U.S.)
   - **Bundle ID:** `com.sxscrew.app` *(if missing, create it first at developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** → App IDs)*
   - **SKU:** `sxscrew-ios-001`
2. Create an **App Store Connect API Key** (lets Codemagic sign & upload automatically):
   - Go to **Users and Access → Integrations → App Store Connect API → Team Keys → Generate API Key**
   - Name: `Codemagic`, Access: **Admin**
   - Save your **Issuer ID**, **Key ID**, and download the **`.p8` file** (Apple only lets you download `.p8` once!).

---

## Step 3 — Connect Codemagic & Ship to TestFlight
1. Sign up free at https://codemagic.io using your GitHub account (`runyonscott1-glitch`).
2. Add your **`sxs-crew`** repository.
3. Go to **Teams → Personal Account → Integrations → Developer Portal → Manage keys → Add key**:
   - **Integration name:** `sxs_crew_asc` *(matches `codemagic.yaml` exactly!)*
   - Upload your **`.p8` file**, **Issuer ID**, and **Key ID**.
4. Open the **`sxs-crew`** app in Codemagic → click **Start new build** → pick **`sxs-crew-ios-testflight`**.
5. In ~6–10 minutes, Codemagic builds the signed `.ipa` with your 1024×1024 **SXS CREW** icon and GPS permissions and uploads it **straight to TestFlight**!

---

## Step 4 — Test on iPhones & Submit to the App Store
1. Install Apple's free **TestFlight** app on your iPhone — **SXS CREW** appears under your team within a few minutes. You can also share a public TestFlight beta link with up to **10,000 riders**.
2. When ready for the public App Store, open https://appstoreconnect.apple.com → **SXS CREW**:
   - **Privacy Policy URL:** `https://runyonscott1-glitch.github.io/sxs-crew/privacy.html`
   - **Terms / EULA URL (optional):** `https://runyonscott1-glitch.github.io/sxs-crew/terms.html`
   - **Description, Subtitle & Keywords:** Copy-paste from [`STORE_SUBMISSION.md`](./STORE_SUBMISSION.md)
   - **Screenshots:** Upload 3–5 iPhone screenshots (Mayday GPS Radar, Home Dashboard, Group Rides, Rider Profile)
   - **App Privacy answers:**
     - **Location → Precise Location:** Used for *App Functionality* only (not linked to tracking or ads).
     - **Contact Info / Email (if using Sign In):** Used for *App Functionality* only.
   - Click **Add for Review → Submit to App Review** (typically **1–3 days**).

> Tip: Do **not** include the `Demo:` simulator bar in your public listing screenshots — connect Live Sync (`LIVE SYNC ON`) before taking screenshots so the app looks production-ready!
