// ============================================================
// Mock Data — 地质录井智能问答系统
// ============================================================

export interface User {
  id: string; username: string; fullName: string; email: string;
  role: "admin" | "user"; status: "active" | "disabled";
  registeredAt: string; lastLoginAt: string;
}
export interface Document {
  id: string; title: string; category: string; fileType: string; fileSize: string;
  chunkCount: number | null; status: "done" | "processing" | "pending" | "failed";
  uploadedAt: string; uploadedBy: string;
}
export interface Term {
  id: string; termCn: string; termEn: string; abbreviation: string;
  category: string; definition: string; createdAt: string;
}
export interface Category {
  id: string; name: string; parentId: string | null; sortOrder: number; documentCount: number;
}
export interface ChatSession { id: string; title: string; updatedAt: string; }
export interface QARecord {
  id: string; question: string; answer: string; username: string; intent: string;
  confidence: number; subQuestions: string[];
  kgPath: { nodes: { label: string; type: string }[]; edges: { from: number; to: number; relation: string }[] };
  sources: { title: string; snippet: string; score: number }[];
  latencyMs: number; createdAt: string;
}
export interface DailyStat { date: string; count: number; }
export interface IntentStat { intent: string; count: number; percentage: number; }
export interface HotQuestion { question: string; count: number; lastAskedAt: string; }
export interface AuditLog { time: string; user: string; action: string; detail: string; }

// ---- 用户 ----
export const users: User[] = [
  { id: "1", username: "admin", fullName: "系统管理员", email: "admin@geolog.com", role: "admin", status: "active", registeredAt: "2026-03-01", lastLoginAt: "2026-05-04 14:30" },
  { id: "2", username: "zhangw", fullName: "张伟", email: "zhang@petro.com", role: "admin", status: "active", registeredAt: "2026-03-05", lastLoginAt: "2026-05-04 10:15" },
  { id: "3", username: "liuy", fullName: "刘洋", email: "liu@petro.com", role: "user", status: "active", registeredAt: "2026-03-08", lastLoginAt: "2026-05-03 16:00" },
  { id: "4", username: "wangh", fullName: "王辉", email: "wang@petro.com", role: "user", status: "disabled", registeredAt: "2026-03-10", lastLoginAt: "2026-04-28 09:30" },
  { id: "5", username: "chenm", fullName: "陈明", email: "chen@petro.com", role: "user", status: "active", registeredAt: "2026-03-15", lastLoginAt: "2026-05-04 08:45" },
];

// ---- 文档 ----
export const documents: Document[] = [
  { id: "1", title: "中石化地质录井规范（2012版）", category: "录井规范", fileType: "DOC", fileSize: "1.2 MB", chunkCount: 45, status: "done", uploadedAt: "2026-03-15", uploadedBy: "admin" },
  { id: "2", title: "完井地质报告编写规范", category: "报告编写", fileType: "PDF", fileSize: "3.4 MB", chunkCount: 89, status: "done", uploadedAt: "2026-03-14", uploadedBy: "zhangw" },
  { id: "3", title: "录井资料采集与整理规范（修订版）", category: "录井规范", fileType: "PDF", fileSize: "5.1 MB", chunkCount: 120, status: "processing", uploadedAt: "2026-03-13", uploadedBy: "admin" },
  { id: "4", title: "石油工程英语——郭凡主编", category: "术语词汇", fileType: "PDF", fileSize: "8.2 MB", chunkCount: null, status: "failed", uploadedAt: "2026-03-12", uploadedBy: "admin" },
  { id: "5", title: "ATSJ09钻时气测录井数据模板", category: "日报规则", fileType: "XLS", fileSize: "256 KB", chunkCount: 15, status: "done", uploadedAt: "2026-03-10", uploadedBy: "admin" },
  { id: "6", title: "ATSJ61钻井地质日报模板", category: "日报规则", fileType: "XLS", fileSize: "320 KB", chunkCount: 22, status: "done", uploadedAt: "2026-03-09", uploadedBy: "admin" },
  { id: "7", title: "ATSJ04分段钻井液性能数据模板", category: "日报规则", fileType: "XLS", fileSize: "180 KB", chunkCount: 10, status: "done", uploadedAt: "2026-03-08", uploadedBy: "zhangw" },
  { id: "8", title: "石油专业词汇——15大类中英对照", category: "术语词汇", fileType: "XLS", fileSize: "512 KB", chunkCount: 48, status: "done", uploadedAt: "2026-03-07", uploadedBy: "admin" },
];

