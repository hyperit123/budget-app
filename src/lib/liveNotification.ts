"use client";

import { get } from "./api";
import { dailyAllowance, formatCurrency, formatDate, monthStart, netAvailable, todayLocal } from "./format";
import type { Dashboard, TransactionsData } from "./types";

/**
 * The live notification: one notification that always shows the last thing you paid for and
 * what you can spend per day. It is replaced in place (same tag) every time the numbers change,
 * so there is only ever one. It is off until the user turns it on, and its settings belong to
 * this device, because notification permission is per device too.
 *
 * Works on Android (Chrome) and on iPhone (iOS 16.4+) once the app is added to the Home Screen.
 */

const TAG = "budget-live";
const SETTINGS_KEY = "budget-live-notification";

export interface LiveSettings {
  enabled: boolean;
  /** Show the last expense: amount, what it was and when. */
  showLast: boolean;
  /** Show what you can spend per day until pay day. */
  showDaily: boolean;
  /** Show net available. */
  showNet: boolean;
  /** Show how many days until pay day. */
  showDaysLeft: boolean;
  /** Ask the phone to keep it until dismissed (Android honours this; iPhone decides for itself). */
  sticky: boolean;
  /** Make a sound / vibrate when it updates, instead of updating quietly. */
  sound: boolean;
}

export const DEFAULT_SETTINGS: LiveSettings = {
  enabled: false,
  showLast: true,
  showDaily: true,
  showNet: false,
  showDaysLeft: true,
  sticky: true,
  sound: false,
};

export function loadSettings(): LiveSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<LiveSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: LiveSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage off: the setting lasts for this visit only */
  }
}

export type Support = "ok" | "unsupported" | "needs-home-screen" | "denied";

/** Whether this browser can show the notification, and if not, why. */
export function support(): Support {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  // iPhone only allows notifications from a web app that has been added to the Home Screen.
  if (ios && !standalone) return "needs-home-screen";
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

/** Remove the live notification from the phone. */
export async function clearLiveNotification() {
  // Only look; don't install the worker just to find nothing to clear.
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
  if (!reg) return;
  const shown = await reg.getNotifications({ tag: TAG });
  shown.forEach((n) => n.close());
}

/** What the notification says, from the same numbers the dashboard shows. */
export function buildContent(dash: Dashboard, last: TransactionsData["transactions"][number] | undefined, s: LiveSettings) {
  const allowance = dailyAllowance(netAvailable(dash), dash.payday);
  const lines: string[] = [];

  let title = "Budget";
  if (s.showDaily) title = `${formatCurrency(allowance.amount)} / day available`;

  if (s.showLast) {
    if (last) {
      const what = last.description || last.category_name || "Expense";
      const when = last.date === todayLocal() ? "today" : formatDate(last.date);
      const line = `Last paid: ${formatCurrency(last.amount)} · ${what} (${when})`;
      if (s.showDaily) lines.push(line);
      else title = line;
    } else {
      lines.push("No expenses logged yet");
    }
  }
  if (s.showNet) lines.push(`Net available: ${formatCurrency(netAvailable(dash))}`);
  if (s.showDaysLeft) {
    lines.push(`${allowance.days} ${allowance.days === 1 ? "day" : "days"} until pay day (${allowance.dateLabel})`);
  }
  return { title, body: lines.join("\n") };
}

let pending: ReturnType<typeof setTimeout> | null = null;

/**
 * Refresh the notification with the latest numbers, if it is turned on. Calls close together
 * (several saves in a row) are folded into one, a moment after the last.
 */
export function scheduleLiveRefresh(delay = 800) {
  if (typeof window === "undefined" || !loadSettings().enabled) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    void refreshLiveNotification();
  }, delay);
}

export async function refreshLiveNotification() {
  const s = loadSettings();
  if (!s.enabled || support() !== "ok" || Notification.permission !== "granted") return;

  try {
    const [dash, latest] = await Promise.all([
      get<Dashboard>(`/api/dashboard?month=${monthStart()}`),
      get<TransactionsData>("/api/transactions?kind=expense&limit=1"),
    ]);
    const reg = await registration();
    if (!reg) return;
    const { title, body } = buildContent(dash, latest.transactions[0], s);
    await reg.showNotification(title, {
      body,
      tag: TAG,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-maskable-192.png",
      silent: !s.sound,
      requireInteraction: s.sticky,
      data: { url: "/" },
      // `renotify` is not in TypeScript's lib yet; it makes the phone alert again on an update.
      ...({ renotify: s.sound } as object),
    });
  } catch {
    /* offline or signed out: leave the last notification as it was */
  }
}
