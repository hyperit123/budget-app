import { authed, json, readBody } from "./_lib";

/**
 * The Food tab's edits: figures typed over the app's values, and per line the recurring
 * items taken out of it and the extra items added to it. None of this touches the budget.
 */
const KEYS = ["income", "rent", "subs", "other", "days"] as const;
const LIST_KEYS = ["income", "rent", "subs", "other"] as const;
const MAX_ITEMS = 50;

type Added = { id: string; label: string; amount: number };
type List = { removed: number[]; added: Added[] };
/** Week plan: what is planned for each meal ("YYYY-MM-DD:dinner") and meals pooled into one pot. */
type Pot = { id: string; name: string; slots: string[] };
/** spent: what was used, for a whole day ("YYYY-MM-DD") or one meal ("YYYY-MM-DD:lunch"). */
type Plan = { meals: Record<string, string>; pots: Pot[]; spent: Record<string, number> };
type Food = {
  overrides: Record<string, string>;
  lists: Record<string, List>;
  plan: Plan;
  /** What "Days to cover" counts: the calendar month (the default), the pay period, or dates picked by hand. */
  daysFrom?: "payday" | "custom";
  /** The picked dates (used when daysFrom is "custom"), both counted ("YYYY-MM-DD"). */
  range?: { from: string; to: string };
};

const SLOT = /^\d{4}-\d{2}-\d{2}:(breakfast|lunch|dinner)$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SLOTS = 600;

function cleanOverrides(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of KEYS) {
    const v = (input as Record<string, unknown>)[key];
    if (typeof v === "string" && v.length <= 20) out[key] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[key] = String(v);
  }
  return out;
}

function cleanList(input: unknown): List | null {
  if (!input || typeof input !== "object") return null;
  const { removed, added } = input as Record<string, unknown>;
  const list: List = {
    removed: Array.isArray(removed) ? removed.filter((n): n is number => Number.isInteger(n)).slice(0, MAX_ITEMS) : [],
    added: Array.isArray(added)
      ? added
          .filter(
            (a): a is Added =>
              !!a &&
              typeof a === "object" &&
              typeof a.id === "string" &&
              a.id.length <= 40 &&
              typeof a.label === "string" &&
              typeof a.amount === "number" &&
              Number.isFinite(a.amount),
          )
          .slice(0, MAX_ITEMS)
          .map((a) => ({
            id: a.id,
            label: a.label.slice(0, 60),
            amount: a.amount,
          }))
      : [],
  };
  return list.removed.length || list.added.length ? list : null;
}

function cleanLists(input: unknown): Record<string, List> {
  const out: Record<string, List> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of LIST_KEYS) {
    const list = cleanList((input as Record<string, unknown>)[key]);
    if (list) out[key] = list;
  }
  return out;
}

function cleanPlan(input: unknown): Plan {
  const plan: Plan = { meals: {}, pots: [], spent: {} };
  if (!input || typeof input !== "object") return plan;
  const { meals, pots, spent } = input as Record<string, unknown>;
  if (spent && typeof spent === "object") {
    for (const [day, amount] of Object.entries(spent).slice(0, MAX_SLOTS)) {
      if ((DAY.test(day) || SLOT.test(day)) && typeof amount === "number" && Number.isFinite(amount)) plan.spent[day] = amount;
    }
  }
  if (meals && typeof meals === "object") {
    for (const [slot, text] of Object.entries(meals).slice(0, MAX_SLOTS)) {
      if (SLOT.test(slot) && typeof text === "string" && text.trim()) plan.meals[slot] = text.slice(0, 60);
    }
  }
  if (Array.isArray(pots)) {
    for (const p of pots.slice(0, MAX_ITEMS)) {
      if (!p || typeof p !== "object" || typeof p.id !== "string" || p.id.length > 40) continue;
      const slots = Array.isArray(p.slots)
        ? p.slots.filter((s: unknown): s is string => typeof s === "string" && SLOT.test(s)).slice(0, 60)
        : [];
      if (slots.length)
        plan.pots.push({
          id: p.id,
          name: typeof p.name === "string" ? p.name.slice(0, 60) : "",
          slots,
        });
    }
  }
  return plan;
}

/** daysFrom and range, kept only when they are valid. The range is kept with any daysFrom, so
 *  switching to the month or pay period and back brings the picked dates back. */
function cleanDaysFrom(daysFrom: unknown, range: unknown): Pick<Food, "daysFrom" | "range"> {
  let picked: Food["range"];
  if (range && typeof range === "object") {
    const { from, to } = range as Record<string, unknown>;
    if (typeof from === "string" && typeof to === "string" && DAY.test(from) && DAY.test(to))
      picked = from <= to ? { from, to } : { from: to, to: from };
  }
  const mode = daysFrom === "payday" || (daysFrom === "custom" && picked) ? daysFrom : undefined;
  return { ...(mode ? { daysFrom: mode } : {}), ...(picked ? { range: picked } : {}) };
}

const planEmpty = (p: Plan) => !Object.keys(p.meals).length && !p.pots.length && !Object.keys(p.spent).length;

/** Reads the stored value: { overrides, lists, plan }, or the older flat object of overrides. */
function parseStored(raw: string | null | undefined): Food {
  const parsed = JSON.parse(raw || "{}");
  if (parsed && typeof parsed === "object" && ("overrides" in parsed || "lists" in parsed || "plan" in parsed)) {
    return {
      overrides: cleanOverrides(parsed.overrides),
      lists: cleanLists(parsed.lists),
      plan: cleanPlan(parsed.plan),
      ...cleanDaysFrom(parsed.daysFrom, parsed.range),
    };
  }
  return {
    overrides: cleanOverrides(parsed),
    lists: {},
    plan: cleanPlan(null),
  };
}

export const onRequestGet = authed(async ({ env }, userId) => {
  let food: Food = { overrides: {}, lists: {}, plan: cleanPlan(null) };
  try {
    const row = await env.DB.prepare("SELECT food_overrides FROM app_settings WHERE user_id = ?")
      .bind(userId)
      .first<{ food_overrides: string | null }>();
    food = parseStored(row?.food_overrides);
  } catch {
    /* bad data, or migration 017 not run yet: fall back to the budget's figures */
  }
  return json(food);
});

/**
 * Body: { overrides: { income?, rent?, subs?, other?, days? },
 *         lists?: { income?|rent?|subs?|other?: { removed: number[], added: { id, label, amount }[] } },
 *         plan?: { meals: { "YYYY-MM-DD:meal": text }, pots: { id, name, slots: string[] }[],
 *                 spent: { "YYYY-MM-DD" | "YYYY-MM-DD:meal": amount } },
 *         daysFrom?: "month" | "payday" | "custom", range?: { from, to } (with "custom") }.
 * Empty objects clear them.
 */
export const onRequestPut = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const food: Food = {
    overrides: cleanOverrides(body.overrides),
    lists: cleanLists(body.lists),
    plan: cleanPlan(body.plan),
    ...cleanDaysFrom(body.daysFrom, body.range),
  };
  const empty =
    !Object.keys(food.overrides).length && !Object.keys(food.lists).length && planEmpty(food.plan) && !food.daysFrom && !food.range;
  await env.DB.prepare(
    `INSERT INTO app_settings (user_id, food_overrides) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET food_overrides = excluded.food_overrides`,
  )
    .bind(userId, empty ? null : JSON.stringify(food))
    .run();
  return json(food);
});