// ---- 分类 ----
export const categories: Category[] = [
  { id: "1", name: "录井规范", parentId: null, sortOrder: 1, documentCount: 18 },
  { id: "2", name: "中石化标准", parentId: "1", sortOrder: 1, documentCount: 12 },
  { id: "3", name: "中石油标准", parentId: "1", sortOrder: 2, documentCount: 6 },
  { id: "4", name: "术语词汇", parentId: null, sortOrder: 2, documentCount: 15 },
  { id: "5", name: "日报规则", parentId: null, sortOrder: 3, documentCount: 14 },
  { id: "6", name: "报告编写", parentId: null, sortOrder: 4, documentCount: 9 },
];

// ---- 术语 ----
export const terms: Term[] = [
  { id: "1", termCn: "钻时", termEn: "Rate of Penetration", abbreviation: "ROP", category: "设备", definition: "钻进单位进尺所消耗的时间，通常以min/m表示。它反映地层的可钻性，是评价钻进效率和识别岩性变化的关键参数。", createdAt: "2026-03-15" },
  { id: "2", termCn: "钻压", termEn: "Weight on Bit", abbreviation: "WOB", category: "设备", definition: "施加在钻头上的向下压力，以kN计量。适当的钻压可确保高效破岩，同时防止钻头过早磨损或钻柱屈曲。", createdAt: "2026-03-14" },
  { id: "3", termCn: "泥浆密度", termEn: "Mud Weight", abbreviation: "MW", category: "操作", definition: "钻井液单位体积的质量，通常以g/cm³表示。是控制地层压力、防止井涌或井漏的首要参数。", createdAt: "2026-03-13" },
  { id: "4", termCn: "气测录井", termEn: "Gas Logging", abbreviation: "GL", category: "操作", definition: "连续检测和分析钻井液返出物中烃类气体含量及组分的方法。是钻进过程中发现油气显示的最直接、最快速的手段。", createdAt: "2026-03-12" },
  { id: "5", termCn: "防喷器", termEn: "Blowout Preventer", abbreviation: "BOP", category: "安全", definition: "安装在井口的关键井控设备，用于在钻井过程中密封、控制和监测井筒。是防止井喷的最后一道防线。", createdAt: "2026-03-10" },
  { id: "6", termCn: "砂岩", termEn: "Sandstone", abbreviation: "--", category: "地质", definition: "以砂级颗粒（0.0625-2mm）为主的沉积岩，主要矿物成分为石英和长石。是石油地质中最常见的储集岩类型之一。", createdAt: "2026-03-08" },
  { id: "7", termCn: "泥岩", termEn: "Shale", abbreviation: "--", category: "地质", definition: "由粘土矿物和粉砂级颗粒组成的细粒沉积岩。在含油气系统中，泥岩通常既是烃源岩又是盖层。", createdAt: "2026-03-07" },
  { id: "8", termCn: "井涌", termEn: "Kick", abbreviation: "--", category: "安全", definition: "地层流体（油、气或水）因地层压力超过液柱压力而侵入井筒的现象。若不加以控制，可能升级为井喷。", createdAt: "2026-03-06" },
  { id: "9", termCn: "套管", termEn: "Casing", abbreviation: "--", category: "设备", definition: "下入已钻井眼内并用水泥固定的钢管柱，用于防止井壁坍塌、封隔地层、提供后续钻进和生产的压力控制。", createdAt: "2026-03-05" },
  { id: "10", termCn: "井漏", termEn: "Lost Circulation", abbreviation: "LC", category: "操作", definition: "钻井液因地层裂缝、溶洞或高渗透带而部分或全部漏入地层的现象。是最常见且代价最高的钻井复杂情况之一。", createdAt: "2026-03-04" },
];

// ---- 会话列表 ----
export const chatSessions: ChatSession[] = [
  { id: "1", title: "钻时异常的判断方法", updatedAt: "2026-05-04 14:32" },
  { id: "2", title: "ATSJ09日报表填写规则", updatedAt: "2026-05-03 10:15" },
  { id: "3", title: "什么是气测录井", updatedAt: "2026-05-03 09:00" },
  { id: "4", title: "防喷器试压标准步骤", updatedAt: "2026-05-02 16:45" },
  { id: "5", title: "砂岩地层泥浆密度正常范围", updatedAt: "2026-05-02 14:30" },
];

