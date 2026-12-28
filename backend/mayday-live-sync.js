/**
 * SXS CREW — Live Phone-to-Phone Mayday Sync Client (Supabase Free Tier)
 * Zero external dependencies — uses standard fetch() against Supabase PostgREST.
 *
 * Config resolution order:
 *  1. URL query params (?sb_url=...&sb_key=...) -> auto-saved to localStorage for one-tap crew onboarding
 *  2. localStorage['sxs_supabase_cfg'] (entered in-app via Live Crew Sync)
 *  3. Optional hardcoded defaults below (leave empty to keep per-device setup)
 */
(function () {
  const DEFAULT_URL = "";
  const DEFAULT_ANON_KEY = "";
  const CFG_STORAGE_KEY = "sxs_supabase_cfg";
  const ALERT_ID_KEY = "sxs_active_alert_id";
  const AUTH_SESSION_KEY = "sxs_auth_session";

  function loadSession() {
    try {
      const raw = localStorage.getItem(AUTH_SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.access_token ? s : null;
    } catch { return null; }
  }
  function saveSession(session) {
    try {
      if (session && session.access_token) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {}
  }

  async function sbAuthFetch(path, options = {}) {
    const cfg = loadCfg();
    if (!cfg || !cfg.url || !cfg.key) throw new Error("Connect Live Sync (Supabase) first.");
    const headers = {
      "Content-Type": "application/json",
      apikey: cfg.key,
      ...(options.headers || {})
    };
    const res = await fetch(`${cfg.url}/auth/v1/${path}`, { ...options, headers });
    const txt = await res.text();
    let body = null;
    try { body = txt ? JSON.parse(txt) : null; } catch {}
    if (!res.ok) {
      throw new Error((body && (body.error_description || body.msg || body.message)) || `Auth HTTP ${res.status}`);
    }
    return body;
  }

  function cleanUrl(u) {
    return String(u || "").trim().replace(/\/+$/, "");
  }

  function loadCfg() {
    // Allow one-tap crew invite link: ?sb_url=https://...&sb_key=...
    try {
      const params = new URLSearchParams(window.location.search);
      const u = params.get("sb_url");
      const k = params.get("sb_key");
      if (u && k && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl(u))) {
        const cfg = { url: cleanUrl(u), key: k.trim() };
        localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify(cfg));
        // Clean URL bar without reloading
        const clean = window.location.origin + window.location.pathname + window.location.hash;
        window.history.replaceState({}, "", clean);
        return cfg;
      }
    } catch {}

    try {
      const raw = localStorage.getItem(CFG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.url && parsed.key) {
          return { url: cleanUrl(parsed.url), key: String(parsed.key).trim() };
        }
      }
    } catch {}

    if (DEFAULT_URL && DEFAULT_ANON_KEY && !DEFAULT_URL.includes("YOUR_PROJECT")) {
      return { url: cleanUrl(DEFAULT_URL), key: DEFAULT_ANON_KEY.trim() };
    }
    return null;
  }

  function getActiveAlertId() {
    try { return localStorage.getItem(ALERT_ID_KEY) || null; } catch { return null; }
  }
  function setActiveAlertId(id) {
    try {
      if (id) localStorage.setItem(ALERT_ID_KEY, id);
      else localStorage.removeItem(ALERT_ID_KEY);
    } catch {}
  }

  async function sbFetch(path, options = {}, cfgOverride = null) {
    const cfg = cfgOverride || loadCfg();
    if (!cfg || !cfg.url || !cfg.key) {
      throw new Error("Live Sync is not configured yet.");
    }
    const session = cfgOverride ? null : loadSession();
    const headers = {
      "Content-Type": "application/json",
      apikey: cfg.key,
      Prefer: "return=representation",
      ...(options.headers || {})
    };
    if (session && session.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    } else if (cfg.key.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${cfg.key}`;
    }
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...options,
      headers
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body && (body.message || body.hint)) {
          detail = body.message || body.hint;
        }
      } catch {}
      throw new Error(detail);
    }
    const txt = await res.text();
    return txt ? JSON.parse(txt) : [];
  }

  window.SXS_MAYDAY_BACKEND = {
    getConfig() {
      return loadCfg();
    },

    isConfigured() {
      return !!loadCfg();
    },

    saveConfig(url, key) {
      const cfg = { url: cleanUrl(url), key: String(key || "").trim() };
      if (!cfg.url || !cfg.key) throw new Error("Enter both Project URL and public key.");
      if (!/^https:\/\/.+/i.test(cfg.url)) throw new Error("Project URL must start with https://");
      if (/service_role|sb_secret_/i.test(cfg.key)) {
        throw new Error("Do NOT use your secret/service_role key here — use the public anon or publishable key.");
      }
      localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify(cfg));
      return cfg;
    },

    clearConfig() {
      localStorage.removeItem(CFG_STORAGE_KEY);
      setActiveAlertId(null);
    },

    getShareUrl() {
      const cfg = loadCfg();
      if (!cfg) return "";
      const base = window.location.origin + window.location.pathname;
      return `${base}?sb_url=${encodeURIComponent(cfg.url)}&sb_key=${encodeURIComponent(cfg.key)}`;
    },

    getActiveAlertId,
    setActiveAlertId,

    async testConnection(cfgOverride = null) {
      const rows = await sbFetch("mayday_alerts?select=id&limit=1", { method: "GET" }, cfgOverride);
      return { ok: true, count: Array.isArray(rows) ? rows.length : 0 };
    },

    async sendPing(ping, maydayState, profile, ridingArea) {
      if (!this.isConfigured()) return null;
      let alertId = getActiveAlertId();
      if (!alertId) {
        const [alert] = await sbFetch("mayday_alerts", {
          method: "POST",
          body: JSON.stringify({
            rider_name: profile.name || "Rider",
            machine: profile.machine || "SxS",
            riding_area: ridingArea || profile.homeArea || "Oregon Dunes",
            issue: maydayState.issue || "Breakdown / Belt",
            riders_count: maydayState.riders || 1,
            note: maydayState.note || "",
            vhf_channel: (maydayState.safetyGear && maydayState.safetyGear.vhfChannel) || "CH 4",
            status: "submitted",
            last_lat: ping.lat,
            last_lng: ping.lng,
            last_accuracy_m: Math.round(ping.accM || 12)
          })
        });
        alertId = alert && alert.id ? alert.id : null;
        if (alertId) setActiveAlertId(alertId);
      } else {
        await sbFetch(`mayday_alerts?id=eq.${encodeURIComponent(alertId)}`, {
          method: "PATCH",
          body: JSON.stringify({
            last_lat: ping.lat,
            last_lng: ping.lng,
            last_accuracy_m: Math.round(ping.accM || 12),
            updated_at: new Date().toISOString()
          })
        });
      }

      if (alertId) {
        await sbFetch("mayday_pings", {
          method: "POST",
          body: JSON.stringify({
            alert_id: alertId,
            lat: ping.lat,
            lng: ping.lng,
            accuracy_m: Math.round(ping.accM || 12),
            source: ping.source || "live"
          })
        });
      }
      return alertId;
    },

    async fetchActiveAlerts() {
      if (!this.isConfigured()) return [];
      return sbFetch(
        "mayday_alerts?status=in.(submitted,acknowledged)&order=updated_at.desc&limit=25",
        { method: "GET" }
      );
    },

    async fetchAcks(alertId) {
      if (!this.isConfigured() || !alertId) return [];
      return sbFetch(
        `mayday_acks?alert_id=eq.${encodeURIComponent(alertId)}&order=created_at.asc&limit=50`,
        { method: "GET" }
      );
    },

    async fetchAlertStatus(alertId) {
      if (!this.isConfigured() || !alertId) return null;
      const rows = await sbFetch(
        `mayday_alerts?id=eq.${encodeURIComponent(alertId)}&limit=1`,
        { method: "GET" }
      );
      return rows && rows[0] ? rows[0] : null;
    },

    async acknowledgeAlert(alertId, responderName, responderMachine, etaMinutes, message) {
      await sbFetch("mayday_acks", {
        method: "POST",
        body: JSON.stringify({
          alert_id: alertId,
          responder_name: responderName || "Crew Rider",
          responder_machine: responderMachine || "SxS",
          eta_minutes: Number(etaMinutes) || 10,
          message: message || `Heading to your live GPS pin! ETA ~${etaMinutes || 10} min.`
        })
      });
      await sbFetch(`mayday_alerts?id=eq.${encodeURIComponent(alertId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "acknowledged",
          updated_at: new Date().toISOString()
        })
      });
    },

    async postStatusMessage(alertId, senderName, senderMachine, text) {
      await sbFetch("mayday_acks", {
        method: "POST",
        body: JSON.stringify({
          alert_id: alertId,
          responder_name: senderName || "Rider",
          responder_machine: senderMachine || "SxS",
          eta_minutes: null,
          message: text
        })
      });
    },

    async resolveAlert(alertIdOverride = null) {
      const alertId = alertIdOverride || getActiveAlertId();
      if (!alertId || !this.isConfigured()) return;
      await sbFetch(`mayday_alerts?id=eq.${encodeURIComponent(alertId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "resolved",
          updated_at: new Date().toISOString()
        })
      });
      if (!alertIdOverride || alertIdOverride === getActiveAlertId()) {
        setActiveAlertId(null);
      }
    },

    // --- Shared Group Rides & Seat Requests ---
    async fetchRides() {
      if (!this.isConfigured()) return [];
      return sbFetch("group_rides?order=created_at.desc&limit=40", { method: "GET" });
    },
    async createRide(ride) {
      const [row] = await sbFetch("group_rides", {
        method: "POST",
        body: JSON.stringify({
          area: ride.area,
          title: ride.title,
          host: ride.host,
          host_machine: ride.hostMachine || "",
          when_label: ride.when,
          meet_spot: ride.meet,
          style: ride.style || "Crew Cruise",
          terrain: ride.terrain === "Dirt" ? "Dirt" : "Sand",
          open_seats: Number(ride.openSeats) || 0,
          rigs_going: Number(ride.rigsGoing) || 1,
          forecast: ride.forecast || "",
          notes: ride.notes || ""
        })
      });
      return row;
    },
    async fetchRideRequests(rideId) {
      if (!this.isConfigured() || !rideId) return [];
      return sbFetch(`ride_requests?ride_id=eq.${encodeURIComponent(rideId)}&order=created_at.asc&limit=40`, { method: "GET" });
    },
    async createRideRequest(rideId, riderName, riderMachine, kind = "seat") {
      const [row] = await sbFetch("ride_requests", {
        method: "POST",
        body: JSON.stringify({
          ride_id: rideId,
          rider_name: riderName || "Rider",
          rider_machine: riderMachine || "",
          kind: kind === "rig" ? "rig" : "seat",
          status: kind === "rig" ? "confirmed" : "pending"
        })
      });
      return row;
    },
    async updateRideRequestStatus(reqId, status, rideId, nextOpenSeats = null, nextRigsGoing = null) {
      await sbFetch(`ride_requests?id=eq.${encodeURIComponent(reqId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status, updated_at: new Date().toISOString() })
      });
      if (rideId && (nextOpenSeats !== null || nextRigsGoing !== null)) {
        const patch = {};
        if (nextOpenSeats !== null) patch.open_seats = Math.max(0, nextOpenSeats);
        if (nextRigsGoing !== null) patch.rigs_going = Math.max(1, nextRigsGoing);
        await sbFetch(`group_rides?id=eq.${encodeURIComponent(rideId)}`, {
          method: "PATCH",
          body: JSON.stringify(patch)
        });
      }
    },

    // --- Shared Parts Wanted ---
    async fetchParts() {
      if (!this.isConfigured()) return [];
      return sbFetch("parts_wanted?order=created_at.desc&limit=40", { method: "GET" });
    },
    async createPart(part) {
      const [row] = await sbFetch("parts_wanted", {
        method: "POST",
        body: JSON.stringify({
          area: part.area,
          cat: part.cat || "Drivetrain",
          title: part.title,
          posted_by: part.by || "Rider",
          urgency: part.urgency || "This Weekend",
          note: part.note || "",
          leads_count: 0,
          latest_lead: ""
        })
      });
      return row;
    },
    async addPartLead(partId, nextLeadsCount, leadText) {
      await sbFetch(`parts_wanted?id=eq.${encodeURIComponent(partId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          leads_count: Math.max(1, Number(nextLeadsCount) || 1),
          latest_lead: leadText || ""
        })
      });
    },

    // --- Shared Community Feed ---
    async fetchPosts() {
      if (!this.isConfigured()) return [];
      return sbFetch("community_posts?order=created_at.desc&limit=40", { method: "GET" });
    },
    async createPost(post) {
      const [row] = await sbFetch("community_posts", {
        method: "POST",
        body: JSON.stringify({
          author: post.author || "Rider",
          handle: post.handle || "",
          area: post.area,
          img_key: post.img || "hero",
          caption: post.caption || "",
          likes_count: 1
        })
      });
      return row;
    },
    async likePost(postId, nextLikesCount) {
      await sbFetch(`community_posts?id=eq.${encodeURIComponent(postId)}`, {
        method: "PATCH",
        body: JSON.stringify({ likes_count: Math.max(0, Number(nextLikesCount) || 0) })
      });
    },

    // --- Rider Accounts & Profiles (Supabase Auth) ---
    getSession() {
      return loadSession();
    },
    getCurrentUser() {
      const s = loadSession();
      return s && s.user ? s.user : null;
    },
    async signUp(email, password, riderName) {
      const data = await sbAuthFetch("signup", {
        method: "POST",
        body: JSON.stringify({ email, password, data: { name: riderName || "Rider" } })
      });
      if (data && data.access_token) {
        saveSession(data);
        return { user: data.user, needsConfirm: false };
      }
      return { user: data && data.user ? data.user : data, needsConfirm: true };
    },
    async signIn(email, password) {
      const data = await sbAuthFetch("token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      saveSession(data);
      return data.user;
    },
    async signOut() {
      const s = loadSession();
      if (s && s.access_token) {
        try {
          await sbAuthFetch("logout", {
            method: "POST",
            headers: { Authorization: `Bearer ${s.access_token}` }
          });
        } catch {}
      }
      saveSession(null);
    },
    async saveProfileToCloud(profile) {
      const user = this.getCurrentUser();
      if (!user || !user.id) return null;
      const payload = {
        id: user.id,
        email: user.email || "",
        name: profile.name || "Rider",
        city: profile.city || "",
        state: profile.state || "OR",
        state_full: profile.stateFull || profile.state || "Oregon",
        home_area: profile.homeArea || "Oregon Dunes",
        role: profile.role === "Passenger" ? "Passenger" : "Driver",
        machine: profile.machine || "",
        sand: !!profile.sand,
        dirt: !!profile.dirt,
        looking_buddy: !!profile.lookingBuddy,
        share_location: !!profile.shareLocation,
        song_id: profile.songId || "throttle",
        updated_at: new Date().toISOString()
      };
      const rows = await sbFetch("rider_profiles?on_conflict=id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(payload)
      });
      return rows && rows[0] ? rows[0] : payload;
    },
    async fetchMyProfile() {
      const user = this.getCurrentUser();
      if (!user || !user.id) return null;
      const rows = await sbFetch(`rider_profiles?id=eq.${encodeURIComponent(user.id)}&limit=1`, { method: "GET" });
      return rows && rows[0] ? rows[0] : null;
    },
    async deleteAccount() {
      const user = this.getCurrentUser();
      if (!user || !user.id) {
        saveSession(null);
        return { deletedAuth: false };
      }
      // 1. Best-effort delete rider_profiles row
      try {
        await sbFetch(`rider_profiles?id=eq.${encodeURIComponent(user.id)}`, { method: "DELETE" });
      } catch {}
      // 2. Call secure delete_my_account() RPC to remove auth.users record
      let deletedAuth = false;
      try {
        await sbFetch("rpc/delete_my_account", { method: "POST", body: "{}" });
        deletedAuth = true;
      } catch {}
      // 3. Sign out & clear local session
      saveSession(null);
      setActiveAlertId(null);
      return { deletedAuth };
    }
  };
})();
