// Service worker for the live notification. It caches no pages: the app always loads fresh from the network.
//
// It keeps exactly one notification up to date. The app asks it to refresh after changes and on opening;
// on Android it also refreshes in the background on the interval the person picked (Periodic Background Sync).
// The text comes from /api/live, so the app and background updates always say the same thing.

const TAG = "budget-live";
const STORE = "budget-live";
const SETTINGS_URL = "/__live/settings";
const LAST_URL = "/__live/last";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function readJson(url) {
  const res = await (await caches.open(STORE)).match(url);
  return res ? res.json() : null;
}

async function writeJson(url, value) {
  await (await caches.open(STORE)).put(url, new Response(JSON.stringify(value)));
}

const pad = (n) => String(n).padStart(2, "0");
const localToday = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function clearNotification() {
  const shown = await self.registration.getNotifications({ tag: TAG });
  shown.forEach((n) => n.close());
}

/**
 * Bring the notification up to date. `force` shows it even when nothing changed (the "Update now"
 * button, or turning it on). Otherwise an unchanged notification is left alone, so opening the app
 * or a background check doesn't pop up the same thing again.
 */
async function refresh(force) {
  const settings = await readJson(SETTINGS_URL);
  if (!settings || !settings.enabled || Notification.permission !== "granted") return;

  const show = ["last", "daily", "days", "net"].filter((k) => settings.show && settings.show[k]).join(",");
  let res;
  try {
    res = await fetch(`/api/live?today=${localToday()}&show=${show}`, { credentials: "same-origin", cache: "no-store" });
  } catch {
    return; // offline: keep what is showing
  }
  if (res.status === 401) {
    await clearNotification(); // signed out: don't leave figures on the lock screen
    return;
  }
  if (!res.ok) return;

  const { title, body } = await res.json();
  const key = JSON.stringify([title, body, settings.sticky]);
  const shown = await self.registration.getNotifications({ tag: TAG });
  const last = await readJson(LAST_URL);
  // Same text and still on screen (or dismissed by the person): nothing to do.
  if (!force && last && last.key === key) return;

  // Close the old one first. Android replaces by tag anyway; iPhone doesn't always, so this
  // makes sure there is only ever one.
  shown.forEach((n) => n.close());
  await self.registration.showNotification(title, {
    body,
    tag: TAG,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-maskable-192.png",
    silent: !settings.sound,
    renotify: !!settings.sound,
    requireInteraction: !!settings.sticky,
    timestamp: Date.now(),
    data: { url: "/" },
  });
  await writeJson(LAST_URL, { key, at: Date.now() });
}

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "live-refresh") event.waitUntil(refresh(!!msg.force));
  if (msg.type === "live-clear") event.waitUntil(clearNotification().then(() => writeJson(LAST_URL, null)));
});

// Android, installed app: Chrome wakes the worker roughly on the chosen interval.
self.addEventListener("periodicsync", (event) => {
  if (event.tag === TAG) event.waitUntil(refresh(false));
});

// Tapping the notification brings the app forward (or opens it) on the dashboard.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if ("focus" in w) {
          if ("navigate" in w) w.navigate(url).catch(() => {});
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
