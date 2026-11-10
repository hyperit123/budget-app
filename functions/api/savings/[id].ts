import { authed, fail, idParam, num, ok, readBody } from "../_lib";

export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  await ctx.env.DB.prepare("DELETE FROM savings_accounts WHERE id = ? AND user_id = ?").bind(id, userId).run();
  return ok();
});

/**
 * Flip one of the account's flags ({ affordability_visible?, include_in_net?, add_to_net?, add_to_net_all? })
 * or set how much of its balance stays in savings when the rest counts toward net available ({ add_to_net_keep? }).
 */
export const onRequestPatch = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  const body = await readBody(ctx.request);

  for (const column of ["affordability_visible", "include_in_net", "add_to_net", "add_to_net_all"] as const) {
    if (column in body) {
      await ctx.env.DB.prepare(`UPDATE savings_accounts SET ${column} = ? WHERE id = ? AND user_id = ?`)
        .bind(body[column] ? 1 : 0, id, userId)
        .run();
    }
  }
  if ("add_to_net_keep" in body) {
    await ctx.env.DB.prepare("UPDATE savings_accounts SET add_to_net_keep = ? WHERE id = ? AND user_id = ?")
      .bind(Math.max(0, num(body.add_to_net_keep)), id, userId)
      .run();
  }
  return ok();
});
