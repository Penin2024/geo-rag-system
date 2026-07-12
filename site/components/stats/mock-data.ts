// Mock data for stats dashboard — realistic geological logging domain data

export const mockOverview = {
  totalQuestions: 1284,
  todayQuestions: 23,
  activeUsers: 89,
  avgConfidence: 0.87,
  changeTotal: 18,
  changeToday: 12,
  changeUsers: 8,
  changeConfidence: -0.3,
};

export function mockDaily(days: number) {
  const data: { date: string; count: number }[] = [];
  const now = new Date();
  for (let i = days; i >= 1; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const base = 8 + Math.sin(i * 0.3) * 5;
    const noise = Math.round(Math.random() * 8);
    data.push({ date: `${mm}-${dd}`, count: Math.max(0, Math.round(base) + noise) });
  }
  return data;
}

export const mockIntents = [
  { intent: "术语查询", count: 423, percentage: 33 },
  { intent: "规范检索", count: 308, percentage: 24 },
  { intent: "故障诊断", count: 256, percentage: 20 },
  { intent: "日报规则", count: 180, percentage: 14 },
  { intent: "通用问答", count: 117, percentage: 9 },
];

export const mockTermFrequency = [
  { term: "岩屑录井", count: 142 },
  { term: "气测录井", count: 115 },
  { term: "钻时异常", count: 98 },
  { term: "泥浆密度", count: 87 },
  { term: "荧光显示", count: 82 },
  { term: "地层压力", count: 76 },
  { term: "井控安全", count: 71 },
  { term: "岩性识别", count: 65 },
  { term: "钻压控制", count: 58 },
  { term: "完井报告", count: 52 },
  { term: "防喷器试压", count: 48 },
  { term: "钻井液性能", count: 44 },
  { term: "油气显示", count: 41 },
  { term: "砂岩层", count: 38 },
  { term: "碳酸盐岩", count: 35 },
  { term: "泥岩层", count: 32 },
  { term: "ROP", count: 30 },
  { term: "烃检测", count: 28 },
  { term: "固井质量", count: 25 },
  { term: "地层倾角", count: 22 },
];

export const mockHotQuestions = [
  { question: "钻时突然加快是什么原因？如何判断？", count: 86, lastAskedAt: "2026-05-21" },
  { question: "气测录井中烃含量异常怎么分析？", count: 74, lastAskedAt: "2026-05-21" },
  { question: "岩屑录井的取样间距标准是什么？", count: 68, lastAskedAt: "2026-05-20" },
  { question: "荧光录井的级别划分标准", count: 62, lastAskedAt: "2026-05-20" },
  { question: "防喷器试压的标准步骤和压力要求", count: 57, lastAskedAt: "2026-05-19" },
  { question: "完井地质报告编写规范有哪些要求？", count: 51, lastAskedAt: "2026-05-19" },
  { question: "泥浆密度突然下降说明什么？", count: 48, lastAskedAt: "2026-05-18" },
  { question: "ATSJ09日报表怎么填写钻时数据？", count: 44, lastAskedAt: "2026-05-18" },
  { question: "什么是dc指数？它有什么用途？", count: 41, lastAskedAt: "2026-05-17" },
  { question: "地层压力预测的方法有哪些？", count: 38, lastAskedAt: "2026-05-17" },
];
