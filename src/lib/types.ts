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

export type TransactionKind = "expense" | "payment" | "income" | "savings";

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
  savings_direction: "deposit" | "withdraw" | null;
  savings_name: string | null;
  category_name: string | null;
  category_color: string | null;
}

export interface RecurringData {
  items: RecurringItem[];
  categories: Category[];
  savings: SavingsOption[];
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
}

export interface Dashboard {
  income: number;
  expense: number;
  savingsDeposits: number;
  savingsWithdrawals: number;
  netWorth: number;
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
