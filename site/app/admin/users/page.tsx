"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { getUsers, toggleUserStatus } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";
import { Search } from "lucide-react";

interface UserData { id: number; username: string; realName: string; email: string; role: string; status: string; registeredAt: string; lastLoginAt: string; }

export default function UsersPage() {
  const { isLoggedIn, isAdmin, user: currentUser } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!isLoggedIn || !isAdmin) return;
    getUsers().then(data => { setUsers(data || []); setLoading(false); }).catch(() => setLoading(false));
  }, [isLoggedIn, isAdmin]);

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  const filtered = users.filter(u => {
    if (roleFilter !== "all" && u.role !== roleFilter.toUpperCase()) return false;
    if (statusFilter !== "all" && u.status !== statusFilter.toUpperCase()) return false;
    if (search && !u.username.toLowerCase().includes(search.toLowerCase()) && !(u.realName||"").includes(search)) return false;
    return true;
  });

  async function handleToggle(id: number, newStatus: string) {
    const target = users.find(u => u.id === id);
    if (currentUser?.username === target?.username) { alert("不能禁用自己的账号"); return; }
    if (newStatus === "DISABLED" && !confirm(`确定要禁用用户"${target?.username}"吗？`)) return;
    await toggleUserStatus(id, newStatus);
    setUsers(prev => prev.map(u => u.id === id ? { ...u, status: newStatus } : u));
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto p-7 max-w-[1100px] mx-auto w-full">
        <h1 className="text-xl font-semibold mb-5 tracking-[-0.01em]">用户管理</h1>
        <div className="flex gap-2.5 mb-5 items-center">
          <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA]" /><input placeholder="搜索用户名或姓名..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8 pr-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] outline-none w-[240px]" /></div>
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white outline-none"><option value="all">全部角色</option><option value="admin">管理员</option><option value="user">工程师</option></select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 border border-[#E4E4E7] rounded-md text-[13px] bg-white outline-none"><option value="all">全部状态</option><option value="active">启用</option><option value="disabled">禁用</option></select>
        </div>
        {loading ? (
          <div className="space-y-2">{Array.from({length:5}).map((_,i)=><div key={i} className="h-10 bg-[#F5F5F5] rounded animate-pulse"/>)}</div>
        ) : (
          <table className="w-full border-collapse text-[13px] bg-white border border-[#E4E4E7] rounded-lg overflow-hidden">
            <thead><tr className="bg-[#FAFAFA] border-b border-[#E4E4E7]">{["用户名","姓名","邮箱","角色","状态","注册时间","操作"].map(h => <th key={h} className="text-left p-2.5 text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em]">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map(u => (
                <tr key={u.id} className="border-b border-[#F4F4F5] hover:bg-[#FAFAFA]">
                  <td className="p-2.5 text-[#09090B] font-medium">{u.username}</td>
                  <td className="p-2.5 text-[#52525B]">{u.realName || "-"}</td>
                  <td className="p-2.5 text-[#52525B]">{u.email || "-"}</td>
                  <td className="p-2.5"><span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${u.role==="ADMIN"?"bg-[#F4F4F5] text-[#18181B]":"bg-[#F4F4F5] text-[#52525B]"}`}>{u.role==="ADMIN"?"管理员":"工程师"}</span></td>
                  <td className="p-2.5"><span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${u.status==="ACTIVE"?"bg-[#F0FDF4] text-[#166534]":"bg-[#FEF2F2] text-[#991B1B]"}`}>{u.status==="ACTIVE"?"启用":"禁用"}</span></td>
                  <td className="p-2.5 text-[#52525B]">{u.registeredAt || "-"}</td>
                  <td className="p-2.5">
                    {currentUser?.username === u.username ? <span className="text-xs text-[#A1A1AA]">--</span> :
                      <button onClick={() => handleToggle(u.id, u.status==="ACTIVE"?"DISABLED":"ACTIVE")} className={`px-3 py-1.5 border rounded-md text-xs font-medium cursor-pointer transition-colors ${u.status==="ACTIVE"?"border-[#E4E4E7] text-[#991B1B] hover:border-[#DC2626] hover:bg-[#FEF2F2] bg-white":"border-[#E4E4E7] text-[#52525B] hover:border-[#18181B] hover:text-[#09090B] bg-white"}`}>
                        {u.status==="ACTIVE"?"禁用":"启用"}
                      </button>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
