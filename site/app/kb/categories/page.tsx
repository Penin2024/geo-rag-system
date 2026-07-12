"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { getCategories, createCategory, updateCategory, deleteCategory } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";
import { ChevronRight, ChevronDown, Folder, Plus, Save, ArrowUp, ArrowDown, Trash2 } from "lucide-react";

interface Category { id: string; name: string; parentId: string | null; sortOrder: number; documentCount: number; }

export default function CatPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  const [cats, setCats] = useState<Category[]>([]);
  const [selected, setSelected] = useState<Category | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    getCategories().then((data: any[]) => {
      const mapped: Category[] = (data || []).map((c: any) => ({ id: String(c.id), name: c.name, parentId: c.parentId ? String(c.parentId) : null, sortOrder: c.sortOrder || 0, documentCount: c.documentCount || 0 }));
      setCats(mapped);
      if (mapped.length > 0) setSelected(mapped[0]);
    }).catch(() => {});
  }, [isAdmin]);
  const [editName, setEditName] = useState("");
  const [expand, setExpand] = useState<Set<string>>(new Set(["1"]));

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  const roots = cats.filter(c => !c.parentId);
  const children = (pid: string) => cats.filter(c => c.parentId === pid);

  function toggleExpand(id: string) { setExpand(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; }); }
  function selectCat(c: Category) { setSelected(c); setEditName(c.name); }

  async function addRoot() {
    try {
      const newCat = await createCategory({ name: "新分类", parentId: null, sortOrder: roots.length + 1 });
      const mapped: Category = { id: String(newCat.id), name: newCat.name, parentId: newCat.parentId ? String(newCat.parentId) : null, sortOrder: newCat.sortOrder || 0, documentCount: 0 };
      setCats(prev => [...prev, mapped]);
      setSelected(mapped);
      setEditName(mapped.name);
    } catch {}
  }

  async function save() {
    if (!selected) return;
    try {
      await updateCategory(Number(selected.id), { name: editName, parentId: selected.parentId ? Number(selected.parentId) : null, sortOrder: selected.sortOrder });
      setCats(prev => prev.map(c => c.id === selected.id ? { ...c, name: editName } : c));
      setSelected(prev => prev ? { ...prev, name: editName } : null);
    } catch (e: any) { alert(e.message || "保存失败"); }
  }

  async function deleteCat() {
    if (!selected) return;
    const childCount = children(selected.id).length;
    if (childCount > 0) { alert(`无法删除：该分类下有 ${childCount} 个子分类`); return; }
    if (selected.documentCount > 0) { alert(`无法删除：该分类下有 ${selected.documentCount} 个文档`); return; }
    if (confirm(`确定删除"${selected.name}"？`)) {
      try {
        await deleteCategory(Number(selected.id));
        setCats(prev => prev.filter(c => c.id !== selected.id));
        setSelected(null);
      } catch (e: any) { alert(e.message || "删除失败"); }
    }
  }

  function moveUp() {
    if (!selected || selected.sortOrder <= 1) return;
    const sibling = cats.find(c => c.parentId === selected.parentId && c.sortOrder === selected.sortOrder - 1);
    if (!sibling) return;
    setCats(prev => prev.map(c => c.id === selected.id ? { ...c, sortOrder: c.sortOrder - 1 } : c.id === sibling.id ? { ...c, sortOrder: c.sortOrder + 1 } : c));
  }

  function moveDown() {
    if (!selected) return;
    const sibling = cats.find(c => c.parentId === selected.parentId && c.sortOrder === selected.sortOrder + 1);
    if (!sibling) return;
    setCats(prev => prev.map(c => c.id === selected.id ? { ...c, sortOrder: c.sortOrder + 1 } : c.id === sibling.id ? { ...c, sortOrder: c.sortOrder - 1 } : c));
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-[300px] bg-[#F5F5F5] border-r border-[#E4E4E7] flex flex-col shrink-0">
          <div className="p-4 border-b border-[#E4E4E7]">
            <button onClick={addRoot} className="w-full py-2.5 bg-[#18181B] text-white border-none rounded-md text-[13px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors flex items-center justify-center gap-1.5"><Plus size={14} /> 新增一级分类</button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {roots.map(r => (
              <div key={r.id}>
                <div onClick={() => selectCat(r)} className={`flex items-center gap-2 px-2.5 py-2 rounded cursor-pointer text-[13px] ${selected?.id === r.id ? "bg-white text-[#09090B] font-medium border border-[#E4E4E7]" : "text-[#52525B] hover:bg-[#E4E4E7]"}`}>
                  <span onClick={e => { e.stopPropagation(); toggleExpand(r.id); }}>{expand.has(r.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</span>
                  <Folder size={14} className="text-[#A1A1AA]" />
                  <span>{r.name}</span>
                  <span className="ml-auto text-[11px] text-[#A1A1AA]">{r.documentCount}</span>
                </div>
                {expand.has(r.id) && children(r.id).map(c => (
                  <div key={c.id} onClick={() => selectCat(c)} className={`flex items-center gap-2 pl-8 px-2.5 py-2 rounded cursor-pointer text-[13px] ml-4 ${selected?.id === c.id ? "bg-white text-[#09090B] font-medium border border-[#E4E4E7]" : "text-[#52525B] hover:bg-[#E4E4E7]"}`}>
                    <Folder size={14} className="text-[#A1A1AA]" />
                    <span>{c.name}</span>
                    <span className="ml-auto text-[11px] text-[#A1A1AA]">{c.documentCount}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </aside>
        <div className="flex-1 p-8 overflow-y-auto">
          {selected ? (
            <>
              <h2 className="text-lg font-semibold mb-5">编辑分类</h2>
              <div className="max-w-[400px] space-y-4">
                <div><label className="block text-xs font-medium text-[#52525B] mb-1.5">分类名称</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] transition-colors" value={editName} onChange={e => setEditName(e.target.value)} /></div>
                <div><label className="block text-xs font-medium text-[#52525B] mb-1.5">上级分类</label><select className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none bg-white" value={selected.parentId || ""}><option value="">-- 根级 --</option>{cats.filter(c => !c.parentId && c.id !== selected.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div><label className="block text-xs font-medium text-[#52525B] mb-1.5">排序号</label><input type="number" className="w-20 px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none" value={selected.sortOrder} readOnly /></div>
                <div className="text-xs text-[#A1A1AA]">创建于: {selected.id === "1" ? "2026-03-01" : "2026-03-15"} | 文档数: {selected.documentCount}</div>
                <div className="flex gap-2 pt-2">
                  <button onClick={save} className="flex items-center gap-1.5 px-4 py-2 bg-[#18181B] text-white border-none rounded-md text-[13px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors"><Save size={14} /> 保存修改</button>
                  <button onClick={moveUp} className="flex items-center gap-1 px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#52525B] hover:border-[#18181B]"><ArrowUp size={14} /></button>
                  <button onClick={moveDown} className="flex items-center gap-1 px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#52525B] hover:border-[#18181B]"><ArrowDown size={14} /></button>
                  <button onClick={deleteCat} className="flex items-center gap-1.5 px-4 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white cursor-pointer text-[#991B1B] hover:border-[#DC2626] hover:bg-[#FEF2F2]"><Trash2 size={14} /> 删除</button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-[13px] text-[#A1A1AA]">从左侧分类树中选择一个分类进行编辑</div>
          )}
        </div>
      </div>
    </div>
  );
}
