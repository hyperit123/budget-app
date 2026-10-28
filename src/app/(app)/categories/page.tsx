"use client";

import { memo, useMemo, useState } from "react";
import { del, post } from "@/lib/api";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category } from "@/lib/types";
import { MoreTabs } from "@/components/NavLinks";
import { Field, Form, Loaded, Note, PageHeader, SectionHead, SubmitButton, TextButton } from "@/components/ui";

const KEY = "/api/categories";
type Data = { categories: Category[] };

// Mid-tones of the Jade Paper ramps that read on both the light and dark ground, as hex because the API stores a hex colour.
const SWATCHES = ["#2f9a80", "#0c7a63", "#66d0ae", "#7cc4b0", "#df6a37", "#f08a5d", "#87918c", "#65706b"];

export default function CategoriesPage() {
  const state = useApi<Data>(KEY);

  return (
    <div className="flex flex-col gap-6 sm:gap-7">
      <MoreTabs />
      <PageHeader title="Categories" />
      <Loaded state={state}>
        {({ categories }) => (
          <>
            <NewCategoryForm />
            <CategoryList categories={categories} />
            <Note>Shared categories are available to everyone and can&apos;t be deleted.</Note>
          </>
        )}
      </Loaded>
    </div>
  );
}

function NewCategoryForm() {
  const [color, setColor] = useState(SWATCHES[0]);

  return (
    <Form
      className="card elev-sm gap-3.5 p-4 sm:px-[18px]"
      onSubmit={async (v) => {
        await post(KEY, v);
        revalidate();
      }}
    >
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[240px_auto_minmax(0,1fr)_auto]">
        <Field label="Name">
          <input name="name" required className="input" placeholder="e.g. Utilities" />
        </Field>
        <Field label="Type" className="sm:min-w-max">
          <div className="seg flex sm:inline-flex">
            {(["expense", "income"] as const).map((type) => (
              <label key={type} className="seg-opt flex-1 justify-center whitespace-nowrap capitalize">
                <input type="radio" name="type" value={type} defaultChecked={type === "expense"} />
                {type}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Color">
          <input type="hidden" name="color" value={color} />
          <div role="radiogroup" aria-label="Color" className="flex min-h-9 flex-wrap items-center gap-2.5">
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={color === hex}
                aria-label={hex}
                onClick={() => setColor(hex)}
                className="h-[22px] w-[22px] cursor-pointer rounded-full border-0 p-0"
                style={{
                  background: hex,
                  boxShadow: color === hex ? "0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-text)" : "none",
                }}
              />
            ))}
          </div>
        </Field>
        <SubmitButton icon="plus">Add</SubmitButton>
      </div>
    </Form>
  );
}

function CategoryList({ categories }: { categories: Category[] }) {
  const groups = useMemo(() => {
    const sorted = [...categories].sort((a, b) => a.name.localeCompare(b.name));
    return [
      { title: "Expense", items: sorted.filter((c) => c.type === "expense") },
      { title: "Income", items: sorted.filter((c) => c.type === "income") },
    ];
  }, [categories]);

  async function remove(id: number) {
    setData<Data>(KEY, (d) => ({ categories: d.categories.filter((c) => c.id !== id) }));
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate(); // also restores the row if the delete failed
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-7 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-10">
      {groups.map((g) => (
        <section key={g.title} className="min-w-0">
          <SectionHead title={g.title} hint={g.items.length} />
          <div>
            {g.items.map((c) => (
              <CategoryRow key={c.id} category={c} onDelete={remove} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const CategoryRow = memo(function CategoryRow({
  category: c,
  onDelete,
}: {
  category: Category;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="rule-bottom flex min-h-12 items-center gap-2.5">
      <i aria-hidden="true" className="h-[9px] w-[9px] shrink-0 rounded-full" style={{ background: c.color }} />
      <span className="min-w-0 flex-1 truncate">{c.name}</span>
      {c.user_id === null ? (
        <span className="tag tag-neutral">shared</span>
      ) : (
        <TextButton tone="danger" icon="trash" label={`Delete ${c.name}`} onClick={() => onDelete(c.id)} />
      )}
    </div>
  );
});
