# 统计看板可视化升级实施方案

## 一、背景与目标

当前统计看板（`site/app/admin/stats/page.tsx`）使用 Recharts 的柱状图和饼图，存在以下不足：
- 问答趋势用柱状图展示，无法体现连续变化趋势
- 高频术语仅以表格形式展示，缺少直观的可视化
- 整体图表类型单一，视觉层次不够丰富

目标：在不改动任何已有业务功能的前提下，仅升级统计看板页面，新增 4 种可视化组件，采用「模式 A + C 混合」布局。

---

## 二、总体布局设计

采用卡片式网格布局，从上到下 6 个区域：

```
区域 1（全宽）  ：标题栏 + 时间范围选择器
区域 2（全宽）  ：4 个 KPI 指标卡片，等宽横排
区域 3（2:1 分栏）：左侧=问答趋势折线图，右侧=意图分布环形图
区域 4（全宽）  ：专业术语词云
区域 5（1:1 分栏）：左侧=术语频率水平柱状图，右侧=双轴趋势折线图
区域 6（全宽）  ：热门问题排行表格
```

响应式规则：
- 大屏（lg 以上）：区域 3 和 5 按分栏显示
- 小屏（lg 以下）：所有区域纵向堆叠，单列显示

---

## 三、新增依赖

在 `site/` 目录下执行安装：

```
echarts            ^5.5.0    ECharts 核心引擎（按需引入，约 300KB）
echarts-for-react  ^3.0.6    ECharts 的 React 封装组件
echarts-wordcloud  ^2.1.0    ECharts 词云插件
```

recharts 保持不变，折线图和环形图继续使用 recharts。

---

## 四、新增文件清单

### 4.1 组件目录

新建目录：`site/components/stats/`

在该目录下创建 7 个组件文件：

| 文件名 | 图表库 | 功能 |
|--------|--------|------|
| KpiCards.tsx | 纯 React + Tailwind | 4 个指标卡片 |
| QuestionTrendChart.tsx | Recharts | 折线图 + 面积填充 |
| IntentPieChart.tsx | Recharts | 环形图 + 中心总数 |
| TermWordCloud.tsx | ECharts WordCloud | 词云（菱形布局） |
| TermFrequencyBar.tsx | ECharts | 水平柱状图（渐变条） |
| DualAxisTrendChart.tsx | ECharts | 双 Y 轴折线图 |
| HotQuestionsTable.tsx | 纯 React | 热门问题表格 |

### 4.2 修改的文件

| 文件 | 改动内容 |
|------|----------|
| `site/lib/api.ts` | 末尾新增 `getTermFrequency()` 函数 |
| `site/app/admin/stats/page.tsx` | 整体重写，改为组合上述 7 个组件 |
| `backend-java/.../controller/StatsController.java` | 新增 `/term-frequency` 接口 |

---

## 五、各组件设计规格

### 5.1 KpiCards

从现有 page.tsx 中提取指标卡片逻辑，封装为独立组件。

- 输入：`overview` 对象（包含 totalQuestions、todayQuestions、activeUsers、avgConfidence 及各自的 change 值）
- 布局：`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`
- 样式：白色圆角卡片，上方灰色小标签，中间大号数字，下方绿色变化百分比
- 与现有卡片样式完全一致，只是抽成组件

### 5.2 QuestionTrendChart

将现有柱状图改为折线图 + 面积填充。

- 输入：`data` 数组，每项 `{ date: string, count: number }`
- 使用 Recharts 的 `LineChart` + `Line` + `Area` 组合
- 折线颜色 `#18181B`，线宽 2.5，无圆点（`dot={false}`）
- 面积填充使用从 `rgba(24,24,27,0.15)` 到 `rgba(24,24,27,0.02)` 的纵向渐变
- 显示网格线（横向虚线 `#F4F4F5`）
- 图表高度 260px

### 5.3 IntentPieChart

增强现有饼图为环形图 + 中心显示总数。

- 输入：`data` 数组（intent、count、percentage），`total` 数字
- 使用 Recharts 的 `PieChart` + `Pie`，设置 `innerRadius={55}` `outerRadius={78}` `paddingAngle={2}`
- 颜色序列：`#18181B, #3F3F46, #52525B, #71717A, #A1A1AA, #D4D4D8`
- 环形图中心叠加显示总提问数（大号加粗数字 + "总提问"小字）
- 底部显示颜色图例（意图名 + 百分比）
- `strokeWidth={0}` 去掉扇区间隙线

### 5.4 TermWordCloud（新增，使用 ECharts）

词云组件，展示高频专业术语。

- 输入：`data` 数组，每项 `{ term: string, count: number }`
- 使用 ECharts 的 `wordCloud` 系列（需 `import("echarts-wordcloud")`）
- 布局形状：`shape: "diamond"`（菱形）
- 字号范围：14px ~ 56px（按 count 值映射）
- 旋转范围：-30° ~ 30°，步长 15°
- 颜色：从黑白灰系随机选取（`#18181B, #27272A, #3F3F46, #52525B, #71717A, #A1A1AA`）
- 字体：系统默认无衬线字体，字重 600
- hover 效果：文字阴影
- 容器高度 360px
- **必须使用动态引入**（`await import("echarts/core")`），仅在浏览器端加载，不走 SSR
- 组件卸载时调用 `chart.dispose()` 清理

### 5.5 TermFrequencyBar（新增，使用 ECharts）

水平柱状图，展示 Top 10 术语频率。

