"use client";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

interface Props {
  data: { intent: string; count: number; percentage: number }[];
  total: number;
}

const COLORS = ["#18181B", "#3F3F46", "#52525B", "#71717A", "#A1A1AA", "#D4D4D8"];

export default function IntentPieChart({ data, total }: Props) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5 flex items-center justify-center h-[300px]">
        <span className="text-[13px] text-[#A1A1AA]">暂无意图数据</span>
      </div>
    );
  }

  const chartData = data.map((d, i) => ({
    name: d.intent,
    value: d.count,
    fill: COLORS[i % COLORS.length],
  }));

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">意图分布</h3>
      <div className="relative">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={78}
              paddingAngle={2}
              dataKey="value"
              strokeWidth={0}
            >
              {chartData.map((entry, i) => (
                <Cell key={i} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ borderRadius: 8, border: "1px solid #E4E4E7", fontSize: 13, boxShadow: "none" }}
            />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none" style={{ marginTop: -8 }}>
          <div className="text-2xl font-bold text-[#09090B]">{total}</div>
          <div className="text-[11px] text-[#A1A1AA] mt-0.5">总提问</div>
        </div>
      </div>
      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
        {data.map((d, i) => (
          <div key={d.intent} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
            <span className="text-[11px] text-[#52525B]">{d.intent} {d.percentage}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
