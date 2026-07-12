"use client";
import { useEffect, useRef } from "react";

interface Props {
  data: { term: string; count: number }[];
}

export default function TermFrequencyBar({ data }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);

  useEffect(() => {
    if (!data || data.length === 0) return;

    let cancelled = false;

    (async () => {
      try {
        const echarts = await import("echarts");
        if (cancelled || !containerRef.current) return;

        const chart = echarts.init(containerRef.current);
        chartRef.current = chart;

        const top10 = data.slice(0, 10).reverse();

        chart.setOption({
          tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            textStyle: { fontSize: 13 },
          },
          grid: { left: 90, right: 50, top: 10, bottom: 20 },
          xAxis: {
            type: "value",
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { lineStyle: { color: "#F4F4F5", type: "dashed" } },
            axisLabel: { fontSize: 11, color: "#A1A1AA" },
          },
          yAxis: {
            type: "category",
            data: top10.map((d) => d.term),
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: { fontSize: 11, color: "#3F3F46" },
            inverse: true,
          },
          series: [
            {
              type: "bar",
              data: top10.map((d) => ({
                value: d.count,
                itemStyle: {
                  borderRadius: [0, 3, 3, 0],
                  color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                    { offset: 0, color: "#18181B" },
                    { offset: 1, color: "#52525B" },
                  ]),
                },
              })),
              barWidth: 16,
              label: {
                show: true,
                position: "right",
                formatter: "{c} 次",
                fontSize: 11,
                color: "#A1A1AA",
              },
            } as any,
          ],
        });
      } catch (e) {
        console.error("TermFrequencyBar init failed:", e);
      }
    })();

    return () => {
      cancelled = true;
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
    };
  }, [data]);

  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5 flex items-center justify-center h-[320px]">
        <span className="text-[13px] text-[#A1A1AA]">暂无术语频率数据</span>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">术语频率 TOP 10</h3>
      <div ref={containerRef} style={{ height: 320, width: "100%" }} />
    </div>
  );
}
