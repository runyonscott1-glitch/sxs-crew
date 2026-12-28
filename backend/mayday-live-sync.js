/**
 * SXS CREW — Live Mayday GPS Sync Adapter (Supabase Free Tier)
 *
 * To activate real phone-to-phone Mayday GPS pinging:
 * 1. Create a free project at https://supabase.com
 * 2. Run backend/supabase-mayday.sql in the SQL Editor
 * 3. Copy your Project URL & Publishable/Anon Key below
 * 4. Include <script src="./backend/mayday-live-sync.js"></script> before </body> in index.html
 */

const SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

async function sbFetch(path, options = {}) {
  if (SUPABASE_URL.includes("YOUR_PROJECT_ID")) {
    throw new Error("Supabase not configured yet — running in local demo mode.");
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=representation",
      ...(options.headers || {})
    }
  });
  if (!res.ok) throw new Error(`Supabase HTTP ${res.status}`);
  return res.json();
}

let activeAlertId = null;

window.SXS_MAYDAY_BACKEND = {
  async sendPing(ping, maydayState, profile) {
    // Create parent alert on first live ping
    if (!activeAlertId) {
      const [alert] = await sbFetch("mayday_alerts", {
        method: "POST",
        body: JSON.stringify({
          rider_name: profile.name,
          machine: profile.machine,
          riding_area: profile.homeArea || "Oregon Dunes",
          issue: maydayState.issue,
          riders_count: maydayState.riders || 1,
          note: maydayState.note || "",
          vhf_channel: maydayState.safetyGear?.vhfChannel || "CH 4",
          status: "submitted",
          last_lat: ping.lat,
          last_lng: ping.lng,
          last_accuracy_m: ping.accM
        })
      });
      activeAlertId = alert.id;
    } else {
      await sbFetch(`mayday_alerts?id=eq.${activeAlertId}`, {
        method: "PATCH",
        body: JSON.stringify({
          last_lat: ping.lat,
          last_lng: ping.lng,
          last_accuracy_m: ping.accM,
          updated_at: new Date().toISOString()
        })
      });
    }

    // Record breadcrumb ping
    await sbFetch("mayday_pings", {
      method: "POST",
      body: JSON.stringify({
        alert_id: activeAlertId,
        lat: ping.lat,
        lng: ping.lng,
        accuracy_m: ping.accM,
        source: ping.source
      })
    });

    return activeAlertId;
  },

  async resolveAlert() {
    if (!activeAlertId) return;
    await sbFetch(`mayday_alerts?id=eq.${activeAlertId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", updated_at: new Date().toISOString() })
    });
    activeAlertId = null;
  }
};
