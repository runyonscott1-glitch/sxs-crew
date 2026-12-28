# SXS CREW — Official Google Play & Apple App Store Launch Guide

This repo automates both native store builds in the cloud (`GitHub Actions`) — no Mac or Android Studio required to generate and verify them!

## Ready-to-Use Links & Assets
- **Live Web App (PWA):** `https://runyonscott1-glitch.github.io/sxs-crew/`
- **Privacy Policy & 911 Notice (Required by Apple & Google):** `https://runyonscott1-glitch.github.io/sxs-crew/privacy.html`
- **Terms of Service & EULA (Draft):** `https://runyonscott1-glitch.github.io/sxs-crew/terms.html`
- **App ID / Bundle ID:** `com.sxscrew.app`
- **1024×1024 Store Icon (RGB, no alpha):** `store-assets/app-icon-1024.png`
- **2732×2732 Splash Screen:** `store-assets/splash-2732.png`

---

## Copy-Paste Store Listing Text
- **App Name:** `SXS CREW`
- **Subtitle (Apple, 30 chars):** `United We Ride • Trail & SOS`
- **Short Description (Google Play, 80 chars):** `Mayday GPS alerts, group rides, fuel & local shops for SxS / UTV crews.`
- **Category:** `Navigation` or `Sports` (Secondary: `Social`)
- **Age Rating:** `13+` / `Teen` (user-generated posts)
- **Keywords (Apple):** `sxs,utv,rzr,dunes,offroad,mayday,gps,oregon dunes,florence,winchester bay,trail,crew`
- **Full Description:**
  > SXS CREW — United We Ride. Built for the Dirt.
  >
  > The all-brand community and rider-safety app for side-by-side (SxS / UTV) drivers, passengers, and riding crews.
  >
  > • Mayday Emergency & Live GPS Pinging: Capture your exact coordinates, see accuracy radius, view a live tactical radar pin, share one-tap Open Maps or SMS GPS links, and broadcast active alerts to nearby crew members — with clear offline queuing when signal drops.
  > • Group Rides & Passenger Seats: Browse Sand and Dirt rides, request a passenger seat or join with your own rig, and confirm plans together.
  > • Looking for Riders & Parts Wanted: Connect with drivers and passengers, swap drive belts, paddles, and trail leads.
  > • Riding Area Guides: Local lodging, non-ethanol fuel, and SXS shops for Oregon Dunes, Winchester Bay, Florence, Reedsport/Umpqua, Sand Lake, St. Anthony Dunes, Glamis, and Moab.
  >
  > Safety Notice: SXS CREW is a community coordination tool and does not replace 911, EMS, Search & Rescue, or a dedicated satellite SOS device.

---

## Part 1: Google Play Store ($25 one-time)
1. **Create your account:** https://play.google.com/console ($25 one-time registration + identity verification).
2. **Generate your upload keystore (one time, in a terminal):**
   ```bash
   keytool -genkey -v -keystore sxs-crew-release.keystore \
     -alias sxs-crew -keyalg RSA -keysize 2048 -validity 10000
   base64 -w 0 sxs-crew-release.keystore
   ```
   Save the 4 values in **GitHub Repo → Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`sxs-crew`)
   - `ANDROID_KEY_PASSWORD`
3. **Build your signed `.aab`:** Go to **Actions → Build Google Play Release (.aab) → Run workflow**, then download **`sxs-crew-google-play-aab`**.
4. **Upload in Play Console:** Create app (`SXS CREW`), upload `app-release.aab` to **Closed Testing**, paste the Privacy Policy URL & copy above, add 3–5 phone screenshots.
5. **14-Day Closed Test (required for new personal accounts):** Invite **12+ Android testers** who keep the app installed for 14 days, then click **Apply for Production**.

---

## Part 2: Apple App Store ($99/year)
1. **Enroll:** https://developer.apple.com/programs/ ($99/year, typically approved within 24–48 hours).
2. **Verify your iOS project builds cleanly:** Go to **Actions → Build Apple iOS Project (Xcode) → Run workflow** to build on macOS and download **`sxs-crew-ios-xcode-project`**.
3. **Upload to TestFlight / App Store Connect:**
   - **With a Mac:** Open `ios/App/App.xcworkspace` in Xcode → select your Team under **Signing & Capabilities** → **Product → Archive → Distribute App → App Store Connect**.
   - **Without a Mac:** Connect this GitHub repo to **Codemagic** (free macOS build minutes) or **VoltBuilder** to sign with your Apple Developer account and upload directly to TestFlight.
4. **Submit in App Store Connect:** https://appstoreconnect.apple.com — paste the Privacy Policy URL, listing text, 3–5 iPhone screenshots, and complete the App Privacy questionnaire (*Location: Precise Location — App Functionality, not used for tracking*). Typical Apple review: **1–3 days**.