// ---- 完整AI回答（流式模拟用） ----
export const sampleAnswer = `## 分析过程

**1. 钻时异常降低的原因**

钻时突然降低（ROP突增）通常由以下因素引起：

- 钻遇疏松地层或天然裂缝发育带，岩石破碎阻力显著减小
- 钻遇含油气层，孔隙压力升高导致岩石有效围压降低
- 钻头磨损或损坏导致破岩模式异常
- 由硬地层进入软地层（如致密灰岩进入多孔砂岩）

**2. 结合气测值进行综合判断**

气测录井数据提供了关键的鉴别诊断依据：

- 钻遇油气层时，全烃及组分值显著升高，并伴随特征性的色谱组分变化
- 纯钻头异常或地层变化不含烃类时，通常不会引起气测值异常
- 需要将实时的气测曲线与钻时曲线进行交叉对比，综合分析

## 鉴别诊断对照表

| 判断指标 | 油气层特征 | 钻头异常特征 |
|---|---|---|
| 钻时 | 突然降低，持续偏低 | 逐渐或波动性升高 |
| 气测全烃/组分 | 全烃及组分显著升高 | 无明显变化 |
| 岩屑 | 可见油染、荧光、气泡 | 无油气显示 |
| 泥浆性能 | 密度可能下降，粘度可能上升 | 一般无变化 |
| 扭矩/摩阻 | 进入产层时可能略有增加 | 可能出现异常波动 |
| 后效气 | 可能观察到后效气增加 | 无变化 |

## 结论

在砂泥岩地层中，钻时降低与气测值升高同时出现时，钻遇油气层的概率很高。建议采取以下措施：

1. 停钻循环观察，监测泥浆池液面和出口流量变化
2. 立即采集岩屑样品，进行荧光和岩屑气分析
3. 连续监测全烃和色谱组分变化趋势至少2-3个循环
4. 确认油气显示后，及时报告现场地质监督，准备MDT取样或取心
5. 将全部观察数据记录在ATSJ24油气显示综合数据表中

> 注意：务必与邻井数据和钻前地质预测进行交叉验证。现场地质监督对解释结论拥有最终决定权。`;

// ---- 问答记录 ----
export const qaRecords: QARecord[] = [
  {
    id: "1", question: "砂泥岩地层钻时突然加快、气测值升高，怎么判断是油气层还是钻头异常？", answer: sampleAnswer, username: "张伟", intent: "故障诊断", confidence: 0.94,
    subQuestions: ["钻时异常原因分析", "气测值升高判断", "油气层识别特征", "钻头异常排除"],
    kgPath: {
      nodes: [{ label: "钻时异常", type: "phenomenon" }, { label: "钻遇油气层", type: "cause" }, { label: "气测值升高", type: "phenomenon" }, { label: "油气显示", type: "result" }],
      edges: [{ from: 0, to: 1, relation: "引起" }, { from: 1, to: 2, relation: "伴随" }, { from: 2, to: 3, relation: "指示" }],
    },
    sources: [
      { title: "录井规范·第5章 钻时录井", snippet: "钻时是指钻进单位进尺所消耗的时间。钻时异常包括突然升高或降低，通常由岩性变化、地层压力异常或钻头工况变化引起。发现钻时异常应结合气测、岩屑、钻井液录井数据进行综合判断。", score: 0.92 },
      { title: "完井报告编写规范·油气显示判断", snippet: "钻进过程中识别的油气显示应在完井报告中详细描述，包括显示井段深度、钻时变化幅度、对应气测全烃及组分值、岩屑含油产状及荧光描述、综合解释结论。", score: 0.87 },
      { title: "日报规则·ATSJ09钻时字段", snippet: "ATSJ09钻时字段类型DECIMAL(5,2)，单位min/m。正常范围：与邻井同层位数据对比偏差<20%。异常判断：单点偏差>30%或连续5m趋势变化>50%。", score: 0.81 },
    ],
    latencyMs: 2340, createdAt: "2026-05-04 14:32",
  },
  {
    id: "2", question: "ATSJ09日报表怎么填写？", answer: "## ATSJ09——钻时气测录井数据表\n\nATSJ09是中石化钻井日报中记录钻时和气测数据核心表格。\n\n### 关键字段\n\n1. **井号** (VARCHAR 32)：标准12位井标识符\n2. **井深** (DECIMAL 8,2)：测量深度，单位米\n3. **钻时** (DECIMAL 5,2)：单位 min/m\n4. **全烃** (DECIMAL 6,2)：单位 %\n\n### 填写规则\n\n- 钻时按每米记录，每5m井段取平均值上报\n- 气测值按迟到井深（岩屑原始钻遇深度）记录\n- 需与ATSJ24油气显示综合数据交叉验证一致性", username: "刘洋", intent: "日报规则", confidence: 0.91,
    subQuestions: ["ATSJ09表结构", "关键字段定义", "数据录入规则"],
    kgPath: { nodes: [{ label: "ATSJ09", type: "template" }, { label: "钻时字段", type: "field" }, { label: "DECIMAL(5,2)", type: "type" }], edges: [{ from: 0, to: 1, relation: "包含" }, { from: 1, to: 2, relation: "类型为" }] },
    sources: [{ title: "日报规则·ATSJ09字段规范", snippet: "钻时字段类型DECIMAL(5,2)，单位min/m。每米记录，5m间隔取平均值上报。", score: 0.95 }],
    latencyMs: 1850, createdAt: "2026-05-03 10:15",
  },
  {
    id: "3", question: "什么是气测录井？", answer: "## 气测录井\n\n气测录井是一种通过连续检测钻井液返出物中烃类气体含量和组分来评价油气显示的录井方法。\n\n### 检测方式\n\n- **全烃检测**：测量钻井液中所有可燃气体的总含量\n- **色谱分析**：分离并定量检测各气体组分（C1-C5）\n\n### 应用价值\n\n气测录井是钻进过程中发现油气显示最直接、最快速的方法，在测井作业开展之前即可提供实时的地层流体信息。", username: "王辉", intent: "术语查询", confidence: 0.97,
    subQuestions: ["气测录井定义", "检测方法", "应用场景"],
    kgPath: { nodes: [{ label: "气测录井", type: "concept" }, { label: "全烃检测", type: "method" }, { label: "色谱分析", type: "method" }], edges: [{ from: 0, to: 1, relation: "采用" }, { from: 0, to: 2, relation: "采用" }] },
    sources: [{ title: "石油术语词典·气测录井", snippet: "气测录井：通过连续检测钻井液中烃类气体含量评价油气显示的录井方法。", score: 0.98 }],
    latencyMs: 1200, createdAt: "2026-05-03 09:00",
  },
];

