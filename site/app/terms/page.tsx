"use client";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import { Search, Plus, Pencil, Trash2, X, ChevronDown } from "lucide-react";

const BASE = "http://localhost:8080/api/v1";
const CATS = ["全部", "岩性术语", "油气显示", "录井项目", "参数名称", "设备工具"];
const PAGE_SIZE = 12;

interface Term { id: number; termCn: string; termEn: string; abbreviation: string; category: string; definition: string; synonyms: string; createdAt: string; }

export default function TermsPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  const [terms, setTerms] = useState<Term[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("全部");
  const [page, setPage] = useState(0);

  // Expanded card
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ termCn: "", termEn: "", abbreviation: "", category: "设备", definition: "", synonyms: "" });

  function getToken() { return localStorage.getItem("geolog_token"); }

  const prevSearch = useRef(search);
  useEffect(() => { if (!isAdmin) return; loadTerms(); }, [isAdmin, catFilter, page]);
  // When user clears search box, auto-reload
  useEffect(() => {
    if (prevSearch.current && !search) { loadTerms("", catFilter); }
    prevSearch.current = search;
  }, [search]);

  async function loadTerms(kw?: string, cat?: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const keyword = kw !== undefined ? kw : search;
      const category = cat !== undefined ? cat : catFilter;
      if (keyword) params.set("keyword", keyword);
      if (category && category !== "全部") params.set("category", category);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      const token = getToken();
      const res = await fetch(`${BASE}/terms?${params}`, { headers: { "Authorization": `Bearer ${token}` } });
      const json = await res.json();
      if (json.code === 200) { setTerms(json.data.list || []); setTotal(json.data.total || 0); }
    } catch {}
    setLoading(false);
  }

  function handleSearch() { setPage(0); loadTerms(); }

  function clearAll() {
    setSearch("");
    setCatFilter("全部");
    setPage(0);
    loadTerms("", "全部");
  }

  function clearSearch() {
    setSearch("");
    setPage(0);
    loadTerms("", catFilter);
  }

  function openNew() {
    setEditingId(null);
    setForm({ termCn: "", termEn: "", abbreviation: "", category: "录井项目", definition: "", synonyms: "" });
    setShowForm(true);
  }

  function openEdit(t: Term) {
    setEditingId(t.id);
    setForm({ termCn: t.termCn, termEn: t.termEn, abbreviation: t.abbreviation || "", category: t.category, definition: t.definition || "", synonyms: t.synonyms || "" });
    setShowForm(true);
  }

  async function saveTerm() {
    if (!form.termCn.trim()) return;
    const token = getToken();
    const method = editingId ? "PUT" : "POST";
    const url = editingId ? `${BASE}/terms/${editingId}` : `${BASE}/terms`;
    const res = await fetch(url, {
      method, headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (json.code === 200) { setShowForm(false); loadTerms(); }
  }

  async function deleteTerm(id: number) {
    if (!confirm("确定删除该术语？")) return;
    const token = getToken();
    await fetch(`${BASE}/terms/${id}`, { method: "DELETE", headers: { "Authorization": `Bearer ${token}` } });
    loadTerms();
  }

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex flex-col overflow-hidden max-w-[1100px] mx-auto w-full px-5 pt-4">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-semibold">术语词典</h1>
          <button onClick={openNew} className="flex items-center gap-1 px-3 py-1.5 bg-[#18181B] text-white border-none rounded-md text-[12px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors">
            <Plus size={13} /> 新增术语
          </button>
        </div>

        {/* Search + Category tabs */}
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="relative w-[220px]">
              <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-[#A1A1AA]" />
              <input placeholder="搜索术语..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSearch()}
                className="w-full pl-7 pr-7 py-1.5 border border-[#E4E4E7] rounded-md text-[12px] outline-none focus:border-[#3F3F46]" />
              {search && (
                <button onClick={clearSearch}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 border-none bg-transparent cursor-pointer text-[#A1A1AA] hover:text-[#09090B] rounded flex items-center justify-center">
                  <X size={12} />
                </button>
              )}
            </div>
            <button onClick={handleSearch} disabled={!search.trim()}
              className="px-3 py-1.5 bg-[#18181B] text-white border-none rounded-md text-[12px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors disabled:bg-[#E4E4E7] disabled:text-[#A1A1AA] disabled:cursor-not-allowed">
              搜索
            </button>
          </div>
          {CATS.map(c => (
            <button key={c} onClick={() => { setCatFilter(c); setPage(0); }}
              className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer border-none ${catFilter === c ? "bg-[#18181B] text-white" : "bg-[#F4F4F5] text-[#52525B] hover:bg-[#E4E4E7]"}`}>
              {c}{c === "全部" ? ` ${total}` : ""}
            </button>
          ))}
        </div>

        {/* Active filter hint */}
        {(search || catFilter !== "全部") && (
          <div className="flex items-center gap-3 mb-3 text-[13px] text-[#52525B] py-2 px-3 bg-[#FAFAFA] rounded-lg border border-[#E4E4E7]">
            <span className="font-medium text-[#09090B]">当前筛选</span>
            {search && <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white rounded border border-[#E4E4E7]">关键词 "<span className="font-medium text-[#09090B]">{search}</span>"<button onClick={clearSearch} className="ml-1 text-[#A1A1AA] hover:text-[#DC2626] border-none bg-transparent cursor-pointer"><X size={13} /></button></span>}
            {catFilter !== "全部" && <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white rounded border border-[#E4E4E7]">分类 "<span className="font-medium text-[#09090B]">{catFilter}</span>"<button onClick={() => { setCatFilter("全部"); setPage(0); }} className="ml-1 text-[#A1A1AA] hover:text-[#DC2626] border-none bg-transparent cursor-pointer"><X size={13} /></button></span>}
            <span className="text-[#A1A1AA]">共 <span className="text-[#09090B] font-medium">{total}</span> 条结果</span>
            <button onClick={clearAll} className="ml-auto text-[13px] text-[#3F3F46] underline cursor-pointer border-none bg-transparent hover:text-[#09090B] font-medium">清除全部筛选</button>
          </div>
        )}

        {/* Card area */}
        <div className="flex-1">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-32 bg-[#F5F5F5] rounded-lg animate-pulse" />)}
          </div>
        ) : terms.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-[13px] text-[#A1A1AA] mb-2">暂无术语</p>
            <button onClick={openNew} className="text-[13px] text-[#3F3F46] underline cursor-pointer border-none bg-transparent">新增第一个术语</button>
          </div>
        ) : (
            <div className="grid grid-cols-2 gap-2.5 pb-2">
              {terms.map(t => (
                <div key={t.id} className={`bg-white border rounded-md transition-all duration-150 ${expandedId === t.id ? "border-[#3F3F46] shadow-sm" : "border-[#E4E4E7] hover:border-[#D4D4D8]"}`}>
                  {/* Card header - always visible */}
                  <div className="p-3 cursor-pointer" onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] font-semibold text-[#09090B]">{t.termCn}</span>
                        {t.abbreviation && <span className="text-[10px] font-mono text-[#A1A1AA]">{t.abbreviation}</span>}
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#52525B] font-medium shrink-0">{t.category}</span>
                    </div>
                    <div className="text-[11px] italic text-[#A1A1AA] mt-0.5">{t.termEn}</div>
                    <div className="text-[12px] text-[#52525B] leading-snug mt-1.5 line-clamp-2">{t.definition || "暂无定义"}</div>
                  </div>

                  {/* Expanded detail */}
                  {expandedId === t.id && (
                    <div className="px-3 pb-3 border-t border-[#F4F4F5]">
                      <div className="pt-2.5 space-y-1.5 text-[12px]">
                        {t.definition && (
                          <div><span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">定义</span><p className="text-[#52525B] mt-0.5">{t.definition}</p></div>
                        )}
                        {t.synonyms && (
                          <div><span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">同义词</span><p className="text-[#52525B] mt-0.5">{t.synonyms}</p></div>
                        )}
                        {t.createdAt && (
                          <div><span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">创建时间</span><p className="text-[#52525B] mt-0.5">{t.createdAt}</p></div>
                        )}
                      </div>
                      <div className="flex gap-1.5 mt-2.5 pt-2.5 border-t border-[#F4F4F5]">
                        <button onClick={(e) => { e.stopPropagation(); openEdit(t); }} className="flex items-center gap-1 px-2.5 py-1 border border-[#E4E4E7] rounded text-[11px] bg-white cursor-pointer text-[#52525B] hover:border-[#3F3F46]"><Pencil size={11} /> 编辑</button>
                        <button onClick={(e) => { e.stopPropagation(); deleteTerm(t.id); }} className="flex items-center gap-1 px-2.5 py-1 border border-[#E4E4E7] rounded text-[11px] bg-white cursor-pointer text-[#991B1B] hover:border-[#DC2626] hover:bg-[#FEF2F2]"><Trash2 size={11} /> 删除</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
        )}
        </div>

        {/* Fixed pagination */}
        {totalPages > 1 && (
          <div className="flex gap-1 justify-center py-2 border-t border-[#E4E4E7] bg-white shrink-0">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}
              className="px-3 py-1.5 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#52525B] hover:border-[#18181B] disabled:opacity-30 disabled:cursor-not-allowed">上一页</button>
            {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => {
              let p: number;
              if (totalPages <= 10) { p = i; }
              else if (page < 5) { p = i; }
              else if (page > totalPages - 6) { p = totalPages - 10 + i; }
              else { p = page - 5 + i; }
              return (
                <button key={p} onClick={() => setPage(p)}
                  className={`px-3 py-1.5 border rounded-md text-[13px] cursor-pointer transition-colors ${page === p ? "bg-[#18181B] text-white border-[#18181B]" : "bg-white border-[#E4E4E7] text-[#52525B] hover:border-[#18181B]"}`}>{p + 1}</button>
              );
            })}
            <button disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}
              className="px-3 py-1.5 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#52525B] hover:border-[#18181B] disabled:opacity-30 disabled:cursor-not-allowed">下一页</button>
            <span className="px-2 py-1.5 text-[12px] text-[#A1A1AA]">共 {totalPages} 页</span>
          </div>
        )}

        {/* Add/Edit Modal */}
        {showForm && (
          <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50" onClick={() => setShowForm(false)}>
            <div className="bg-white rounded-xl p-6 max-w-[480px] w-full shadow-lg mx-4" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-base font-semibold">{editingId ? "编辑术语" : "新增术语"}</h3>
                <button onClick={() => setShowForm(false)} className="text-[#A1A1AA] hover:text-[#09090B] border-none bg-transparent cursor-pointer"><X size={18} /></button>
              </div>
              <div className="space-y-3.5">
                <div><label className="block text-xs font-medium text-[#52525B] mb-1">中文名称 *</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46]" value={form.termCn} onChange={e => setForm(p => ({ ...p, termCn: e.target.value }))} /></div>
                <div><label className="block text-xs font-medium text-[#52525B] mb-1">英文名称</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46]" value={form.termEn} onChange={e => setForm(p => ({ ...p, termEn: e.target.value }))} /></div>
                <div className="flex gap-3">
                  <div className="flex-1"><label className="block text-xs font-medium text-[#52525B] mb-1">缩写</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46]" value={form.abbreviation} onChange={e => setForm(p => ({ ...p, abbreviation: e.target.value }))} /></div>
                  <div className="flex-1"><label className="block text-xs font-medium text-[#52525B] mb-1">分类</label><select className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none bg-white" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>{CATS.filter(c => c !== "全部").map(c => <option key={c}>{c}</option>)}</select></div>
                </div>
                <div><label className="block text-xs font-medium text-[#52525B] mb-1">定义</label><textarea className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] min-h-[80px] resize-y" value={form.definition} onChange={e => setForm(p => ({ ...p, definition: e.target.value }))} /></div>
                <div><label className="block text-xs font-medium text-[#52525B] mb-1">同义词（逗号分隔）</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46]" value={form.synonyms} onChange={e => setForm(p => ({ ...p, synonyms: e.target.value }))} /></div>
              </div>
              <div className="flex gap-2 justify-end mt-5 pt-4 border-t border-[#F4F4F5]">
                <button onClick={() => setShowForm(false)} className="px-4 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#52525B] hover:border-[#18181B]">取消</button>
                <button onClick={saveTerm} disabled={!form.termCn.trim()} className="px-4 py-2 bg-[#18181B] text-white border-none rounded-md text-[13px] font-medium cursor-pointer hover:bg-[#27272A] disabled:bg-[#E4E4E7] disabled:text-[#A1A1AA] disabled:cursor-not-allowed">保存</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
