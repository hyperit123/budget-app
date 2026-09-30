"use client";

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";

type Slice = { name: string; value: number; color: string };

export default function CategoryChart({ data }: { data: Slice[] }) {
  if (data.length === 0) {
    return <div className="text-muted text-sm py-10 text-center">No expenses logged yet.</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={55}
          outerRadius={90}
          paddingAngle={2}
        >
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.color} stroke="#0f1115" strokeWidth={2} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{ background: "#171a21", border: "1px solid #262b36", fontSize: 12 }}
          itemStyle={{ color: "#f3f4f6" }}
          labelStyle={{ color: "#f3f4f6" }}
          formatter={(value: number) => `${value.toFixed(2)} kr`}
        />
        <Legend
          wrapperStyle={{ fontSize: 12 }}
          formatter={(value) => <span style={{ color: "#f3f4f6" }}>{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