- 输入：`data` 数组，每项 `{ term: string, count: number }`
- 取前 10 条数据，倒序排列（最高频在最上方）
- Y 轴：类别轴，显示术语名称，字号 11，颜色 `#3F3F46`
- X 轴：数值轴，不显示轴线，仅显示浅灰网格线
- 柱条高度 16px，圆角 `[0, 3, 3, 0]`（右侧圆角）
- 柱条颜色：横向渐变，从 `#18181B` 到 `#52525B`
- 柱条右侧显示数值标签（格式：`{c} 次`）
- 容器高度 320px
- 同样使用动态引入和 dispose 清理

### 5.6 DualAxisTrendChart（新增，使用 ECharts）

双 Y 轴折线图，叠加展示每日问答数和累计问答数。

- 输入：`data` 数组，每项 `{ date: string, count: number }`
- 累计数据：前端从 `data` 计算累加值（`useMemo`）
- 左 Y 轴：每日问答数，名称 "每日"
- 右 Y 轴：累计问答数，名称 "累计"
- 每日线：实线，颜色 `#18181B`，线宽 2，平滑，带面积渐变填充
- 累计线：虚线，颜色 `#71717A`，线宽 2，平滑，菱形节点
- 顶部图例：显示 "每日问答" 和 "累计问答"
- 容器高度 300px
- 同样使用动态引入和 dispose 清理

### 5.7 HotQuestionsTable

从现有 page.tsx 中提取表格逻辑，封装为独立组件。

- 输入：`data` 数组，每项 `{ question: string, count: number, lastAskedAt: string }`
- 表格列：序号、问题、次数、最近提问
- 样式：与现有表格完全一致（白色背景，灰色边框，hover 高亮）

---

## 六、主页面重写规格

文件：`site/app/admin/stats/page.tsx`

整体逻辑不变，改动点：

1. **新增数据状态**：增加 `termFreq` 状态，类型 `any[]`
2. **新增接口调用**：在 `useEffect` 中调用 `getTermFrequency(20)`，结果存入 `termFreq`
3. **导入新组件**：从 `@/components/stats/` 导入 7 个组件
4. **布局改为 6 区域**：
   - 标题栏 + select（保持不变）
   - `<KpiCards overview={overview} />`
   - `<div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4">` 包裹折线图和环形图
   - `<TermWordCloud data={termFreq} />`（全宽）
   - `<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">` 包裹水平柱状图和双轴折线图
   - `<HotQuestionsTable data={hot} />`（全宽）
5. **删除原有内联图表代码**：不再在 page.tsx 中直接写 Recharts 组件

---

## 七、后端接口设计

### 接口地址

```
GET /api/v1/stats/term-frequency?limit=20
```

### 请求参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| limit | int | 20 | 返回术语数量上限 |

### 响应格式

```json
{
  "code": 200,
  "message": "success",
  "data": [
    { "term": "岩屑录井", "count": 42 },
    { "term": "气测录井", "count": 35 }
  ]
}
```

### 实现逻辑

1. 从 `kb_term` 表查询所有术语（`KbTermRepository.findAll()`）
2. 从 `qa_record` 表查询最近 1000 条记录（`QaRecordRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 1000))`）
3. 遍历每个术语，统计其 `termCn` 在问题文本中出现的次数（`question.contains(termCn)`）
4. 按出现次数降序排列，取前 `limit` 条
5. 如果统计结果为空，返回硬编码的演示数据（10 条地质录井常见术语）

### 需要的改动

在 StatsController 中：
- 构造函数新增注入 `KbTermRepository kbTermRepo`
- 新增 `import com.geolog.entity.KbTerm` 和 `import com.geolog.repository.KbTermRepository`
- 新增 `termFrequency()` 方法

---

## 八、前端 API 层

在 `site/lib/api.ts` 末尾新增一个函数：

```typescript
export async function getTermFrequency(limit = 20) {
  return request<{ term: string; count: number }[]>(
    `/stats/term-frequency?limit=${limit}`
  );
}
```

---

## 九、执行顺序

| 步骤 | 操作 | 涉及文件 |
|------|------|----------|
| 1 | 安装 npm 依赖 | `site/package.json` |
| 2 | 后端新增接口 | `StatsController.java`（构造函数 + 新方法 + import） |
| 3 | 前端新增 API 函数 | `site/lib/api.ts` |
| 4 | 创建组件目录 | `site/components/stats/` |
| 5 | 创建 7 个组件文件 | `site/components/stats/*.tsx` |
| 6 | 重写主页面 | `site/app/admin/stats/page.tsx` |
| 7 | 构建验证 | `cd site && npm run build` |

---

## 十、约束与注意事项

1. **不改动任何已有功能**：登录、注册、问答、知识库管理、术语管理等页面和接口全部不动
2. **ECharts 必须动态引入**：所有 ECharts 相关 import 都用 `await import(...)` 写法，放在 `useEffect` 中，仅在浏览器端执行。这是因为 ECharts 不支持 SSR
3. **资源释放**：ECharts 组件在 `useEffect` 返回的清理函数中调用 `instance.dispose()`，避免内存泄漏
4. **颜色风格统一**：所有图表只使用黑白灰系颜色（#18181B ~ #D4D4D8），与现有 UI 保持一致
5. **空数据降级**：每个组件在数据为空时显示合理的默认状态（空图表或占位文字），不报错
6. **响应式**：分栏布局使用 `lg:` 断点（1024px），小屏自动堆叠为单列
