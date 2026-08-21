import { getDB } from "@/lib/db";
import { addCategory, deleteCategory } from "../actions";

export const dynamic = "force-dynamic";


export default async function CategoriesPage() {
  const db = await getDB();
  const categories = await db.prepare("SELECT * FROM categories ORDER BY type, name").all();
  const cats = (categories.results || []) as any[];

  return (
    <div className="space-y-8">
      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">new category</div>
        <form action={addCategory} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-4 lg:gap-2">
          <div>
            <label className="block text-[10px] text-muted mb-1">name</label>
            <input name="name" required className="input" placeholder="e.g. Utilities" />
          </div>
          <div>
            <label className="block text-[10px] text-muted mb-1">type</label>
            <select name="type" className="input" defaultValue="expense">
              <option value="expense">expense</option>
              <option value="income">income</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-muted mb-1">color</label>
            <input name="color" type="color" defaultValue="#f59e0b" className="input h-[34px] p-1" />
          </div>
          <button className="bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            add
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {cats.map((c) => (
          <div
            key={c.id}
            className="bg-panel border border-border rounded-lg p-3 flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
              <span className="text-sm">{c.name}</span>
              <span className="text-[10px] text-muted">{c.type}</span>
            </div>
            <form action={deleteCategory.bind(null, c.id)}>
              <button className="text-muted hover:text-red-400 text-xs">delete</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
