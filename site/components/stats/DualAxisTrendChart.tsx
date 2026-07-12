"use client";
import { useEffect, useRef, useMemo } from "react";

interface Props {
  data: { date: string; count: number }[];
}

export default function DualAxisTrendChart({ data }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);

  const dailyData = useMemo(() => data || [], [data]);

  const cumulativeData = useMemo(() => {
    let sum = 0;
    return dailyData.map((d) => {
      sum += d.count;
      return { date: d.date, count: sum };
    });
  }, [dailyData]);

  useEffect(() => {
    if (!dailyData || dailyData.length === 0) return;

    let cancelled = false;

    (async () => {
      try {
        const echarts = await import("echarts");
        if (cancelled || !containerRef.current) return;

        const chart = echarts.init(containerRef.current);
        chartRef.current = chart;

        chart.setOption({
          tooltip: {
            trigger: "axis",
            textStyle: { fontSize: 13 },
          },
          legend: {
            data: ["每日问答", "累计问答"],
            top: 0,
            textStyle: { fontSize: 12, color: "#52525B" },
          },
          grid: { left: 40, right: 50, top: 35, bottom: 20 },
          xAxis: {
            type: "category",
            data: dailyData.map((d) => d.date),
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { fontSize: 11, color: "#A1A1AA" },
          },
          yAxis: [
            {
              type: "value",
              name: "每日",
              nameTextStyle: { fontSize: 11, color: "#A1A1AA" },
              axisLine: { show: false },
              axisTick: { show: false },
              splitLine: { lineStyle: { color: "#F4F4F5", type: "dashed" } },
              axisLabel: { fontSize: 11, color: "#A1A1AA" },
            },
            {
              type: "value",
              name: "累计",
              nameTextStyle: { fontSize: 11, color: "#A1A1AA" },
              axisLine: { show: false },
              axisTick: { show: false },
              splitLine: { show: false },
              axisLabel: { fontSize: 11, color: "#A1A1AA" },
            },
          ],
          series: [
            {
              name: "每日问答",
              type: "line",
              data: dailyData.map((d) => d.count),
              smooth: true,
              lineStyle: { color: "#18181B", width: 2 },
              itemStyle: { color: "#18181B" },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "rgba(24,24,27,0.12)" },
                  { offset: 1, color: "rgba(24,24,27,0.01)" },
                ]),
              },
              showSymbol: false,
            } as any,
            {
              name: "累计问答",
              type: "line",
              yAxisIndex: 1,
              data: cumulativeData.map((d) => d.count),
              smooth: true,
              lineStyle: { color: "#71717A", width: 2, type: "dashed" },
              itemStyle: { color: "#71717A" },
              symbol: "diamond",
              symbolSize: 6,
              showSymbol: false,
            } as any,
          ],
        });
      } catch (e) {
        console.error("DualAxisTrendChart init failed:", e);
      }
    })();

    return () => {
      cancelled = true;
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
    };
  }, [dailyData, cumulativeData]);

  if (!dailyData || dailyData.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5 flex items-center justify-center h-[300px]">
        <span className="text-[13px] text-[#A1A1AA]">暂无趋势数据</span>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">双轴趋势</h3>
      <div ref={containerRef} style={{ height: 300, width: "100%" }} />
    </div>
  );
}
