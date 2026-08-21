import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function getDB(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true });
  return (env as unknown as CloudflareEnv).DB;
}

export type Category = {
  id: number;
  name: string;
  type: "income" | "expense";
  color: string;
};

export type Transaction = {
  id: number;
  amount: number;
  description: string | null;
  category_id: number | null;
  type: "income" | "expense";
  date: string; // YYYY-MM-DD
  created_at: string;
};

export type Recurring = {
  id: number;
  amount: number;
  description: string | null;
  category_id: number | null;
  type: "income" | "expense";
  frequency: "weekly" | "monthly" | "yearly";
  next_due: string;
  active: number;
};
