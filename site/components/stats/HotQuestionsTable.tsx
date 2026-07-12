"use client";

interface Props {
  data: { question: string; count: number; lastAskedAt: string }[];
}

export default function HotQuestionsTable({ data }: Props) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
        <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">热门问题</h3>
        <div className="flex items-center justify-center h-32">
          <span className="text-[13px] text-[#A1A1AA]">暂无数据</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E4E4E7] rounded-lg p-5">
      <h3 className="text-[13px] font-semibold text-[#09090B] mb-4">热门问题 TOP {data.length}</h3>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-[#E4E4E7]">
            <th className="text-left p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] w-10">#</th>
            <th className="text-left p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">问题</th>
            <th className="text-right p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] w-16">次数</th>
            <th className="text-right p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] w-28">最近提问</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item, i) => (
            <tr key={i} className="border-b border-[#F4F4F5] hover:bg-[#FAFAFA] transition-colors">
              <td className="p-2.5 text-[#A1A1AA] text-[11px] font-medium">{i + 1}</td>
              <td className="p-2.5 text-[#09090B] max-w-[340px] truncate">{item.question}</td>
              <td className="p-2.5 text-right text-[#52525B] font-medium">{item.count}</td>
              <td className="p-2.5 text-right text-[#A1A1AA] text-[11px]">{item.lastAskedAt || "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
