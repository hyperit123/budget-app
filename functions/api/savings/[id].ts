import { authed, fail, idParam, ok, readBody } from "../_lib";

export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  await ctx.env.DB.prepare("DELETE FROM savings_accounts WHERE id = ? AND user_id = ?").bind(id, userId).run();
  return ok();
});

/** Flip one of the account's display flags. Body: { affordability_visible?, include_in_net? }. */
export const onRequestPatch = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  const body = await readBody(ctx.request);

  for (const column of ["affordability_visible", "include_in_net"] as const) {
    if (column in body) {
      await ctx.env.DB.prepare(`UPDATE savings_accounts SET ${column} = ? WHERE id = ? AND user_id = ?`)
        .bind(body[column] ? 1 : 0, id, userId)
        .run();
    }
  }
  return ok();
});
