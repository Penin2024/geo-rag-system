"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { getAdminQaRecords, getAdminQaStats, deleteAdminQaRecord, batchDeleteAdminQaRecords } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";
import { Search, Trash2, ChevronLeft, ChevronRight, Filter, X, ThumbsUp, ThumbsDown } from "lucide-react";

const INTENT_OPTIONS = [
  { value: "", label: "全部意图" },
  { value: "故障诊断", label: "故障诊断" },
  { value: "规范检索", label: "规范检索" },
  { value: "日报规则", label: "日报规则" },
  { value: "术语查询", label: "术语查询" },
  { value: "通用问答", label: "通用问答" },
];

export default function AdminQaRecordsPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [username, setUsername] = useState("");
  const [intentType, setIntentType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<number | "batch" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [detailRecord, setDetailRecord] = useState<any>(null);

  function parseSources(sourcesJson: string | null) {
    if (!sourcesJson) return [];
    try { return JSON.parse(sourcesJson); } catch { return []; }
  }

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      getAdminQaRecords({ page, keyword: keyword || undefined, username: username || undefined, intentType: intentType || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined }),
      page === 1 ? getAdminQaStats().catch(() => null) : Promise.resolve(null),
    ]).then(([data, statsData]) => {
      setRecords(data.list || []);
      setTotal(data.total || 0);
      if (statsData) setStats(statsData);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    if (!isAdmin) { router.push("/chat"); return; }
    fetchData();
  }, [isLoggedIn, isAdmin, page]);

  useEffect(() => {
    if (!isLoggedIn || !isAdmin) return;
    setPage(1);
    fetchData();
  }, [keyword, username, intentType, dateFrom, dateTo]);

  function handleSearch() {
    setKeyword(searchInput);
    setUsername(usernameInput);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") handleSearch();
  }

  function toggleSelect(id: number) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === records.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(records.map(r => r.id)));
    }
  }

  function handleDeleteOne(id: number) {
    setDeleting(true);
    deleteAdminQaRecord(id).then(() => {
      setRecords(prev => prev.filter(r => r.id !== id));
      setTotal(prev => prev - 1);
      setDeleteConfirm(null);
      setDeleting(false);
    }).catch(() => setDeleting(false));
  }

  function handleBatchDelete() {
    setDeleting(true);
    batchDeleteAdminQaRecords(Array.from(selected)).then((data: any) => {
      setRecords(prev => prev.filter(r => !selected.has(r.id)));
      setTotal(prev => prev - (data.deleted || 0));
      setSelected(new Set());
      setDeleteConfirm(null);
      setDeleting(false);
    }).catch(() => setDeleting(false));
  }

  if (!isLoggedIn || !isAdmin) return null;

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto py-8 px-[10%] max-w-[1200px] mx-auto w-full">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold tracking-[-0.01em]">会话管理</h1>
        </div>

        {/* Stats Summary */}
        {stats && (
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="bg-white border border-[#E4E4E7] rounded-lg p-4">
              <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-1">总记录数</div>
              <div className="text-2xl font-semibold text-[#09090B]">{stats.total}</div>
            </div>
            <div className="bg-white border border-[#E4E4E7] rounded-lg p-4">
              <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-1">今日新增</div>
              <div className="text-2xl font-semibold text-[#09090B]">{stats.todayCount}</div>
            </div>
            <div className="bg-white border border-[#E4E4E7] rounded-lg p-4">
              <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-1">本周新增</div>
              <div className="text-2xl font-semibold text-[#09090B]">{stats.weekCount}</div>
            </div>
            <div className="bg-white border border-[#E4E4E7] rounded-lg p-4">
              <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-1">活跃用户</div>
              <div className="text-2xl font-semibold text-[#09090B]">{stats.activeUsers}</div>
            </div>
          </div>
        )}

        {/* Search + Filters */}
        <div className="flex gap-3 mb-5">
          <div className="flex-1 flex items-center gap-2 bg-white border border-[#E4E4E7] rounded-md px-3 py-2 focus-within:border-[#3F3F46] transition-colors">
            <Search size={14} className="text-[#A1A1AA] shrink-0" />
            <input
              type="text"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="搜索问题关键词..."
              className="flex-1 border-none outline-none text-[13px] bg-transparent placeholder:text-[#A1A1AA] text-[#09090B]"
            />
          </div>
          <input
            type="text"
            value={usernameInput}
            onChange={e => setUsernameInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="用户名..."
            className="w-[140px] border border-[#E4E4E7] rounded-md px-3 py-2 text-[13px] bg-white text-[#52525B] outline-none focus:border-[#3F3F46] placeholder:text-[#A1A1AA]"
          />
          <select
            value={intentType}
            onChange={e => setIntentType(e.target.value)}
            className="border border-[#E4E4E7] rounded-md px-3 py-2 text-[13px] bg-white text-[#52525B] outline-none focus:border-[#3F3F46] cursor-pointer"
          >
            {INTENT_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            className="border border-[#E4E4E7] rounded-md px-3 py-2 text-[13px] bg-white text-[#52525B] outline-none focus:border-[#3F3F46]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            className="border border-[#E4E4E7] rounded-md px-3 py-2 text-[13px] bg-white text-[#52525B] outline-none focus:border-[#3F3F46]"
          />
        </div>

        {/* Batch Actions */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 mb-4 px-4 py-2.5 bg-[#F5F5F5] rounded-md">
            <span className="text-[13px] text-[#52525B]">已选择 {selected.size} 条</span>
            <button
              onClick={() => setDeleteConfirm("batch")}
              className="px-3 py-1.5 bg-[#DC2626] text-white rounded-md text-[12px] cursor-pointer hover:bg-[#B91C1C] border-none transition-colors flex items-center gap-1"
            >
              <Trash2 size={13} /> 批量删除
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="px-3 py-1.5 border border-[#E4E4E7] rounded-md bg-white text-[13px] text-[#52525B] cursor-pointer hover:border-[#18181B] transition-colors"
            >
              取消选择
            </button>
          </div>
        )}

        {/* Records Table */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F5F5F5] rounded animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center bg-white border border-[#E4E4E7] rounded-lg">
            <Filter size={28} className="text-[#D4D4D8] mb-3" />
            <p className="text-[13px] text-[#A1A1AA]">没有匹配的会话记录</p>
          </div>
        ) : (
          <div className="bg-white border border-[#E4E4E7] rounded-lg overflow-hidden">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#E4E4E7]">
                  <th className="text-left p-3 w-10">
                    <input
                      type="checkbox"
                      checked={selected.size === records.length && records.length > 0}
                      onChange={toggleSelectAll}
                      className="w-3.5 h-3.5 cursor-pointer accent-[#18181B]"
                    />
                  </th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">ID</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">用户</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">问题</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">回答摘要</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">意图</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">置信度</th>
                  <th className="text-left p-3 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">时间</th>
                  <th className="text-left p-3 w-16"></th>
                </tr>
              </thead>
              <tbody>
                {records.map((r: any) => (
                  <tr key={r.id} onClick={() => setDetailRecord(r)} className="border-b border-[#F4F4F5] hover:bg-[#FAFAFA] transition-colors cursor-pointer">
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggleSelect(r.id)}
                        className="w-3.5 h-3.5 cursor-pointer accent-[#18181B]"
                      />
                    </td>
                    <td className="p-3 text-[#A1A1AA] text-[11px]">{r.id}</td>
                    <td className="p-3 text-[#52525B] font-medium">{r.username || "-"}</td>
                    <td className="p-3 text-[#09090B] max-w-[200px] truncate" title={r.question}>{r.question}</td>
                    <td className="p-3 text-[#52525B] max-w-[250px] truncate">{r.answer ? r.answer.slice(0, 80) + (r.answer.length > 80 ? "..." : "") : "-"}</td>
                    <td className="p-3"><span className="inline-block px-2 py-0.5 rounded bg-[#F4F4F5] text-[11px] font-medium text-[#52525B]">{r.intentType || "-"}</span></td>
                    <td className="p-3 text-[#52525B]">{r.confidenceScore != null ? Math.round(r.confidenceScore * 100) + "%" : "-"}</td>
                    <td className="p-3 text-[#A1A1AA] text-[12px]">{r.createdAt ? new Date(r.createdAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-"}</td>
                    <td className="p-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); setDeleteConfirm(r.id); }}
                        className="w-7 h-7 rounded border-none bg-transparent cursor-pointer text-[#A1A1AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-1 mt-6">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-2 py-1.5 border border-[#E4E4E7] rounded-md text-[13px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#18181B] bg-white text-[#52525B] transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2).map((p, i, arr) => (
              <span key={p}>
                {i > 0 && arr[i - 1] !== p - 1 && <span className="px-1 text-[#A1A1AA]">...</span>}
                <button
                  onClick={() => setPage(p)}
                  className={`px-3 py-1.5 border rounded-md text-[13px] cursor-pointer transition-colors ${page === p ? "bg-[#18181B] text-white border-[#18181B]" : "bg-white border-[#E4E4E7] text-[#52525B] hover:border-[#18181B]"}`}
                >
                  {p}
                </button>
              </span>
            ))}
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-2 py-1.5 border border-[#E4E4E7] rounded-md text-[13px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#18181B] bg-white text-[#52525B] transition-colors"
            >
              <ChevronRight size={14} />
            </button>
            <span className="text-[12px] text-[#A1A1AA] ml-3">共 {total} 条</span>
          </div>
        )}

        {/* Hot Questions */}
        {stats?.hotQuestions && stats.hotQuestions.length > 0 && (
          <div className="mt-8">
            <h2 className="text-[15px] font-semibold mb-3 tracking-[-0.01em]">热门问题 TOP 10</h2>
            <div className="bg-white border border-[#E4E4E7] rounded-lg p-4">
              {stats.hotQuestions.map((item: any, i: number) => (
                <div key={i} className="flex items-center gap-3 py-2 border-b border-[#F4F4F5] last:border-b-0">
                  <span className="text-[11px] font-semibold text-[#A1A1AA] w-5">{i + 1}</span>
                  <span className="text-[13px] text-[#52525B] flex-1 truncate">{item.question}</span>
                  <span className="text-[12px] text-[#A1A1AA]">{item.count} 次</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {detailRecord && (
        <div className="fixed inset-0 bg-black/30 flex items-start justify-center z-50 pt-[5vh] overflow-y-auto" onClick={() => setDetailRecord(null)}>
          <div className="bg-white rounded-lg w-full max-w-[720px] mx-4 shadow-xl border border-[#E4E4E7] mb-8" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-[#F4F4F5]">
              <div>
                <h3 className="text-[15px] font-semibold text-[#09090B]">会话详情</h3>
                <div className="flex items-center gap-2 mt-1 text-[12px] text-[#A1A1AA]">
                  <span>ID: {detailRecord.id}</span>
                  <span>|</span>
                  <span>用户: {detailRecord.username || "-"}</span>
                  <span>|</span>
                  <span>{detailRecord.createdAt ? new Date(detailRecord.createdAt).toLocaleString("zh-CN") : "-"}</span>
                </div>
              </div>
              <button onClick={() => setDetailRecord(null)} className="w-7 h-7 rounded border-none bg-transparent cursor-pointer text-[#A1A1AA] hover:text-[#09090B] hover:bg-[#F4F4F5] flex items-center justify-center transition-colors"><X size={16} /></button>
            </div>
            <div className="p-5 space-y-5 max-h-[65vh] overflow-y-auto">
              {/* Question */}
              <div>
                <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2">用户问题</div>
                <div className="p-4 bg-[#18181B] text-[#FAFAFA] rounded-xl text-sm leading-relaxed">{detailRecord.question}</div>
              </div>
              {/* Answer */}
              <div>
                <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2">AI 回答</div>
                <div className="p-4 bg-[#F5F5F5] rounded-xl text-sm leading-relaxed text-[#52525B] whitespace-pre-wrap">{detailRecord.answer || "-"}</div>
              </div>
              {/* Meta */}
              <div className="flex flex-wrap gap-3">
                {detailRecord.intentType && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F4F4F5] rounded text-[12px] font-medium text-[#52525B]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#3F3F46]" /> 意图: {detailRecord.intentType}
                  </span>
                )}
                {detailRecord.confidenceScore != null && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F4F4F5] rounded text-[12px] font-medium text-[#52525B]">
                    置信度: {Math.round(detailRecord.confidenceScore * 100)}%
                  </span>
                )}
                {detailRecord.latencyMs != null && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F4F4F5] rounded text-[12px] font-medium text-[#52525B]">
                    耗时: {detailRecord.latencyMs}ms
                  </span>
                )}
                {detailRecord.feedback && (
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium ${detailRecord.feedback === "positive" ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#FEF2F2] text-[#DC2626]"}`}>
                    {detailRecord.feedback === "positive" ? <ThumbsUp size={12} /> : <ThumbsDown size={12} />}
                    {detailRecord.feedback === "positive" ? "有用" : "无用"}
                  </span>
                )}
              </div>
              {/* Sources */}
              {parseSources(detailRecord.retrievalSources).length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2">检索来源</div>
                  <div className="space-y-1.5">
                    {parseSources(detailRecord.retrievalSources).map((src: any, i: number) => (
                      <div key={i} className="flex items-center gap-2.5 py-1.5 text-xs text-[#52525B]">
                        <span className="w-5 h-5 rounded bg-[#F4F4F5] flex items-center justify-center text-[11px] font-semibold shrink-0">{i + 1}</span>
                        <span className="flex-1 truncate">{src.docTitle || src.title || src}</span>
                        {src.score != null && <span className="text-[11px] text-[#A1A1AA] font-medium">{typeof src.score === 'number' ? src.score.toFixed(2) : src.score}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white rounded-lg p-6 max-w-[360px] w-full shadow-xl border border-[#E4E4E7]" onClick={e => e.stopPropagation()}>
            <h3 className="text-[15px] font-semibold mb-2">确认删除</h3>
            <p className="text-[13px] text-[#52525B] mb-5">
              {deleteConfirm === "batch" ? `确定要删除选中的 ${selected.size} 条记录吗？` : "确定要删除这条记录吗？"}
              删除后将无法恢复。
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDeleteConfirm(null)} className="px-4 py-2 border border-[#E4E4E7] rounded-md bg-white text-[13px] text-[#52525B] cursor-pointer hover:border-[#18181B] transition-colors">取消</button>
              <button
                onClick={() => deleteConfirm === "batch" ? handleBatchDelete() : handleDeleteOne(deleteConfirm as number)}
                disabled={deleting}
                className="px-4 py-2 bg-[#DC2626] text-white rounded-md text-[13px] cursor-pointer hover:bg-[#B91C1C] transition-colors border-none disabled:opacity-50"
              >
                {deleting ? "删除中..." : "删除"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
