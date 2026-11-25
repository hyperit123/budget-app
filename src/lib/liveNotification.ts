"use client";

/**
 * The live notification: one notification that always shows the last thing you paid for and
 * what you can spend per day. The service worker (public/sw.js) owns it: it fetches the text from
 * /api/live, updates the one notification in place, and leaves it alone when nothing changed.
 * This module keeps the settings and tells the worker when to refresh.
 *
 * It is off until the person turns it on, and its settings belong to this device, because
 * notification permission is per device too. Works on Android (Chrome) and on iPhone (iOS 16.4+)
 * once the app is added to the Home Screen.
 */

import type { LiveShow } from "./liveContent";

const TAG = "budget-live";
const SETTINGS_KEY = "budget-live-notification";
const STORE = "budget-live";
const SETTINGS_URL = "/__live/settings";

export interface LiveSettings {
  enabled: boolean;
  show: LiveShow;
  /** Minutes between updates; 0 = only when you use the app. */
  every: number;
  /** Ask the phone to keep it until dismissed (Android honours this; iPhone decides for itself). */
  sticky: boolean;
  /** Make a sound / vibrate when it changes, instead of updating quietly. */
  sound: boolean;
}

export const DEFAULT_SETTINGS: LiveSettings = {
  enabled: false,
  show: { last: true, daily: true, days: true, net: false },
  every: 60,
  sticky: true,
  sound: false,
};

export const INTERVALS = [
  { value: 0, label: "Only when I use the app" },
  { value: 15, label: "Every 15 minutes" },
  { value: 30, label: "Every 30 minutes" },
  { value: 60, label: "Every hour" },
  { value: 180, label: "Every 3 hours" },
  { value: 360, label: "Every 6 hours" },
  { value: 720, label: "Every 12 hours" },
] as const;

/** Settings saved by the first version had flat showX flags; carry them over. */
type Saved = Partial<LiveSettings> & { showLast?: boolean; showDaily?: boolean; showDaysLeft?: boolean; showNet?: boolean };

export function loadSettings(): LiveSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Saved;
    const show = saved.show ?? {
      last: saved.showLast ?? DEFAULT_SETTINGS.show.last,
      daily: saved.showDaily ?? DEFAULT_SETTINGS.show.daily,
      days: saved.showDaysLeft ?? DEFAULT_SETTINGS.show.days,
      net: saved.showNet ?? DEFAULT_SETTINGS.show.net,
    };
    return {
      enabled: saved.enabled ?? DEFAULT_SETTINGS.enabled,
      show,
      every: saved.every ?? DEFAULT_SETTINGS.every,
      sticky: saved.sticky ?? DEFAULT_SETTINGS.sticky,
      sound: saved.sound ?? DEFAULT_SETTINGS.sound,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** The worker can't read localStorage, so the settings are mirrored where it can. */
async function shareWithWorker(settings: LiveSettings) {
  try {
    await (await caches.open(STORE)).put(SETTINGS_URL, new Response(JSON.stringify(settings)));
  } catch {
    /* no Cache Storage: background updates just won't happen */
  }
}

export async function saveSettings(settings: LiveSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage off: the setting lasts for this visit only */
  }
  await shareWithWorker(settings);
  startLiveTimer();
  await schedule(settings);
}

export type Support = "ok" | "unsupported" | "needs-home-screen" | "denied";

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Whether this browser can show the notification, and if not, why. */
export function support(): Support {
  if (typeof window === "undefined") return "unsupported";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  // iPhone only allows notifications from a web app that has been added to the Home Screen.
  if (isIos() && !standalone) return "needs-home-screen";
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

async function registration() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    await navigator.serviceWorker.register("/sw.js");
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

/** Ask for permission. Must be called from a tap (iPhone requires it). */
export async function requestPermission() {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  return (await Notification.requestPermission()) === "granted";
}

interface PeriodicSync {
  register(tag: string, options: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}

/**
 * Background updates: Periodic Background Sync, which only Chrome on Android has, for an
 * installed app. Chrome treats the interval as a minimum and may wait longer. Returns whether
 * background updates are on.
 */
async function schedule(settings: LiveSettings) {
  const reg = await registration();
  const sync = (reg as (ServiceWorkerRegistration & { periodicSync?: PeriodicSync }) | null)?.periodicSync;
  if (!sync) return false;
  try {
    if (!settings.enabled || settings.every === 0) {
      await sync.unregister(TAG);
      return false;
    }
    const status = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    if (status.state !== "granted") return false;
    await sync.register(TAG, { minInterval: settings.every * 60_000 });
    return true;
  } catch {
    return false;
  }
}

/** Whether this phone can update the notification while the app is closed. */
export async function backgroundSupported() {
  const reg = await registration();
  if (!reg || !("periodicSync" in reg)) return false;
  try {
    const status = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    return status.state === "granted";
  } catch {
    return false;
  }
}

async function tellWorker(message: { type: "live-refresh"; force?: boolean } | { type: "live-clear" }) {
  const reg = await registration();
  reg?.active?.postMessage(message);
}

/** Remove the live notification from the phone. */
export async function clearLiveNotification() {
  // Only look; don't install the worker just to find nothing to clear.
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
  if (!reg) return;
  reg.active?.postMessage({ type: "live-clear" });
  const shown = await reg.getNotifications({ tag: TAG });
  shown.forEach((n) => n.close());
}

/** Refresh now. `force` shows it even if nothing changed (the "Update now" button). */
export async function refreshLiveNotification(force = false) {
  const s = loadSettings();
  if (!s.enabled || support() !== "ok" || Notification.permission !== "granted") return;
  await shareWithWorker(s);
  await tellWorker({ type: "live-refresh", force });
}

let pending: ReturnType<typeof setTimeout> | null = null;

/**
 * Refresh soon, if it is turned on. Calls close together (several saves in a row) are folded
 * into one, a moment after the last. An unchanged notification is left as it is.
 */
export function scheduleLiveRefresh(delay = 800) {
  if (typeof window === "undefined" || !loadSettings().enabled) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    void refreshLiveNotification();
  }, delay);
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Stop the in-app timer (on leaving the signed-in app). */
export function stopLiveTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

/**
 * While the app is open, refresh on the chosen interval. Called on opening the app and again
 * whenever the settings change. (Closed, only Android's background sync can do it.)
 */
export function startLiveTimer() {
  stopLiveTimer();
  const { enabled, every } = loadSettings();
  if (enabled && every > 0) timer = setInterval(() => void refreshLiveNotification(), every * 60_000);
}
