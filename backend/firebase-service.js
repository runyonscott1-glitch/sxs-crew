/**
 * SXS CREW — Firebase Modular SDK v11 Service (Auth + Cloud Firestore)
 *
 * Privacy-first design:
 *  - rider_profiles/{uid}  : Public crew card ONLY (never email/phone/emergency contact;
 *                            approxLat/approxLng removed whenever shareLocation === false)
 *  - users_private/{uid}   : Strictly owner-only (email, emergency contact, gear, private GPS)
 *  - group_rides/{id}      : Discoverable rides; hostUid immutable; owner controls delete
 *  - ride_requests/{id}    : Private between requester and ride host
 *  - mayday_alerts/{id}    : GPS coords only stored when locationShared === true
 *
 * Works seamlessly on Firebase Spark (free) plan. Zero paid services required.
 */
(function () {
  const FB_VERSION = "11.1.0";
  const CFG_KEY = "sxs_firebase_cfg";

  let sdk = null;
  let fbApp = null;
  let fbAuth = null;
  let fbDb = null;
  let currentUser = null;
  let authListeners = [];
  let unsubs = [];

  function parseConfigInput(input) {
    if (!input) return null;
    let obj = input;
    if (typeof input === "string") {
      const trimmed = input.trim();
      // Support pasting full `const firebaseConfig = { ... };` snippets safely by extracting JSON-like object
      try {
        obj = JSON.parse(trimmed);
      } catch {
        // Convert relaxed JS object literal keys/quotes safely (no eval!)
        const brace = trimmed.match(/\{[\s\S]*\}/);
        if (!brace) throw new Error("Paste valid firebaseConfig JSON containing apiKey, authDomain, and projectId.");
        const normalized = brace[0]
          .replace(/\/\/.*$/gm, "")
          .replace(/,\s*([}\]])/g, "$1")
          .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
          .replace(/'/g, '"');
        obj = JSON.parse(normalized);
      }
    }
    if (!obj || typeof obj !== "object") throw new Error("Invalid Firebase configuration object.");
    const required = ["apiKey", "authDomain", "projectId"];
    for (const k of required) {
      if (!obj[k] || typeof obj[k] !== "string" || !obj[k].trim()) {
        throw new Error(`Missing required Firebase field: ${k}`);
      }
    }
    return {
      apiKey: obj.apiKey.trim(),
      authDomain: obj.authDomain.trim(),
      projectId: obj.projectId.trim(),
      storageBucket: obj.storageBucket ? String(obj.storageBucket).trim() : "",
      messagingSenderId: obj.messagingSenderId ? String(obj.messagingSenderId).trim() : "",
      appId: obj.appId ? String(obj.appId).trim() : ""
    };
  }

  function decodeBase64Url(str) {
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
    return atob(b64 + pad);
  }

  function encodeBase64Url(str) {
    return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function loadCfg() {
    // 1. One-tap crew invite link (?fb_cfg=...)
    try {
      const params = new URLSearchParams(window.location.search);
      const encoded = params.get("fb_cfg");
      if (encoded) {
        const cfg = parseConfigInput(decodeBase64Url(encoded));
        localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
        const clean = window.location.origin + window.location.pathname + window.location.hash;
        window.history.replaceState({}, "", clean);
        return cfg;
      }
    } catch {}

    // 2. Saved in-app config
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        return parseConfigInput(raw);
      }
    } catch {}

    // 3. Optional repo default
    if (window.SXS_FIREBASE_DEFAULT_CONFIG) {
      try { return parseConfigInput(window.SXS_FIREBASE_DEFAULT_CONFIG); } catch {}
    }
    return null;
  }

  async function ensureSdk() {
    const cfg = loadCfg();
    if (!cfg) throw new Error("Firebase is not connected yet.");
    if (fbApp && fbAuth && fbDb && sdk) {
      return { sdk, app: fbApp, auth: fbAuth, db: fbDb, cfg };
    }
    const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`)
    ]);
    sdk = { ...appMod, ...authMod, ...fsMod };
    fbApp = sdk.getApps && sdk.getApps().length ? sdk.getApps()[0] : sdk.initializeApp(cfg);
    fbAuth = sdk.getAuth(fbApp);
    fbDb = sdk.getFirestore(fbApp);
    sdk.onAuthStateChanged(fbAuth, (user) => {
      currentUser = user || null;
      authListeners.forEach((fn) => {
        try { fn(currentUser); } catch {}
      });
    });
    return { sdk, app: fbApp, auth: fbAuth, db: fbDb, cfg };
  }

  function clearSubscriptions() {
    unsubs.forEach((u) => { try { u(); } catch {} });
    unsubs = [];
  }

  function mapAuthError(err) {
    const code = err && err.code ? err.code : "";
    const map = {
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/missing-password": "Please enter your password.",
      "auth/weak-password": "Password must be at least 6 characters.",
      "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/user-not-found": "No account found with that email.",
      "auth/wrong-password": "Incorrect password.",
      "auth/too-many-requests": "Too many attempts — wait a moment and try again.",
      "auth/requires-recent-login": "For security, sign out and sign back in before deleting your account.",
      "auth/unauthorized-domain": "Add this domain to Firebase Console → Authentication → Settings → Authorized domains."
    };
    return map[code] || (err && err.message) || "Authentication error.";
  }

  function tsToIso(val) {
    if (!val) return new Date().toISOString();
    if (typeof val === "string") return val;
    if (typeof val.toDate === "function") return val.toDate().toISOString();
    return new Date().toISOString();
  }

  function approxRound(num) {
    // Round to ~0.01 deg (~0.7 mi) for optional crew-level location sharing privacy
    return Math.round(Number(num) * 100) / 100;
  }

  function sanitizeCustomSong(raw) {
    if (!raw || typeof raw !== "object") return null;
    const title = String(raw.title || "").trim().slice(0, 80);
    if (!title) return null;
    const artist = String(raw.artist || "").trim().slice(0, 80);
    let safeUrl = "";
    const candidate = String(raw.url || "").trim().slice(0, 300);
    if (candidate) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === "https:") safeUrl = parsed.toString().slice(0, 300);
      } catch {}
    }
    const allowedProviders = ["spotify", "apple", "youtube", "soundcloud", "link", ""];
    const provider = allowedProviders.includes(String(raw.provider || "")) ? String(raw.provider || "") : (safeUrl ? "link" : "");
    return { title, artist, url: safeUrl, provider };
  }

  window.SXS_FIREBASE = {
    getConfig() {
      return loadCfg();
    },

    isConfigured() {
      return !!loadCfg();
    },

    saveConfig(input) {
      const cfg = parseConfigInput(input);
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      // Reset cached app so next call binds to the newly saved project
      clearSubscriptions();
      fbApp = null; fbAuth = null; fbDb = null; sdk = null;
      return cfg;
    },

    clearConfig() {
      clearSubscriptions();
      localStorage.removeItem(CFG_KEY);
      fbApp = null; fbAuth = null; fbDb = null; sdk = null;
      currentUser = null;
      authListeners.forEach((fn) => { try { fn(null); } catch {} });
    },

    getShareUrl() {
      const cfg = loadCfg();
      if (!cfg) return "";
      const base = window.location.origin + window.location.pathname;
      return `${base}?fb_cfg=${encodeURIComponent(encodeBase64Url(JSON.stringify(cfg)))}`;
    },

    getCurrentUser() {
      if (fbAuth && fbAuth.currentUser) return fbAuth.currentUser;
      return currentUser;
    },

    onAuthChange(cb) {
      if (typeof cb === "function") authListeners.push(cb);
    },

    async init() {
      if (!this.isConfigured()) return false;
      await ensureSdk();
      return true;
    },

    async testConnection() {
      const { sdk: s, db } = await ensureSdk();
      const q = s.query(s.collection(db, "group_rides"), s.limit(1));
      await s.getDocs(q);
      return { ok: true, projectId: loadCfg().projectId };
    },

    // --- Authentication ---
    async signUp(email, password, profile) {
      const { sdk: s, auth } = await ensureSdk();
      try {
        const cred = await s.createUserWithEmailAndPassword(auth, email.trim(), password);
        if (profile && profile.name) {
          await s.updateProfile(cred.user, { displayName: String(profile.name).trim().slice(0, 60) }).catch(() => {});
        }
        currentUser = cred.user;
        await this.savePublicProfile(profile || { name: "Rider" });
        await this.savePrivateProfile({ email: cred.user.email || email.trim() });
        return cred.user;
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },

    async signIn(email, password) {
      const { sdk: s, auth } = await ensureSdk();
      try {
        const cred = await s.signInWithEmailAndPassword(auth, email.trim(), password);
        currentUser = cred.user;
        return cred.user;
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },

    async sendPasswordReset(email) {
      const { sdk: s, auth } = await ensureSdk();
      try {
        await s.sendPasswordResetEmail(auth, email.trim());
        return true;
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },

    async signOut() {
      clearSubscriptions();
      if (!fbAuth) return;
      await sdk.signOut(fbAuth);
      currentUser = null;
    },

    async deleteAccount() {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in first to delete your account.");
      try {
        // Delete private & public profile docs first while still authenticated
        await s.deleteDoc(s.doc(db, "users_private", user.uid)).catch(() => {});
        await s.deleteDoc(s.doc(db, "rider_profiles", user.uid)).catch(() => {});
        await s.deleteUser(user);
        clearSubscriptions();
        currentUser = null;
        return { deletedAuth: true };
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },

    // --- Rider Profiles (strict public vs private separation) ---
    async savePublicProfile(profile, coordsIfOptedIn = null) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) return null;
      const shareLoc = !!profile.shareLocation;
      const docData = {
        uid: user.uid,
        name: String(profile.name || "Rider").trim().slice(0, 60) || "Rider",
        city: String(profile.city || "").trim().slice(0, 60),
        state: String(profile.state || "OR").trim().slice(0, 10),
        stateFull: String(profile.stateFull || profile.state || "Oregon").trim().slice(0, 40),
        homeArea: String(profile.homeArea || "Oregon Dunes").trim().slice(0, 60),
        role: profile.role === "Passenger" ? "Passenger" : "Driver",
        machine: String(profile.machine || "").trim().slice(0, 80),
        machineYear: String(profile.machineYear || "").trim().slice(0, 8),
        machineMake: String(profile.machineMake || "").trim().slice(0, 40),
        machineModel: String(profile.machineModel || "").trim().slice(0, 60),
        sand: !!profile.sand,
        dirt: !!profile.dirt,
        lookingBuddy: !!profile.lookingBuddy,
        shareLocation: shareLoc,
        songId: String(profile.songId || "throttle"),
        customSong: sanitizeCustomSong(profile.customSong),
        updatedAt: s.serverTimestamp()
      };
      const relStatus = (profile.relationshipStatus === "Single" || profile.relationshipStatus === "Married")
        ? profile.relationshipStatus
        : "";
      // Only store status when rider explicitly chooses Single or Married
      if (relStatus) {
        docData.relationshipStatus = relStatus;
      } else {
        docData.relationshipStatus = s.deleteField();
      }
      // Only attach coarse approximate coords when rider explicitly opts into location sharing!
      if (shareLoc && coordsIfOptedIn && typeof coordsIfOptedIn.lat === "number" && typeof coordsIfOptedIn.lng === "number") {
        docData.approxLat = approxRound(coordsIfOptedIn.lat);
        docData.approxLng = approxRound(coordsIfOptedIn.lng);
      } else if (!shareLoc) {
        docData.approxLat = s.deleteField();
        docData.approxLng = s.deleteField();
      }
      await s.setDoc(s.doc(db, "rider_profiles", user.uid), docData, { merge: true });
      return docData;
    },

    async savePrivateProfile(privateData) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) return null;
      const payload = {
        email: user.email || "",
        updatedAt: s.serverTimestamp()
      };
      if (privateData.emergencyContactName !== undefined) payload.emergencyContactName = String(privateData.emergencyContactName || "").trim().slice(0, 60);
      if (privateData.emergencyContactPhone !== undefined) payload.emergencyContactPhone = String(privateData.emergencyContactPhone || "").trim().slice(0, 30);
      if (privateData.vhfChannel !== undefined) payload.vhfChannel = String(privateData.vhfChannel || "CH 4").trim().slice(0, 40);
      if (Array.isArray(privateData.safetyGearItems)) payload.safetyGearItems = privateData.safetyGearItems.slice(0, 20);
      await s.setDoc(s.doc(db, "users_private", user.uid), payload, { merge: true });
      return payload;
    },

    async fetchMyProfiles() {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) return { publicProfile: null, privateProfile: null };
      const [pubSnap, privSnap] = await Promise.all([
        s.getDoc(s.doc(db, "rider_profiles", user.uid)),
        s.getDoc(s.doc(db, "users_private", user.uid))
      ]);
      return {
        publicProfile: pubSnap.exists() ? pubSnap.data() : null,
        privateProfile: privSnap.exists() ? privSnap.data() : null
      };
    },

    async subscribeCrewRiders(cb) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) return () => {};
      const q = s.query(s.collection(db, "rider_profiles"), s.limit(50));
      const unsub = s.onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const terrain = [];
          if (d.sand) terrain.push("Sand");
          if (d.dirt) terrain.push("Dirt");
          list.push({
            id: docSnap.id,
            _cloud: true,
            name: d.name || "Rider",
            city: [d.city, d.state].filter(Boolean).join(", ") || d.homeArea || "Oregon Dunes",
            role: d.role || "Driver",
            machine: d.machine || (d.role === "Passenger" ? "Passenger" : "SxS"),
            terrain: terrain.length ? terrain : ["Sand"],
            bio: d.lookingBuddy ? `Looking for a riding buddy near ${d.homeArea || "Oregon Dunes"}.` : `Rides ${d.homeArea || "Oregon Dunes"}.`,
            lookingBuddy: !!d.lookingBuddy,
            relationshipStatus: (d.relationshipStatus === "Single" || d.relationshipStatus === "Married") ? d.relationshipStatus : "",
            shareLocation: !!d.shareLocation,
            approxLat: d.shareLocation ? d.approxLat : undefined,
            approxLng: d.shareLocation ? d.approxLng : undefined,
            songId: String(d.songId || "none"),
            customSong: sanitizeCustomSong(d.customSong),
            invited: false
          });
        });
        cb(list);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    // --- Group Rides & Private Seat Requests ---
    async subscribeGroupRides(cb) {
      const { sdk: s, db } = await ensureSdk();
      const q = s.query(s.collection(db, "group_rides"), s.orderBy("createdAt", "desc"), s.limit(50));
      const unsub = s.onSnapshot(q, (snap) => {
        const rides = [];
        snap.forEach((docSnap) => {
          const r = docSnap.data();
          rides.push({
            id: docSnap.id,
            _cloud: true,
            hostUid: r.hostUid,
            area: r.area,
            title: r.title,
            host: r.host,
            hostMachine: r.hostMachine || "SxS",
            when: r.when,
            meet: r.meet,
            style: r.style || "Crew Cruise",
            terrain: r.terrain || "Sand",
            openSeats: Number(r.openSeats) || 0,
            rigsGoing: Number(r.rigsGoing) || 1,
            forecast: r.forecast || "",
            notes: r.notes || "",
            createdAt: tsToIso(r.createdAt)
          });
        });
        cb(rides);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    async createGroupRide(ride) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to host a live group ride.");
      const ref = await s.addDoc(s.collection(db, "group_rides"), {
        hostUid: user.uid,
        area: String(ride.area || "Oregon Dunes"),
        title: String(ride.title || "Crew Ride").trim().slice(0, 100),
        host: String(ride.host || "Rider").trim().slice(0, 60),
        hostMachine: String(ride.hostMachine || "").trim().slice(0, 80),
        when: String(ride.when || "Sat · 9:00 AM").trim().slice(0, 60),
        meet: String(ride.meet || "Staging Lot").trim().slice(0, 100),
        style: String(ride.style || "Crew Cruise").trim().slice(0, 60),
        terrain: ride.terrain === "Dirt" ? "Dirt" : "Sand",
        openSeats: Math.max(0, Math.min(12, Number(ride.openSeats) || 0)),
        rigsGoing: 1,
        forecast: String(ride.forecast || "").slice(0, 80),
        notes: String(ride.notes || "").trim().slice(0, 400),
        createdAt: s.serverTimestamp(),
        updatedAt: s.serverTimestamp()
      });
      return ref.id;
    },

    async deleteGroupRide(rideId) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) throw new Error("Sign in first.");
      await s.deleteDoc(s.doc(db, "group_rides", rideId));
    },

    async createRideRequest(ride, profile, kind = "seat") {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to request a seat.");
      const ref = await s.addDoc(s.collection(db, "ride_requests"), {
        rideId: ride.id,
        hostUid: ride.hostUid,
        requesterUid: user.uid,
        requesterName: String(profile.name || "Rider").trim().slice(0, 60),
        requesterMachine: String(profile.machine || "").trim().slice(0, 80),
        kind: kind === "rig" ? "rig" : "seat",
        status: kind === "rig" ? "confirmed" : "pending",
        createdAt: s.serverTimestamp(),
        updatedAt: s.serverTimestamp()
      });
      if (kind === "rig") {
        await s.updateDoc(s.doc(db, "group_rides", ride.id), {
          rigsGoing: (Number(ride.rigsGoing) || 1) + 1,
          updatedAt: s.serverTimestamp()
        });
      }
      return ref.id;
    },

    async fetchRideRequests(ride) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user || !ride || !ride.id) return [];
      const isHost = ride.hostUid === user.uid;
      const q = isHost
        ? s.query(s.collection(db, "ride_requests"), s.where("rideId", "==", ride.id), s.where("hostUid", "==", user.uid))
        : s.query(s.collection(db, "ride_requests"), s.where("rideId", "==", ride.id), s.where("requesterUid", "==", user.uid));
      const snap = await s.getDocs(q);
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out;
    },

    async respondToRideRequest(reqId, status, ride) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) throw new Error("Sign in first.");
      await s.updateDoc(s.doc(db, "ride_requests", reqId), {
        status,
        updatedAt: s.serverTimestamp()
      });
      if (status === "confirmed" && ride && ride.id) {
        await s.updateDoc(s.doc(db, "group_rides", ride.id), {
          openSeats: Math.max(0, (Number(ride.openSeats) || 0) - 1),
          updatedAt: s.serverTimestamp()
        });
      }
    },

    async cancelRideRequest(reqId) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) throw new Error("Sign in first.");
      await s.deleteDoc(s.doc(db, "ride_requests", reqId));
    },

    // --- Mayday Alerts (Optional GPS Location Sharing!) ---
    async sendMaydayPing(alertIdExisting, ping, maydayState, profile, area, shareLocation) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to broadcast live Mayday alerts to your crew.");
      const includeCoords = !!shareLocation && typeof ping.lat === "number" && typeof ping.lng === "number";
      let alertId = alertIdExisting || null;
      if (!alertId) {
        const ref = await s.addDoc(s.collection(db, "mayday_alerts"), {
          uid: user.uid,
          riderName: String(profile.name || "Rider").slice(0, 60),
          machine: String(profile.machine || "SxS").slice(0, 80),
          ridingArea: String(area || "Oregon Dunes").slice(0, 60),
          issue: String(maydayState.issue || "Breakdown / Belt").slice(0, 60),
          ridersCount: Math.max(1, Math.min(12, Number(maydayState.riders) || 1)),
          note: String(maydayState.note || "").slice(0, 240),
          vhfChannel: String((maydayState.safetyGear && maydayState.safetyGear.vhfChannel) || "CH 4").slice(0, 40),
          status: "submitted",
          locationShared: includeCoords,
          lat: includeCoords ? ping.lat : null,
          lng: includeCoords ? ping.lng : null,
          accuracyM: includeCoords ? Math.round(ping.accM || 12) : null,
          createdAt: s.serverTimestamp(),
          updatedAt: s.serverTimestamp()
        });
        alertId = ref.id;
      } else {
        await s.updateDoc(s.doc(db, "mayday_alerts", alertId), {
          locationShared: includeCoords,
          lat: includeCoords ? ping.lat : null,
          lng: includeCoords ? ping.lng : null,
          accuracyM: includeCoords ? Math.round(ping.accM || 12) : null,
          updatedAt: s.serverTimestamp()
        });
      }
      await s.addDoc(s.collection(db, "mayday_alerts", alertId, "pings"), {
        uid: user.uid,
        locationShared: includeCoords,
        lat: includeCoords ? ping.lat : null,
        lng: includeCoords ? ping.lng : null,
        accuracyM: includeCoords ? Math.round(ping.accM || 12) : null,
        recordedAt: s.serverTimestamp()
      });
      return alertId;
    },

    async subscribeActiveMaydays(cb) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) return () => {};
      const q = s.query(
        s.collection(db, "mayday_alerts"),
        s.where("status", "in", ["submitted", "acknowledged"]),
        s.orderBy("updatedAt", "desc"),
        s.limit(25)
      );
      const unsub = s.onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            uid: d.uid,
            rider_name: d.riderName,
            machine: d.machine,
            riding_area: d.ridingArea,
            issue: d.issue,
            riders_count: d.ridersCount,
            note: d.note,
            vhf_channel: d.vhfChannel,
            status: d.status,
            locationShared: !!d.locationShared,
            last_lat: d.locationShared ? d.lat : null,
            last_lng: d.locationShared ? d.lng : null,
            last_accuracy_m: d.locationShared ? d.accuracyM : null
          });
        });
        cb(list);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    async acknowledgeMayday(alertId, profile, etaMinutes, message) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to acknowledge a Mayday alert.");
      await s.addDoc(s.collection(db, "mayday_alerts", alertId, "acks"), {
        responderUid: user.uid,
        responderName: String(profile.name || "Crew Rider").slice(0, 60),
        responderMachine: String(profile.machine || "SxS").slice(0, 80),
        etaMinutes: Number(etaMinutes) || 10,
        message: String(message || "").slice(0, 280),
        createdAt: s.serverTimestamp()
      });
      await s.updateDoc(s.doc(db, "mayday_alerts", alertId), {
        status: "acknowledged",
        updatedAt: s.serverTimestamp()
      });
    },

    async postMaydayMessage(alertId, profile, text) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) return;
      await s.addDoc(s.collection(db, "mayday_alerts", alertId, "acks"), {
        responderUid: user.uid,
        responderName: String(profile.name || "Rider").slice(0, 60),
        responderMachine: String(profile.machine || "SxS").slice(0, 80),
        etaMinutes: null,
        message: String(text || "").slice(0, 280),
        createdAt: s.serverTimestamp()
      });
    },

    async fetchMaydayAcks(alertId) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser || !alertId) return [];
      const q = s.query(s.collection(db, "mayday_alerts", alertId, "acks"), s.orderBy("createdAt", "asc"), s.limit(50));
      const snap = await s.getDocs(q);
      const out = [];
      snap.forEach((d) => {
        const x = d.data();
        out.push({
          id: d.id,
          responder_name: x.responderName,
          responder_machine: x.responderMachine,
          eta_minutes: x.etaMinutes,
          message: x.message,
          created_at: tsToIso(x.createdAt)
        });
      });
      return out;
    },

    async resolveMayday(alertId) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser || !alertId) return;
      await s.updateDoc(s.doc(db, "mayday_alerts", alertId), {
        status: "resolved",
        updatedAt: s.serverTimestamp()
      });
    },

    // --- Parts Wanted ---
    async subscribeParts(cb) {
      const { sdk: s, db } = await ensureSdk();
      const q = s.query(s.collection(db, "parts_wanted"), s.orderBy("createdAt", "desc"), s.limit(40));
      const unsub = s.onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((d) => {
          const p = d.data();
          list.push({ id: d.id, _cloud: true, ownerUid: p.ownerUid, area: p.area, cat: p.cat, title: p.title, by: p.by, urgency: p.urgency, note: p.note, leads: Number(p.leads) || 0, myLead: p.myLead || "" });
        });
        cb(list);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    async createPart(part) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to post a part request.");
      const ref = await s.addDoc(s.collection(db, "parts_wanted"), {
        ownerUid: user.uid,
        area: part.area,
        cat: part.cat || "Drivetrain",
        title: String(part.title || "").trim().slice(0, 120),
        by: String(part.by || "Rider").trim().slice(0, 60),
        urgency: part.urgency || "This Weekend",
        note: String(part.note || "").trim().slice(0, 300),
        leads: 0,
        myLead: "",
        createdAt: s.serverTimestamp(),
        updatedAt: s.serverTimestamp()
      });
      return ref.id;
    },

    async addPartLead(partId, nextLeads, leadText) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) throw new Error("Sign in to send a parts lead.");
      await s.updateDoc(s.doc(db, "parts_wanted", partId), {
        leads: Math.max(1, Number(nextLeads) || 1),
        myLead: String(leadText || "").trim().slice(0, 240),
        updatedAt: s.serverTimestamp()
      });
    },

    // --- Community Feed ---
    async subscribePosts(cb) {
      const { sdk: s, db } = await ensureSdk();
      const q = s.query(s.collection(db, "community_posts"), s.orderBy("createdAt", "desc"), s.limit(40));
      const unsub = s.onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((d) => {
          const f = d.data();
          list.push({
            id: d.id,
            _cloud: true,
            authorUid: f.authorUid,
            author: f.author,
            handle: f.handle,
            area: f.area,
            time: new Date(tsToIso(f.createdAt)).toLocaleDateString([], { month: "short", day: "numeric" }),
            img: f.img || "hero",
            caption: f.caption,
            likes: Number(f.likes) || 0
          });
        });
        cb(list);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    async createPost(post) {
      const { sdk: s, auth, db } = await ensureSdk();
      const user = auth.currentUser;
      if (!user) throw new Error("Sign in to post to the Community Feed.");
      const ref = await s.addDoc(s.collection(db, "community_posts"), {
        authorUid: user.uid,
        author: String(post.author || "Rider").trim().slice(0, 60),
        handle: String(post.handle || "").trim().slice(0, 60),
        area: String(post.area || "Oregon Dunes"),
        img: String(post.img || "hero"),
        caption: String(post.caption || "").trim().slice(0, 500),
        likes: 1,
        createdAt: s.serverTimestamp(),
        updatedAt: s.serverTimestamp()
      });
      return ref.id;
    },

    async likePost(postId, nextLikes) {
      const { sdk: s, auth, db } = await ensureSdk();
      if (!auth.currentUser) return;
      await s.updateDoc(s.doc(db, "community_posts", postId), {
        likes: Math.max(0, Number(nextLikes) || 0),
        updatedAt: s.serverTimestamp()
      });
    },

    // --- Premier Partners (admin-approved in Firebase Console; no paid billing enabled) ---
    async subscribePremierListings(cb) {
      const { sdk: s, db } = await ensureSdk();
      const q = s.query(
        s.collection(db, "premier_listings"),
        s.where("active", "==", true),
        s.limit(100)
      );
      const unsub = s.onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d || !d.area || !d.type || !d.name) return;
          list.push({
            id: docSnap.id,
            area: String(d.area).trim(),
            type: String(d.type).trim(),
            name: String(d.name).trim(),
            active: !!d.active,
            label: d.label ? String(d.label).trim().slice(0, 40) : "Premier Partner"
          });
        });
        cb(list);
      }, () => {});
      unsubs.push(unsub);
      return unsub;
    },

    async submitPremierInquiry(inquiry) {
      const { sdk: s, db } = await ensureSdk();
      const businessName = String((inquiry && inquiry.businessName) || "").trim().slice(0, 100);
      if (!businessName) throw new Error("Enter your business name.");
      const allowedTypes = ["stay", "food", "shops", "fuel"];
      const type = allowedTypes.includes(String(inquiry.type || "")) ? String(inquiry.type) : "shops";
      const area = String(inquiry.area || "Oregon Dunes").trim().slice(0, 80);
      const contactPhone = String(inquiry.contactPhone || "").trim().slice(0, 40);
      const contactEmail = String(inquiry.contactEmail || "").trim().slice(0, 120);
      const note = String(inquiry.note || "").trim().slice(0, 400);
      if (!contactPhone && !contactEmail) {
        throw new Error("Enter a phone number or email so SXS CREW can reach you.");
      }
      const ref = await s.addDoc(s.collection(db, "premier_inquiries"), {
        businessName,
        area,
        type,
        contactPhone,
        contactEmail,
        note,
        status: "new",
        createdAt: s.serverTimestamp()
      });
      return ref.id;
    }
  };
})();
