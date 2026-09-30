import { authed, idParam, fail, ok } from "../_lib";

// Only the owner can delete; shared categories (user_id IS NULL) are protected.
export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  await ctx.env.DB.prepare("DELETE FROM categories WHERE id = ? AND user_id = ?").bind(id, userId).run();
  return ok();
});
