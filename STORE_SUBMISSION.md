# SXS CREW — Apple App Store & Google Play Submission Guide

This repository is packaged for **Capacitor 7** (`com.sxscrew.app`), turning the live **SXS CREW** web app into native **iOS (`.ipa`)** and **Android (`.aab` / `.apk`)** store apps.

## Ready-to-Use Assets & URLs
- **Live Web App (PWA):** `https://runyonscott1-glitch.github.io/sxs-crew/`
- **Privacy Policy & 911 Safety Notice URL:** `https://runyonscott1-glitch.github.io/sxs-crew/privacy.html`
- **App Store / Play Icon (1024×1024 RGB, no alpha):** `store-assets/app-icon-1024.png`
- **Splash Screen (2732×2732 RGB):** `store-assets/splash-2732.png`
- **Bundle / Application ID:** `com.sxscrew.app`

---

## Option A — Build an Android Test APK in the Cloud (Free, No PC Setup)
1. Open your repo on GitHub → **Actions** tab.
2. Click **Build Android APK** → **Run workflow**.
3. Wait ~3–5 minutes, then download the **`sxs-crew-android-debug-apk`** artifact onto an Android phone to install directly.

---

## Option B — Local Native Builds (iOS & Android)
```bash
npm install
npm run cap:add:ios       # requires macOS + Xcode
npm run cap:add:android   # requires Android Studio
npm run cap:sync          # rebuilds www/ and syncs to both native projects
```

### Required GPS Permissions (Copy-Paste)
**iOS (`ios/App/App/Info.plist`):**
```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>SXS CREW uses your GPS location to show your trail pin, share coordinates via Maps or SMS, and broadcast live Mayday alerts to your crew.</string>
```

**Android (`android/app/src/main/AndroidManifest.xml`):**
```xml
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
```

---

## Store Submission Checklist
### Before Submitting
- [ ] Replace any placeholder shop/camp phone numbers with real verified listings or remove unverified entries.
- [ ] Hide/remove the `Demo:` simulator bar for public builds (it automatically hides when Live Sync is connected).
- [ ] Keep the **911 Emergency Disclaimer** visible (already included in Mayday & `privacy.html`).
- [ ] Provide a support email address on your App Store / Google Play listing.
- [ ] Take 3–5 phone screenshots (`Mayday GPS Radar`, `Home Dashboard`, `Group Rides`, `Rider Profile`).

### Costs & Review Times
- **Apple App Store:** **$99/year** (Apple Developer Program). Typical review: **1–3 days**. Requires macOS/Xcode or a cloud builder like **Codemagic** / **Expo EAS**.
- **Google Play Store:** **$25 one-time** (Google Play Console). New personal accounts must run a **14-day closed test with at least 12 testers** before applying for public production access, followed by a few days of review.
