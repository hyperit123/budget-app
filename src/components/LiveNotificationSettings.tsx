"use client";

import { useEffect, useState } from "react";
import type { LiveShow } from "@/lib/liveContent";
import {
  INTERVALS,
  backgroundSupported,
  clearLiveNotification,
  loadSettings,
  refreshLiveNotification,
  requestPermission,
  saveSettings,
  support,
  type LiveSettings,
  type Support,
} from "@/lib/liveNotification";
import { Icon, Note } from "./ui";

const SHOW: { key: keyof LiveShow; label: string }[] = [
  { key: "last", label: "Last thing you paid for" },
  { key: "daily", label: "Available per day" },
  { key: "days", label: "Days until pay day" },
  { key: "net", label: "Net available" },
];

const WHY_NOT: Record<Exclude<Support, "ok">, string> = {
  "needs-home-screen":
    "On iPhone, add Budget to your Home Screen first: tap Share, then Add to Home Screen, and open it from there.",
  unsupported: "This browser can't show notifications.",
  denied: "Notifications are blocked for Budget. Allow them in your phone's settings, then come back here.",
};

/** Turn the live notification on or off and choose what it shows. Settings are kept on this device. */
export default function LiveNotificationSettings() {
  const [s, setS] = useState<LiveSettings | null>(null);
  const [can, setCan] = useState<Support>("ok");
  const [background, setBackground] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read after mounting: settings and support live in the browser, not in the static page.
  useEffect(() => {
    setS(loadSettings());
    setCan(support());
    void backgroundSupported().then(setBackground);
  }, []);

  if (!s) return null;

  /** Save a change; `force` re-shows the notification even if its text is the same (new look or sound). */
  async function update(next: LiveSettings, force = false) {
    setS(next);
    await saveSettings(next);
    if (next.enabled) await refreshLiveNotification(force);
  }

  async function toggle(on: boolean) {
    setError(null);
    if (!on) {
      await update({ ...s!, enabled: false });
      await clearLiveNotification();
      return;
    }
    if (!(await requestPermission())) {
      setCan(support());
      setError("Notifications weren't allowed, so it stays off.");
      return;
    }
    await update({ ...s!, enabled: true }, true);
    setBackground(await backgroundSupported());
  }

  const nothingShown = !SHOW.some(({ key }) => s.show[key]);

  return (
    <div className="card elev-sm gap-3 px-4 py-[18px] sm:px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="card-title">Live notification</div>
          <p className="card-body m-0 mt-1 [text-wrap:pretty]">
            One notification on this phone with the last thing you paid for and what you can spend today. It updates
            itself in place, never adding a second one, and only when something has changed.
          </p>
        </div>
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-[13px] font-medium">
          <input
            type="checkbox"
            role="switch"
            checked={s.enabled}
            disabled={can !== "ok" && !s.enabled}
            onChange={(e) => void toggle(e.target.checked)}
            className="check h-5 w-5"
          />
          {s.enabled ? "On" : "Off"}
        </label>
      </div>

      {can !== "ok" && <Note>{WHY_NOT[can]}</Note>}
      {error && (
        <p role="alert" className="m-0 text-xs text-accent-300">
          {error}
        </p>
      )}

      {s.enabled && (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-n-500">Show</legend>
            {SHOW.map(({ key, label }) => (
              <Check key={key} on={s.show[key]} onChange={(v) => void update({ ...s, show: { ...s.show, [key]: v } })}>
                {label}
              </Check>
            ))}
            {nothingShown && <p className="m-0 text-xs text-n-500">Pick at least one, or the notification just says “Budget”.</p>}
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="live-every" className="text-xs font-semibold uppercase tracking-[0.08em] text-n-500">
              Update
            </label>
            <select
              id="live-every"
              value={s.every}
              onChange={(e) => void update({ ...s, every: Number(e.target.value) })}
              className="input"
            >
              {INTERVALS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="m-0 text-xs text-n-500 [text-wrap:pretty]">
              {s.every === 0
                ? "Updates when you log something or open the app."
                : background
                  ? "Also updates in the background while the app is closed. Android treats this as the shortest gap and may wait longer to save battery."
                  : "Updates on this schedule while the app is open, plus whenever you log something or open it. This phone can't update it while the app is closed."}
            </p>
          </div>

          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-n-500">Behaviour</legend>
            <Check on={s.sticky} onChange={(v) => void update({ ...s, sticky: v }, true)}>
              Keep it until I dismiss it
            </Check>
            <Check on={s.sound} onChange={(v) => void update({ ...s, sound: v })}>
              Sound or vibrate when it changes
            </Check>
          </fieldset>

          <button
            type="button"
            onClick={() => void refreshLiveNotification(true)}
            className="btn btn-secondary min-h-9 self-start px-[18px]"
          >
            <Icon name="arrows-clockwise" />
            Update now
          </button>
        </div>
      )}
    </div>
  );
}

function Check({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-n-400 sm:min-h-8">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="check h-5 w-5 shrink-0 sm:h-[15px] sm:w-[15px]" />
      {children}
    </label>
  );
}
