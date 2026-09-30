"use client";

import { memo, useMemo } from "react";
import { del, post } from "@/lib/api";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category } from "@/lib/types";
import { Field, Form, Loaded, Panel, SubmitButton, TextButton } from "@/components/ui";

const KEY = "/api/categories";
type Data = { categories: Category[] };

export default function CategoriesPage() {
  const state = useApi<Data>(KEY);

  return (
    <Loaded state={state}>
      {({ categories }) => (
        <div className="space-y-8">
          <Panel title="new category">
            <Form
              className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-4 lg:gap-2"
              onSubmit={async (v) => {
                await post(KEY, v);
                revalidate();
              }}
            >
              <Field label="name">
                <input name="name" required className="input" placeholder="e.g. Utilities" />
              </Field>
              <Field label="type">
                <select name="type" className="input" defaultValue="expense">
                  <option value="expense">expense</option>
                  <option value="income">income</option>
                </select>
              </Field>
              <Field label="color">
                <input name="color" type="color" defaultValue="#f59e0b" className="input h-[34px] p-1" />
              </Field>
              <SubmitButton>add</SubmitButton>
            </Form>
          </Panel>

          <CategoryList categories={categories} />
        </div>
      )}
    </Loaded>
  );
}

function CategoryList({ categories }: { categories: Category[] }) {
  const sorted = useMemo(
    () => [...categories].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)),
    [categories],
  );

  async function remove(id: number) {
    setData<Data>(KEY, (d) => ({ categories: d.categories.filter((c) => c.id !== id) }));
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate(); // also restores the row if the delete failed
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
      {sorted.map((c) => (
        <CategoryCard key={c.id} category={c} onDelete={remove} />
      ))}
    </div>
  );
}

const CategoryCard = memo(function CategoryCard({
  category: c,
  onDelete,
}: {
  category: Category;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="min-w-0 overflow-hidden bg-panel border border-border rounded-lg p-3 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
        <div className="min-w-0">
          <div className="text-sm truncate">{c.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted">
            <span>{c.type}</span>
            {c.user_id === null && <span className="border border-border rounded px-1">shared</span>}
          </div>
        </div>
      </div>
      {c.user_id !== null && (
        <div className="shrink-0">
          <TextButton tone="danger" onClick={() => onDelete(c.id)}>
            delete
          </TextButton>
        </div>
      )}
    </div>
  );
});
