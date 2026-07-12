"use client";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import KpiCards from "@/components/stats/KpiCards";
import QuestionTrendChart from "@/components/stats/QuestionTrendChart";
import IntentPieChart from "@/components/stats/IntentPieChart";
import TermWordCloud from "@/components/stats/TermWordCloud";
import TermFrequencyBar from "@/components/stats/TermFrequencyBar";
import DualAxisTrendChart from "@/components/stats/DualAxisTrendChart";
import HotQuestionsTable from "@/components/stats/HotQuestionsTable";
import { mockOverview, mockDaily, mockIntents, mockTermFrequency, mockHotQuestions } from "@/components/stats/mock-data";

export default function StatsPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  const [range, setRange] = useState("30");

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  const daily = mockDaily(Number(range));
  const total = daily.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto py-8 px-[10%] max-w-[1200px] mx-auto w-full">

        {/* 区域 1: 标题栏 + 时间范围选择器 */}
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold tracking-[-0.01em]">统计看板</h1>
          <select
            value={range}
            onChange={e => setRange(e.target.value)}
            className="px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white outline-none focus:border-[#3F3F46] cursor-pointer"
          >
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="90">最近 90 天</option>
          </select>
        </div>

        {/* 区域 2: KPI 指标卡片 */}
        <div className="mb-6">
          <KpiCards overview={mockOverview} />
        </div>

        {/* 区域 3: 2:1 分栏 — 问答趋势折线图 + 意图环形图 */}
        <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4 mb-6">
          <QuestionTrendChart data={daily} />
          <IntentPieChart data={mockIntents} total={total} />
        </div>

        {/* 区域 4: 专业术语词云（全宽） */}
        <div className="mb-6">
          <TermWordCloud data={mockTermFrequency} />
        </div>

        {/* 区域 5: 1:1 分栏 — 术语水平柱状图 + 双轴趋势 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <TermFrequencyBar data={mockTermFrequency} />
          <DualAxisTrendChart data={daily} />
        </div>

        {/* 区域 6: 热门问题表格（全宽） */}
        <div>
          <HotQuestionsTable data={mockHotQuestions} />
        </div>

      </div>
    </div>
  );
}
