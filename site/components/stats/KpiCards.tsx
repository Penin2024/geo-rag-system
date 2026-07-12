"use client";

interface KpiCardsProps {
  overview: {
    totalQuestions?: number;
    todayQuestions?: number;
    activeUsers?: number;
    avgConfidence?: number;
    changeTotal?: number;
    changeToday?: number;
    changeUsers?: number;
    changeConfidence?: number;
  } | null;
}

function changeDisplay(change: number | undefined): string {
  if (change == null || change === 0) return "-";
  return change > 0 ? `↑${change}%` : `↓${Math.abs(change)}%`;
}

function changeColor(change: number | undefined): string {
  if (change == null) return "text-[#A1A1AA]";
  return change > 0 ? "text-[#16A34A]" : change < 0 ? "text-[#DC2626]" : "text-[#A1A1AA]";
}

export default function KpiCards({ overview }: KpiCardsProps) {
  if (!overview) return null;

  const cards = [
    { label: "总提问数", value: overview.totalQuestions ?? "-", change: overview.changeTotal },
    { label: "今日提问", value: overview.todayQuestions ?? "-", change: overview.changeToday },
    { label: "活跃用户", value: overview.activeUsers ?? "-", change: overview.changeUsers },
    { label: "平均置信度", value: overview.avgConfidence != null ? (overview.avgConfidence * 100).toFixed(1) + "%" : "-", change: overview.changeConfidence },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => (
        <div key={card.label} className="bg-white border border-[#E4E4E7] rounded-lg p-4">
          <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-1">
            {card.label}
          </div>
          <div className="text-2xl font-semibold text-[#09090B] mb-1">{card.value}</div>
          <div className={`text-[11px] font-medium ${changeColor(card.change)}`}>
            {changeDisplay(card.change)}
          </div>
        </div>
      ))}
    </div>
  );
}
