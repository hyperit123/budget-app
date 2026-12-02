export interface AuthUser {
  id: number;
  email: string;
}

export interface Category {
  id: number;
  user_id: number | null; // null = shared with everyone
  name: string;
  type: "income" | "expense";
  color: string;
}

export interface SavingsOption {
  id: number;
  name: string;
  balance: number;
}

export type TransactionKind = "expense" | "income" | "savings";

export interface Transaction {
  id: number;
  amount: number;
  description: string | null;
  type: "income" | "expense";
  transaction_kind: TransactionKind | null;
  date: string;
  savings_account_id: number | null;
  category_name: string | null;
  category_color: string | null;
}

export interface TransactionsData {
  transactions: Transaction[];
  /** True when older transactions exist beyond the ones returned. */
  hasMore: boolean;
  categories: Category[];
  savings: SavingsOption[];
}

export interface RecurringItem {
  id: number;
  amount: number;
  description: string | null;
  type: "income" | "expense";
  frequency: "weekly" | "monthly" | "yearly";
  next_due: string;
  active: number;
  /** 1 when it is due on pay day instead of a fixed date. */
  due_on_payday: number;
  /** 1 when an occurrence on a weekend is due the Friday before (monthly and yearly items). */
  avoid_weekends: number;
  /** With avoid_weekends: the day of month it is really due; next_due may be the Friday before. */
  due_day: number | null;
  savings_direction: "deposit" | "withdraw" | null;
  savings_name: string | null;
  category_name: string | null;
  category_color: string | null;
}

/** An edit to a recurring item: scheduled (applied_at null) or in effect, which makes it history. */
export interface RecurringChange {
  id: number;
  recurring_id: number;
  effective_from: string;
  amount: number;
  description: string | null;
  /** 0 = pay day, 1-31 = day of month, null = not changed. */
  due_day: number | null;
  old_amount: number | null;
  old_description: string | null;
  old_due_day: number | null;
  applied_at: string | null;
}

/** An occurrence of a recurring item that became a transaction. */
export interface RecurringPost {
  id: number;
  recurring_id: number;
  occurrence: string;
  kind: "early" | "auto";
  /** Which pay it counts against: -1 last, 0 this, 1 next. */
  charged_to: -1 | 0 | 1;
  created_at: string;
  amount: number;
  description: string | null;
  type: "income" | "expense";
  savings_account_id: number | null;
  category_name: string | null;
  category_color: string | null;
  savings_name: string | null;
}

export interface RecurringData {
  items: RecurringItem[];
  categories: Category[];
  savings: SavingsOption[];
  payday: number;
  changes: RecurringChange[];
  posts: RecurringPost[];
}

export type SavingsType = "emergency" | "holiday" | "home" | "retirement" | "general";

export interface SavingsAccount {
  id: number;
  name: string;
  type: SavingsType;
  balance: number;
  target: number;
  monthly_contribution: number;
  interest_rate: number;
  affordability_visible: number;
  include_in_net: number;
  /** 1 when part of the balance counts toward net available. */
  add_to_net: number;
  /** 1 when the whole balance counts toward net available. */
  add_to_net_all: number;
  /** Otherwise, how much stays in savings; everything above it counts. */
  add_to_net_keep: number;
}

export interface Dashboard {
  income: number;
  expense: number;
  savingsDeposits: number;
  savingsWithdrawals: number;
  /** The slice of savings balances the user chose to add to net available. */
  fromSavings: number;
  payday: number;
  byCategory: { name: string; color: string; value: number }[];
  monthly: { month: string; income: number; expense: number }[];
}

export interface AccountInfo {
  email: string;
  created_at: string;
  total: number;
  old: number;
}
