import { authed, json, readBody } from "./_lib";

/** The Food tab's edited figures. Only these keys are kept, each as the text typed in. */
const KEYS = ["income", "rent", "subs", "other", "days"] as const;

function clean(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of KEYS) {
    const v = (input as Record<string, unknown>)[key];
    if (typeof v === "string" && v.length <= 20) out[key] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[key] = String(v);
  }
  return out;
}

export const onRequestGet = authed(async ({ env }, userId) => {
  let overrides: Record<string, string> = {};
  try {
    const row = await env.DB.prepare("SELECT food_overrides FROM app_settings WHERE user_id = ?")
      .bind(userId)
      .first<{ food_overrides: string | null }>();
    overrides = clean(JSON.parse(row?.food_overrides || "{}"));
  } catch {
    /* bad data, or migration 017 not run yet: fall back to the budget's figures */
  }
  return json({ overrides });
});

/** Body: { overrides: { income?, rent?, subs?, other?, days? } }. An empty object clears them. */
export const onRequestPut = authed(async ({ request, env }, userId) => {
  const overrides = clean((await readBody(request)).overrides);
  const stored = Object.keys(overrides).length ? JSON.stringify(overrides) : null;
  await env.DB.prepare(
    `INSERT INTO app_settings (user_id, food_overrides) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET food_overrides = excluded.food_overrides`,
  )
    .bind(userId, stored)
    .run();
  return json({ overrides });
});