// ---- 统计数据 ----
export const dailyStats: DailyStat[] = [
  { date: "04-05", count: 12 }, { date: "04-08", count: 18 }, { date: "04-11", count: 15 }, { date: "04-14", count: 22 }, { date: "04-17", count: 28 }, { date: "04-20", count: 35 }, { date: "04-23", count: 30 }, { date: "04-26", count: 38 }, { date: "04-29", count: 42 }, { date: "05-01", count: 45 }, { date: "05-03", count: 52 }, { date: "05-04", count: 23 },
];

export const intentStats: IntentStat[] = [
  { intent: "规范检索", count: 436, percentage: 35 },
  { intent: "故障诊断", count: 349, percentage: 28 },
  { intent: "术语查询", count: 249, percentage: 20 },
  { intent: "日报规则", count: 150, percentage: 12 },
  { intent: "其他", count: 63, percentage: 5 },
];

export const hotQuestions: HotQuestion[] = [
  { question: "钻时异常的原因有哪些？如何诊断？", count: 47, lastAskedAt: "2026-05-04" },
  { question: "ATSJ09日报表怎么填写？", count: 38, lastAskedAt: "2026-05-04" },
  { question: "什么是气测录井？它的工作原理是什么？", count: 35, lastAskedAt: "2026-05-03" },
  { question: "防喷器试压的标准步骤是什么？", count: 31, lastAskedAt: "2026-05-03" },
  { question: "砂岩地层泥浆密度正常范围是多少？", count: 28, lastAskedAt: "2026-05-02" },
  { question: "如何区分岩屑中的油气显示和泥浆添加剂？", count: 25, lastAskedAt: "2026-05-02" },
  { question: "完井地质报告包含哪些关键章节？", count: 22, lastAskedAt: "2026-05-01" },
  { question: "井漏的预防和处理方法有哪些？", count: 20, lastAskedAt: "2026-05-01" },
  { question: "气测仪器的正确标定方法是什么？", count: 18, lastAskedAt: "2026-04-30" },
  { question: "后效气和背景气的区别是什么？", count: 16, lastAskedAt: "2026-04-30" },
];

export const auditLogs: AuditLog[] = [
  { time: "2026-05-04 14:30", user: "admin", action: "配置修改", detail: "演示模式 → 开启" },
  { time: "2026-05-04 10:15", user: "admin", action: "配置修改", detail: "用户注册 → 关闭" },
  { time: "2026-05-03 09:00", user: "张伟", action: "文档上传", detail: "录井规范v3.pdf" },
  { time: "2026-05-02 16:20", user: "admin", action: "用户管理", detail: "禁用用户: wangh" },
  { time: "2026-05-02 15:40", user: "admin", action: "配置修改", detail: "LLM → DeepSeek" },
  { time: "2026-05-01 08:30", user: "admin", action: "文档删除", detail: "旧版录井规范2005.doc" },
];

export const overviewStats = {
  totalQuestions: 1247, todayQuestions: 23, activeUsers: 18, avgConfidence: 0.87,
  changeTotal: 12, changeToday: 5, changeUsers: 8, changeConfidence: 0.03,
};
