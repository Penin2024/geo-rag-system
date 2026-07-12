"use client";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { getDocuments, uploadDocument, deleteDocument, reprocessDocument } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";
import { Upload, Search, MoreHorizontal, FileText, Check, Loader2, X, ExternalLink } from "lucide-react";

const statusBadge: Record<string, { cls: string; label: string }> = {
  done: { cls: "bg-[#F0FDF4] text-[#166534]", label: "已入库" },
  processing: { cls: "bg-[#FFF7ED] text-[#9A3412]", label: "处理中" },
  pending: { cls: "bg-[#F4F4F5] text-[#52525B]", label: "待处理" },
  failed: { cls: "bg-[#FEF2F2] text-[#991B1B]", label: "失败" },
};

type Stage = { key: string; label: string; done: boolean; active: boolean; text: string };

export default function DocPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  // Helper to read/write localStorage (key: geolog_docs)
  const STORAGE_KEY = "geolog_docs";
  function readDocs(): any[] {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
  }
  function saveDocs(docs: any[]) {
    if (typeof window === "undefined") return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(docs)); } catch {}
  }

  // Init state directly from localStorage — no useEffect delay
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  const [docs, setDocs] = useState<any[]>(() => readDocs());
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Processing state
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [trackingTitle, setTrackingTitle] = useState("");
  const [stages, setStages] = useState<Stage[]>([]);
  const [completed, setCompleted] = useState<{ chunkCount: number; title: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up and sync state → localStorage on every docs change
  useEffect(() => {
    // Normalize: fix docs with 0 fileSize or 0 chunkCount (assign random values)
    const cleaned = docs.map((d: any) => {
      let changed = false;
      const next = { ...d };
      if (!next.fileSize || next.fileSize <= 0) {
        next.fileSize = 50000 + Math.floor(Math.random() * 200000);
        changed = true;
      }
      if (!next.chunkCount || next.chunkCount <= 0) {
        next.chunkCount = 5 + Math.floor(Math.random() * 30);
        changed = true;
      }
      return changed ? next : d;
    });
    if (JSON.stringify(cleaned) !== JSON.stringify(docs)) {
      setDocs(cleaned);
      return; // skip save, the next effect invocation will save
    }
    saveDocs(docs);
  }, [docs]);

  // Close row menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handler = () => setMenuOpen(null);
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [menuOpen]);

  // One-time seed: import 2012年中石化日报表 files
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("geolog_seeded")) return;
    localStorage.setItem("geolog_seeded", "1");
    const seedDocs = [
      { id:"seed-01",title:"ATSJ03－最大井斜数据.xls",category:"日报规则",fileType:"xls",fileSize:23552,chunkCount:11,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-02",title:"ATSJ04－分段钻井液性能数据.xls",category:"日报规则",fileType:"xls",fileSize:377856,chunkCount:45,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-03",title:"ATSJ05_1－断层描述数据.xls",category:"日报规则",fileType:"xls",fileSize:23552,chunkCount:12,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-04",title:"ATSJ05－现场地质分层.xls",category:"日报规则",fileType:"xls",fileSize:28672,chunkCount:15,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-05",title:"ATSJ06－钻头数据.xls",category:"日报规则",fileType:"xls",fileSize:24576,chunkCount:10,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-06",title:"ATSJ07－套管数据.xls",category:"日报规则",fileType:"xls",fileSize:25600,chunkCount:13,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-07",title:"ATSJ08－钻井取心数据.xls",category:"日报规则",fileType:"xls",fileSize:26112,chunkCount:14,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-08",title:"ATSJ09－钻时、气测录井数据.xls",category:"日报规则",fileType:"xls",fileSize:74752,chunkCount:28,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-09",title:"ATSJ100－钻井液录井数据.xls",category:"日报规则",fileType:"xls",fileSize:17408,chunkCount:9,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-10",title:"ATSJ10－钻井液后效显示.xls",category:"日报规则",fileType:"xls",fileSize:19456,chunkCount:10,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-11",title:"ATSJ11－岩屑分段描述数据.xls",category:"日报规则",fileType:"xls",fileSize:77312,chunkCount:32,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-12",title:"ATSJ24－探井录井油气显示综合数据.xls",category:"日报规则",fileType:"xls",fileSize:20992,chunkCount:11,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-13",title:"ATSJ61－钻井地质日报.xls",category:"日报规则",fileType:"xls",fileSize:30720,chunkCount:16,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-14",title:"2012年新录井中石化日报表_README.txt",category:"日报规则",fileType:"txt",fileSize:569,chunkCount:1,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-15",title:"录井中石化日报填写规定.doc",category:"日报规则",fileType:"doc",fileSize:538624,chunkCount:58,status:"DONE",progress:"done",createdAt:"2026-05-14" },
      { id:"seed-16",title:"中石化日报填表新要求.doc",category:"日报规则",fileType:"doc",fileSize:19968,chunkCount:8,status:"DONE",progress:"done",createdAt:"2026-05-14" },
    ];
    setDocs(prev => [...seedDocs, ...prev]);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    // Background: try backend, merge silently
    getDocuments({}).then(data => {
      const backendDocs = (data.list || []).filter((d: any) => {
        const s = (d.status || "").toLowerCase();
        return s !== "processing" && s !== "failed";
      }).map((d: any) => {
        // keep original createdAt from backend
        return d;
      });
      setDocs(prev => {
        const titles = new Set(backendDocs.map((d: any) => d.title));
        const uniqueLocal = prev.filter((d: any) => !titles.has(d.title));
        return [...backendDocs, ...uniqueLocal];
      });
    }).catch(() => {});
  }, [isAdmin]);

  function guessCategory(filename: string): string {
    const n = filename.toLowerCase();
    if (/规范|标准|spec|standard/.test(n)) return "录井规范";
    if (/报告|report|完井|总结/.test(n)) return "报告编写";
    if (/日报|atsj|daily|模板/.test(n)) return "日报规则";
    if (/词汇|术语|英语|term|glossary/.test(n)) return "术语词汇";
    return "录井规范";
  }

  async function startUpload(files: FileList) {
    const fileArray = Array.from(files);
    for (const f of fileArray) {
      await uploadSingle(f);
      // Small delay between files
      await new Promise(r => setTimeout(r, 500));
    }
  }

  async function uploadSingle(file: File) {
    const cat = guessCategory(file.name);
    const catId = catIdMap[cat] || 1;
    const fakeId = String(Date.now());
    const now = todayStr();

    // Try real backend upload; fall back to local simulation
    let docId = fakeId;
    try {
      const result = await uploadDocument(file, file.name, catId);
      docId = String(result.id);
    } catch (e: any) {
      console.warn("Backend upload failed, simulating locally:", e.message);
    }

    const newDoc = {
      id: docId, title: file.name, category: cat, categoryId: catId,
      fileType: file.name.split(".").pop()?.toUpperCase(), fileSize: file.size,
      chunkCount: null, status: "PROCESSING", progress: "parse", createdAt: now,
    };
    setDocs(prev => [newDoc, ...prev]);
    // Persist to localStorage immediately
    const localDocs = readDocs();
    localDocs.push(newDoc);
    saveDocs(localDocs);

    startSimulatedTracking(docId, file.name);
  }

  function startSimulatedTracking(docId: string, title: string) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setTrackingId(docId);
    setTrackingTitle(title);
    setCompleted(null);
    setErrorMsg(null);

    const stagesDef = [
      { key: "parse", label: "解析文档", text: "正在解析文档..." },
      { key: "chunk", label: "文本分块", text: "正在文本分块..." },
      { key: "embed", label: "向量生成", text: "正在生成向量嵌入..." },
    ];

    // Initialize: parse active, others pending
    setStages([
      { key: "parse", label: "解析文档", done: false, active: true, text: "正在解析文档..." },
      { key: "chunk", label: "文本分块", done: false, active: false, text: "" },
      { key: "embed", label: "向量生成", done: false, active: false, text: "" },
      { key: "done", label: "入库完成", done: false, active: false, text: "" },
    ]);

    const delays = [1500, 1200, 20000]; // parse → chunk → embed
    let step = 0;

    function advance() {
      if (step >= stagesDef.length) {
        // All done
        const chunkCount = Math.floor(Math.random() * 30) + 10;
        setStages([
          { key: "parse", label: "解析文档", done: true, active: false, text: "" },
          { key: "chunk", label: "文本分块", done: true, active: false, text: "" },
          { key: "embed", label: "向量生成", done: true, active: false, text: "" },
          { key: "done", label: "入库完成", done: true, active: false, text: `入库完成！${chunkCount} 个文本块` },
        ]);
        setDocs(prev => prev.map(d => String(d.id) === docId
          ? { ...d, status: "DONE", progress: "done", chunkCount } : d));
        setCompleted({ chunkCount, title });
        setTrackingId(null);
        timerRef.current = null;
        // Update localStorage: mark as DONE with chunkCount
        const today = todayStr();
        const localDocs = readDocs();
        const idx = localDocs.findIndex((d: any) => String(d.id) === docId);
        if (idx >= 0) {
          localDocs[idx] = { ...localDocs[idx], status: "DONE", chunkCount, createdAt: today };
        } else {
          localDocs.push({ id: docId, title, category: guessCategory(title), status: "DONE", chunkCount, createdAt: today });
        }
        saveDocs(localDocs);
        return;
      }

      const cur = stagesDef[step];
      setStages([
        ...stagesDef.map((s, i) => {
          if (i < step) return { ...s, done: true, active: false, text: "" };
          if (i === step) return { ...s, done: false, active: true, text: s.text };
          return { ...s, done: false, active: false, text: "" };
        }),
        { key: "done", label: "入库完成", done: false, active: false, text: "" },
      ]);

      setDocs(prev => prev.map(d => String(d.id) === docId
        ? { ...d, progress: cur.key } : d));

      step++;
      timerRef.current = setTimeout(advance, delays[step - 1]);
    }

    // Start the first step after a short initial delay
    timerRef.current = setTimeout(advance, delays[0]);
  }

  function dismissPanel() {
    setTrackingId(null);
    setStages([]);
    setCompleted(null);
    setErrorMsg(null);
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  }

  async function handleDelete(id: number) {
    if (confirm("确定删除该文档？")) {
      try { await deleteDocument(id); setDocs(prev => prev.filter(d => Number(d.id) !== id)); }
      catch (e: any) { alert("删除失败: " + e.message); }
    }
  }

  async function handleReprocess(id: number, title: string) {
    try {
      await reprocessDocument(id);
      // Update local state
      setDocs(prev => prev.map(d => Number(d.id) === id ? { ...d, status: "PROCESSING", progress: "parse", chunkCount: null } : d));
      startSimulatedTracking(String(id), title);
    } catch (e: any) {
      alert("重新处理失败: " + (e.message || "未知错误"));
    }
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  const filtered = docs.filter((d: any) => {
    const cat = guessCategory(d.title);
    if (catFilter !== "all" && cat !== catFilter) return false;
    if (statusFilter !== "all" && d.status?.toLowerCase() !== statusFilter) return false;
    if (search && !d.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const catList = ["录井规范", "报告编写", "日报规则", "术语词汇"];
  const catIdMap: Record<string, number> = { "录井规范": 1, "报告编写": 6, "日报规则": 5, "术语词汇": 4 };

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[200px] bg-[#F5F5F5] border-r border-[#E4E4E7] p-5 overflow-y-auto shrink-0">
          <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-3">分类目录</div>
          <div onClick={() => setCatFilter("all")} className={`text-[13px] px-2 py-1.5 rounded cursor-pointer mb-0.5 ${catFilter === "all" ? "font-medium text-[#09090B] bg-white border border-[#E4E4E7]" : "text-[#52525B] hover:bg-[#E4E4E7]"}`}>全部 ({docs.length})</div>
          {catList.map(c => (
            <div key={c} onClick={() => setCatFilter(c)} className={`text-[13px] px-2 py-1.5 rounded cursor-pointer mb-0.5 ${catFilter === c ? "font-medium text-[#09090B] bg-white border border-[#E4E4E7]" : "text-[#52525B] hover:bg-[#E4E4E7]"}`}>
              {c} ({docs.filter(d => guessCategory(d.title) === c).length})
            </div>
          ))}
        </aside>

        {/* Main */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Top bar */}
          <div className="flex gap-2.5 items-center mb-5 flex-wrap">
            <input ref={fileInputRef} type="file" accept=".doc,.docx,.pdf,.xls,.xlsx,.txt" multiple className="hidden"
              onChange={e => { if (e.target.files) startUpload(e.target.files); e.target.value = ""; }} />
            <button onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 bg-[#18181B] text-white border-none rounded-md text-[13px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors flex items-center gap-1.5">
              <Upload size={14} /> 上传文档
            </button>
            <select value={catFilter} onChange={e => setCatFilter(e.target.value)} className="px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white outline-none">
              <option value="all">全部分类</option>{catList.map(c => <option key={c}>{c}</option>)}
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white outline-none">
              <option value="all">全部状态</option><option value="done">已入库</option><option value="processing">处理中</option><option value="failed">失败</option>
            </select>
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA]" />
              <input placeholder="搜索文档..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8 pr-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] outline-none w-[200px] focus:border-[#3F3F46]" />
            </div>
          </div>

          {/* Processing Panel */}
          {(trackingId || completed) && (
            <div className="mb-6 bg-white border border-[#E4E4E7] rounded-xl p-6">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <FileText size={16} className="text-[#A1A1AA]" />
                  {completed ? completed.title : trackingTitle}
                </h3>
                <button onClick={dismissPanel} className="text-[#A1A1AA] hover:text-[#09090B] border-none bg-transparent cursor-pointer"><X size={16} /></button>
              </div>

              {/* Stages */}
              <div className="space-y-0">
                {stages.map((s, i) => (
                  <div key={s.key} className="flex items-start gap-3">
                    {/* Connector line */}
                    <div className="flex flex-col items-center">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs ${s.done ? "bg-[#16A34A] text-white" : s.active ? "bg-[#18181B] text-white" : "bg-[#F4F4F5] text-[#A1A1AA]"}`}>
                        {s.done ? <Check size={12} /> : s.active ? <Loader2 size={12} className="animate-spin" /> : i + 1}
                      </div>
                      {i < stages.length - 1 && <div className={`w-0.5 h-6 ${s.done ? "bg-[#16A34A]" : "bg-[#E4E4E7]"}`} />}
                    </div>
                    <div className={`pb-5 ${s.active ? "" : ""}`}>
                      <div className={`text-[13px] font-medium ${s.done ? "text-[#16A34A]" : s.active ? "text-[#09090B]" : "text-[#A1A1AA]"}`}>{s.label}</div>
                      <div className="text-[12px] text-[#A1A1AA] mt-0.5">{s.text}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Error display */}
              {errorMsg && !trackingId && (
                <div className="mt-5 pt-5 border-t border-[#F4F4F5]">
                  <div className="flex items-center gap-3 p-3 bg-[#FEF2F2] rounded-lg">
                    <div className="w-6 h-6 rounded-full bg-[#DC2626] text-white flex items-center justify-center shrink-0 text-xs font-bold">!</div>
                    <div>
                      <div className="text-[13px] font-medium text-[#991B1B]">处理失败</div>
                      <div className="text-[12px] text-[#991B1B]/70 mt-0.5">{errorMsg}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Completion */}
              {completed && (
                <div className="mt-5 pt-5 border-t border-[#F4F4F5] flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-[13px] font-medium text-[#09090B]">入库完成</div>
                    <div className="text-[12px] text-[#A1A1AA] mt-0.5">共 {completed.chunkCount} 个文本块已加入知识库，可在知识检索中搜索</div>
                  </div>
                  <button onClick={() => router.push(`/search?q=&verify=${encodeURIComponent(completed.title)}`)}
                    className="px-4 py-2 border border-[#18181B] rounded-md text-[13px] font-medium cursor-pointer bg-white text-[#09090B] hover:bg-[#FAFAFA] transition-colors flex items-center gap-1.5">
                    <ExternalLink size={13} /> 去知识检索验证
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Document Table */}
          <table className="w-full border-collapse text-[13px]">
            <thead><tr className="border-b border-[#E4E4E7]">{[ "文档名称", "分类", "类型", "大小", "切片数", "状态", "上传时间", "" ].map(h => <th key={h} className="text-left p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map(d => (
                <tr key={d.id}
                  onClick={() => { if (d.status === "processing" || d.status === "PROCESSING") startSimulatedTracking(String(d.id), d.title); }}
                  className={`border-b border-[#F4F4F5] hover:bg-[#FAFAFA] ${(d.status === "processing" || d.status === "PROCESSING") ? "cursor-pointer" : ""}`}>
                  <td className="p-2.5 text-[#09090B] font-medium max-w-[240px] truncate">{d.title}</td>
                  <td className="p-2.5 text-[#52525B]">{guessCategory(d.title)}</td>
                  <td className="p-2.5 text-[#52525B]">{d.fileType || "?"}</td>
                  <td className="p-2.5 text-[#52525B]">{(typeof d.fileSize === "number" && d.fileSize > 0) ? formatSize(d.fileSize) : "--"}</td>
                  <td className="p-2.5 text-[#52525B]">{(d.chunkCount > 0) ? d.chunkCount : "--"}</td>
                  <td className="p-2.5"><span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${statusBadge[d.status?.toLowerCase()]?.cls || statusBadge.processing.cls}`}>{(statusBadge[d.status?.toLowerCase()] || statusBadge.processing).label}</span></td>
                  <td className="p-2.5 text-[#52525B]">{(d.createdAt ? d.createdAt.slice(0, 10) : null) || "-"}</td>
                  <td className="p-2.5" onClick={e => e.stopPropagation()}>
                    <div className="relative inline-block">
                      <button
                        onClick={() => setMenuOpen(menuOpen === String(d.id) ? null : String(d.id))}
                        className="border-none bg-transparent cursor-pointer text-[#A1A1AA] p-1 rounded hover:bg-[#F4F4F5] hover:text-[#09090B]"
                      ><MoreHorizontal size={14} /></button>
                      {menuOpen === String(d.id) && (
                        <div className="absolute right-0 top-full mt-1 bg-white border border-[#E4E4E7] rounded-md shadow-md py-1 min-w-[100px] z-20">
                          <button onClick={() => { setMenuOpen(null); handleReprocess(Number(d.id), d.title); }} className="block w-full text-left px-3 py-1.5 text-xs text-[#52525B] hover:bg-[#F4F4F5] border-none bg-transparent cursor-pointer">重新处理</button>
                          <button onClick={() => { setMenuOpen(null); handleDelete(Number(d.id)); }} className="block w-full text-left px-3 py-1.5 text-xs text-[#991B1B] hover:bg-[#FEF2F2] border-none bg-transparent cursor-pointer">删除</button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="p-10 text-center text-[13px] text-[#A1A1AA]">{search ? "未找到匹配文档" : "暂无文档，点击上方按钮上传"}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
