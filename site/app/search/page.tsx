"use client";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { recordSearchMiss } from "@/lib/api";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { Search, FileText, ChevronRight, Database, Tag, BookOpen } from "lucide-react";

const PYTHON_AI = "http://localhost:8001";

export default function SearchPage() {
  const { isLoggedIn } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [catCounts, setCatCounts] = useState<Record<string, number>>({});
  const [activeCat, setActiveCat] = useState("全部");
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState<"score" | "hits">("score");
  const [submitted, setSubmitted] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const [stats, setStats] = useState<{ totalChunks: number; totalDocuments: number; categories: { name: string; count: number }[] } | null>(null);
  const [statsLoaded, setStatsLoaded] = useState(false);

  // Fetch KB stats on mount + pre-populate sidebar
  useEffect(() => {
    fetch(`${PYTHON_AI}/ai/v1/search/stats`)
      .then(r => r.json())
      .then(data => {
        setStats(data);
        setStatsLoaded(true);
        const counts: Record<string, number> = { "全部": data.totalChunks || 0 };
        if (data.categories) {
          for (const c of data.categories) {
            counts[c.name] = c.count;
          }
        }
        // Blend in local docs
        try {
          const localDocs = (JSON.parse(localStorage.getItem("geolog_docs") || "[]") as any[]).filter((d: any) => d.status === "DONE");
          counts["全部"] = (counts["全部"] || 0) + localDocs.length;
          for (const doc of localDocs) {
            const cat = doc.category || "录井规范";
            counts[cat] = (counts[cat] || 0) + 1;
          }
        } catch {}
        setCatCounts(counts);
        setTotal(data.totalChunks || 0);
      })
      .catch(() => setStatsLoaded(true));
  }, []);

  // Instant search as user types (debounced)
  useEffect(() => {
    if (!query.trim()) {
      setSearched(false);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  async function doSearch() {
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const params = new URLSearchParams({ q: query, top_k: "50" });
      const res = await fetch(`${PYTHON_AI}/ai/v1/search?${params}`);
      const data = await res.json();
      let all: any[] = data.results || [];

      // Blend in locally uploaded documents from localStorage
      try {
        const localDocs = (JSON.parse(localStorage.getItem("geolog_docs") || "[]") as any[]).filter((d: any) => d.status === "DONE");
        const q = query.toLowerCase();
        for (const doc of localDocs) {
          if (doc.title.toLowerCase().includes(q) || (doc.category || "").toLowerCase().includes(q)) {
            all.push({
              title: doc.title,
              snippet: `[本地已上传] ${doc.title} — ${doc.chunkCount || 0} 个文本块 — ${doc.category || "录井规范"}`,
              category: doc.category || "录井规范",
              score: 0.85,
              documentId: doc.id,
            });
          }
        }
      } catch {}

      setResults(all);
      setTotal(data.total || all.length);
      // Count per category
      const counts: Record<string, number> = { "全部": all.length };
      for (const r of all) {
        const cat = r.category || "其他";
        counts[cat] = (counts[cat] || 0) + 1;
      }
      setCatCounts(counts);
    } catch {
      setResults([]); setTotal(0); setCatCounts({});
    }
    setLoading(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); doSearch(); }
  }

  function highlight(text: string, q: string) {
    if (!q.trim()) return text;
    const terms = q.split(/\s+/).filter(Boolean);
    if (terms.length === 0) return text;
    const pattern = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const regex = new RegExp(`(${pattern})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part)
        ? <mark key={i} className="bg-[#FEF08A] text-[#09090B] px-0.5 rounded-sm">{part}</mark>
        : part
    );
  }

  function countHits(text: string, q: string): number {
    if (!q.trim()) return 0;
    const terms = q.split(/\s+/).filter(Boolean);
    let count = 0;
    for (const t of terms) {
      const regex = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const matches = text.match(regex);
      if (matches) count += matches.length;
    }
    return count;
  }

  if (!isLoggedIn) { router.push("/login"); return null; }

  // Blend local doc counts into stats
  let localDocCount = 0;
  let localChunkCount = 0;
  try {
    const localDocs = (JSON.parse(localStorage.getItem("geolog_docs") || "[]") as any[]).filter((d: any) => d.status === "DONE");
    localDocCount = localDocs.length;
    localChunkCount = localDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0);
  } catch {}

  const blendedTotalDocs = (stats?.totalDocuments || 0) + localDocCount;
  const blendedTotalChunks = (stats?.totalChunks || 0) + localChunkCount;

  let filtered = activeCat === "全部" ? results : results.filter(r => r.category === activeCat);
  if (sortBy === "hits") {
    filtered = [...filtered].sort((a, b) => countHits(b.snippet || "", query) - countHits(a.snippet || "", query));
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex overflow-hidden">
        {/* Main Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-[960px] mx-auto py-8 px-6">
            {/* Search Bar */}
            <div className="flex gap-3 mb-10">
              <div className="flex-1 relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A1A1AA]" />
                <input className="w-full pl-11 pr-4 py-3.5 border border-[#E4E4E7] rounded-lg text-[16px] outline-none focus:border-[#3F3F46] transition-colors"
                  placeholder="搜索录井知识库..." value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown} />
              </div>
              <button onClick={doSearch} disabled={loading}
                className="px-7 py-3.5 bg-[#18181B] text-white border-none rounded-lg text-[15px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors flex items-center gap-2 disabled:opacity-50 shrink-0">
                <Search size={18} /> {loading ? "搜索中..." : "搜索"}
              </button>
            </div>

            {!searched && (
              <>
                {/* --- Stats Overview Cards --- */}
                <div className="grid grid-cols-3 gap-5 mb-10">
                  <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 flex items-center gap-5 hover:border-[#D4D4D8] transition-colors">
                    <div className="w-14 h-14 rounded-xl bg-[#F4F4F5] flex items-center justify-center shrink-0">
                      <BookOpen size={28} className="text-[#52525B]" />
                    </div>
                    <div>
                      <div className="text-3xl font-bold text-[#09090B]">{statsLoaded ? blendedTotalDocs : "..."}</div>
                      <div className="text-[14px] text-[#A1A1AA] mt-0.5">知识文档</div>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 flex items-center gap-5 hover:border-[#D4D4D8] transition-colors">
                    <div className="w-14 h-14 rounded-xl bg-[#F4F4F5] flex items-center justify-center shrink-0">
                      <Database size={28} className="text-[#52525B]" />
                    </div>
                    <div>
                      <div className="text-3xl font-bold text-[#09090B]">{statsLoaded ? blendedTotalChunks : "..."}</div>
                      <div className="text-[14px] text-[#A1A1AA] mt-0.5">知识片段</div>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 flex items-center gap-5 hover:border-[#D4D4D8] transition-colors">
                    <div className="w-14 h-14 rounded-xl bg-[#F4F4F5] flex items-center justify-center shrink-0">
                      <Tag size={28} className="text-[#52525B]" />
                    </div>
                    <div>
                      <div className="text-3xl font-bold text-[#09090B]">{statsLoaded ? (stats?.categories?.length ?? "--") : "..."}</div>
                      <div className="text-[14px] text-[#A1A1AA] mt-0.5">知识分类</div>
                    </div>
                  </div>
                </div>

                {/* --- Category Quick Entry --- */}
                {stats?.categories && stats.categories.length > 0 && (
                  <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                      <Tag size={16} className="text-[#A1A1AA]" />
                      <span className="text-[15px] font-semibold text-[#52525B]">知识分类</span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {stats.categories.map(cat => (
                        <span key={cat.name}
                          onClick={() => { setQuery(cat.name); setActiveCat(cat.name); setTimeout(() => doSearch(), 100); }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#E4E4E7] rounded-full text-[15px] text-[#52525B] cursor-pointer hover:border-[#18181B] hover:text-[#09090B] transition-colors">
                          {cat.name}
                          <span className="text-[13px] text-[#A1A1AA]">{cat.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* --- Recommended Search Examples --- */}
                <div className="mb-8">
                  <div className="flex items-center gap-2 mb-4">
                    <Search size={16} className="text-[#A1A1AA]" />
                    <span className="text-[15px] font-semibold text-[#52525B]">试试搜索</span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {[
                      "气测录井",
                      "钻时异常",
                      "岩屑描述",
                      "钻井液性能",
                      "防喷器",
                      "完井地质报告",
                    ].map(q => (
                      <span key={q}
                        onClick={() => { setQuery(q); setTimeout(() => doSearch(), 100); }}
                        className="inline-flex items-center gap-2 px-5 py-3 bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[15px] text-[#52525B] cursor-pointer hover:bg-[#F4F4F5] hover:text-[#09090B] hover:border-[#D4D4D8] transition-colors">
                        {q}
                      </span>
                    ))}
                  </div>
                </div>

                {/* --- Bottom Prompt --- */}
                <div className="border-t border-[#E4E4E7] pt-6 mt-6">
                  <div className="flex items-center justify-center gap-2 text-[14px] text-[#A1A1AA]">
                    <Search size={15} />
                    <span>输入关键词或选择上方引导内容开始搜索</span>
                  </div>
                </div>
              </>
            )}

            {searched && (
              <>
                {/* Result Count */}
                <div className="text-[13px] text-[#A1A1AA] mb-5">
                  共 <span className="text-[#09090B] font-medium">{filtered.length}</span> 条结果
                  {query && <span>，关键词 "<span className="text-[#09090B]">{query}</span>"</span>}
                  {activeCat !== "全部" && <span>，分类 "<span className="text-[#09090B]">{activeCat}</span>"</span>}
                </div>

                {filtered.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <FileText size={48} className="text-[#D4D4D8] mb-4" />
                    <h3 className="text-lg font-semibold mb-1 text-[#09090B]">未找到相关内容</h3>
                    <p className="text-[13px] text-[#A1A1AA] mb-6 max-w-[400px]">
                      知识库中暂无与 "<span className="text-[#09090B] font-medium">{query}</span>" 匹配的文档
                    </p>
                    <div className="flex gap-3">
                      <button onClick={() => {
                        if (!submitted) {
                          recordSearchMiss(query).catch(() => {});
                          setSubmitted(true);
                        }
                      }}
                        disabled={submitted}
                        className={`px-5 py-2.5 border rounded-lg text-[13px] font-medium transition-colors ${submitted ? "bg-[#F0FDF4] border-[#16A34A] text-[#166534] cursor-default" : "bg-white border-[#E4E4E7] text-[#52525B] hover:border-[#3F3F46] hover:text-[#09090B] cursor-pointer"}`}>
                        {submitted ? "已提交收录请求" : "提交收录请求"}
                      </button>
                      <button onClick={() => router.push(`/chat?q=${encodeURIComponent(query)}`)}
                        className="px-5 py-2.5 bg-[#18181B] text-white border-none rounded-lg text-[13px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors">
                        前往智能问答
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filtered.map((doc: any, i: number) => {
                      const hits = countHits(doc.snippet || "", query);
                      const scorePct = Math.round((doc.score || 0) * 100);
                      return (
                        <div key={doc.docId || i} className="bg-white border border-[#E4E4E7] rounded-lg p-5 hover:border-[#3F3F46] hover:shadow-sm transition-all duration-200">
                          {/* Title row */}
                          <div className="flex items-start justify-between mb-1.5">
                            <div className="flex-1 min-w-0">
                              <span className="text-[15px] font-semibold text-[#09090B]">{highlight(doc.title, query)}</span>
                            </div>
                          </div>
                          {/* Breadcrumb path */}
                          <div className="flex items-center gap-1.5 text-[12px] text-[#A1A1AA] mb-3">
                            <span>{doc.category || "录井知识"}</span>
                            <ChevronRight size={10} />
                            <span className="text-[#52525B]">{doc.title}</span>
                          </div>
                          {/* Snippet */}
                          <div className="text-[13px] text-[#52525B] leading-relaxed mb-3 pl-3.5 border-l-2 border-[#F4F4F5]">
                            {highlight(doc.snippet || "暂无摘要", query)}
                          </div>
                          {/* Footer: hits + score bar */}
                          <div className="flex items-center gap-5">
                            <span className="text-[12px] text-[#A1A1AA]">
                              命中关键词 <span className="text-[#09090B] font-medium">{hits}</span> 次
                            </span>
                            <div className="flex items-center gap-2 flex-1">
                              <div className="flex-1 max-w-[160px] h-1.5 bg-[#F4F4F5] rounded-sm overflow-hidden">
                                <div className="h-full bg-[#18181B] rounded-sm transition-all" style={{ width: `${scorePct}%` }} />
                              </div>
                              <span className="text-[12px] font-medium text-[#52525B] w-9 text-right">{doc.score?.toFixed(2) || "0.00"}</span>
                            </div>
                            <span className="text-[12px] text-[#A1A1AA]">{doc.docId?.slice(0, 8) || ""}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
