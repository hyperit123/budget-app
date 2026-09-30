import { getCategoriesForUser } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { addCategory, deleteCategory } from "../actions";

export const dynamic = "force-dynamic";


export default async function CategoriesPage() {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const cats = [...(await getCategoriesForUser(userId))].sort(
    (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)
  );

  return (
    <div className="space-y-8">
      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">new category</div>
        <form action={addCategory} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-4 lg:gap-2">
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">name</label>
            <input name="name" required className="input" placeholder="e.g. Utilities" />
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">type</label>
            <select name="type" className="input" defaultValue="expense">
              <option value="expense">expense</option>
              <option value="income">income</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">color</label>
            <input name="color" type="color" defaultValue="#f59e0b" className="input h-[34px] p-1" />
          </div>
          <button className="bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            add
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
        {cats.map((c) => (
          <div
            key={c.id}
            className="min-w-0 overflow-hidden bg-panel border border-border rounded-lg p-3 flex items-center justify-between gap-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
              <div className="min-w-0">
                <div className="text-sm truncate">{c.name}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted">
                  <span>{c.type}</span>
                  {c.user_id === null && (
                    <span className="border border-border rounded px-1">shared</span>
                  )}
                </div>
              </div>
            </div>
            {c.user_id !== null && (
              <form action={deleteCategory.bind(null, c.id)} className="shrink-0">
                <button className="tap text-muted hover:text-red-400 text-xs">delete</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
