import { authed, fail, idParam, ok, readBody } from "../_lib";

export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  await ctx.env.DB.prepare("DELETE FROM recurring WHERE id = ? AND user_id = ?").bind(id, userId).run();
  return ok();
});

/** Pause or resume. Body: { active: boolean }. */
export const onRequestPatch = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  const { active } = await readBody(ctx.request);
  await ctx.env.DB.prepare("UPDATE recurring SET active = ? WHERE id = ? AND user_id = ?")
    .bind(active ? 1 : 0, id, userId)
    .run();
  return ok();
});
