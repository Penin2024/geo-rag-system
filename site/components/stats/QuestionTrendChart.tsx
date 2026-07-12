"use client";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area } from "recharts";

interface Props {
  data: { date: string; count: number }[];
}

export default function QuestionTrendChart({ data }: Props) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5 flex items-center justify-center h-[260px]">
        <span className="text-[13px] text-[#A1A1AA]">暂无趋势数据</span>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">问答趋势</h3>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(24,24,27,0.15)" />
              <stop offset="100%" stopColor="rgba(24,24,27,0.02)" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F5" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#A1A1AA" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#A1A1AA" }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid #E4E4E7", fontSize: 13, boxShadow: "none" }}
            labelStyle={{ color: "#A1A1AA", fontSize: 11 }}
          />
          <Area type="monotone" dataKey="count" fill="url(#trendFill)" stroke="none" />
          <Line type="monotone" dataKey="count" stroke="#18181B" strokeWidth={2.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
