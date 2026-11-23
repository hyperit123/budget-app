"use client";

import { useEffect, useState } from "react";
import {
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

const SHOW: { key: keyof LiveSettings; label: string }[] = [
  { key: "showLast", label: "Last thing you paid for" },
  { key: "showDaily", label: "Available per day" },
  { key: "showDaysLeft", label: "Days until pay day" },
  { key: "showNet", label: "Net available" },
];

const BEHAVIOUR: { key: keyof LiveSettings; label: string }[] = [
  { key: "sticky", label: "Keep it until I dismiss it" },
  { key: "sound", label: "Sound or vibrate when it updates" },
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
  const [error, setError] = useState<string | null>(null);

  // Read after mounting: settings and support live in the browser, not in the static page.
  useEffect(() => {
    setS(loadSettings());
    setCan(support());
  }, []);

  if (!s) return null;

  function update(next: LiveSettings) {
    setS(next);
    saveSettings(next);
    if (next.enabled) void refreshLiveNotification();
  }

  async function toggle(on: boolean) {
    setError(null);
    if (!on) {
      update({ ...s!, enabled: false });
      await clearLiveNotification();
      return;
    }
    if (!(await requestPermission())) {
      setCan(support());
      setError("Notifications weren't allowed, so it stays off.");
      return;
    }
    update({ ...s!, enabled: true });
  }

  const nothingShown = !SHOW.some(({ key }) => s[key]);

  return (
    <div className="card elev-sm gap-3 px-4 py-[18px] sm:px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="card-title">Live notification</div>
          <p className="card-body m-0 mt-1 [text-wrap:pretty]">
            Keeps one notification on this phone with the last thing you paid for and what you can spend today. It
            updates whenever you log something or open the app.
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
              <Check key={key} on={s[key] as boolean} onChange={(v) => update({ ...s, [key]: v })}>
                {label}
              </Check>
            ))}
            {nothingShown && <p className="m-0 text-xs text-n-500">Pick at least one, or the notification just says “Budget”.</p>}
          </fieldset>
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-n-500">Behaviour</legend>
            {BEHAVIOUR.map(({ key, label }) => (
              <Check key={key} on={s[key] as boolean} onChange={(v) => update({ ...s, [key]: v })}>
                {label}
              </Check>
            ))}
          </fieldset>
          <button
            type="button"
            onClick={() => void refreshLiveNotification()}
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
