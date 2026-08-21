"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

type Point = { month: string; income: number; expense: number };

export default function MonthlyChart({ data }: { data: Point[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#262b36" vertical={false} />
        <XAxis dataKey="month" stroke="#8b93a5" fontSize={12} />
        <YAxis stroke="#8b93a5" fontSize={12} />
        <Tooltip
          contentStyle={{ background: "#171a21", border: "1px solid #262b36", fontSize: 12 }}
          formatter={(value: number) => `${value.toFixed(2)} kr`}
        />
        <Bar dataKey="income" fill="#22c55e" radius={[3, 3, 0, 0]} />
        <Bar dataKey="expense" fill="#f59e0b" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
