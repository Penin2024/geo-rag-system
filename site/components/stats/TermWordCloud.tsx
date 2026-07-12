"use client";
import { useEffect, useRef } from "react";

interface Props {
  data: { term: string; count: number }[];
}

const COLORS = ["#18181B", "#27272A", "#3F3F46", "#52525B", "#71717A", "#A1A1AA"];

export default function TermWordCloud({ data }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);

  useEffect(() => {
    if (!data || data.length === 0 || !containerRef.current) return;

    let cancelled = false;
    const container = containerRef.current;

    (async () => {
      try {
        const echarts = await import("echarts");

        // Import wordcloud — it self-registers on the echarts namespace
        try {
          await import("echarts-wordcloud");
        } catch {
          console.warn("echarts-wordcloud not available, word cloud disabled");
          return;
        }

        if (cancelled || !container) return;

        if (chartRef.current) {
          chartRef.current.dispose();
        }

        const chart = echarts.init(container);
        chartRef.current = chart;

        chart.setOption({
          tooltip: {
            show: true,
            formatter: (params: any) => `${params.name}: ${params.value} 次`,
            textStyle: { fontSize: 12 },
          },
          series: [
            {
              type: "wordCloud",
              shape: "diamond",
              sizeRange: [16, 56],
              rotationRange: [-30, 30],
              rotationStep: 15,
              gridSize: 10,
              drawOutOfBound: false,
              layoutAnimation: true,
              textStyle: {
                fontFamily: "system-ui, -apple-system, sans-serif",
                fontWeight: 600,
                color() {
                  return COLORS[Math.floor(Math.random() * COLORS.length)];
                },
              },
              emphasis: {
                focus: "self",
                textStyle: {
                  shadowBlur: 10,
                  shadowColor: "rgba(0,0,0,0.2)",
                },
              },
              data: data.map((d) => ({ name: d.term, value: d.count })),
            } as any,
          ],
        });
      } catch (e) {
        console.error("WordCloud init failed:", e);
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
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
        <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">专业术语词云</h3>
        <div className="flex items-center justify-center h-[360px]">
          <span className="text-[13px] text-[#A1A1AA]">暂无术语数据</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">专业术语词云</h3>
      <div ref={containerRef} style={{ height: 360, width: "100%" }} />
    </div>
  );
}
