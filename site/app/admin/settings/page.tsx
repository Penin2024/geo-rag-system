"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { getConfig, updateConfig, getSearchMissStats } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";

const BASE = "http://localhost:8080/api/v1";

export default function SettingsPage() {
  const { isLoggedIn, isAdmin } = useAuth();
  const router = useRouter();
  const [demoMode, setDemoMode] = useState(true);
  const [allowRegister, setAllowRegister] = useState(false);
  const [llmProvider, setLlmProvider] = useState("DeepSeek");
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [missTerms, setMissTerms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdmin) return;
    // Load config
    getConfig().then(config => {
      if (config) {
        if (config.demoMode !== undefined) setDemoMode(config.demoMode === "true");
        if (config.allowRegister !== undefined) setAllowRegister(config.allowRegister === "true");
        if (config.llmProvider) setLlmProvider(config.llmProvider);
      }
    }).catch(() => {});

    // Load audit logs
    const token = localStorage.getItem("geolog_token");
    fetch(`${BASE}/admin/audit-logs`, {
      headers: { "Authorization": `Bearer ${token}` }
    }).then(res => res.json()).then(json => {
      if (json.code === 200) setAuditLogs(json.data || []);
    }).catch(() => {});
    getSearchMissStats().then(setMissTerms).catch(() => {}).finally(() => setLoading(false));
  }, [isAdmin]);

  if (!isLoggedIn) { router.push("/login"); return null; }
  if (!isAdmin) { router.push("/chat"); return null; }

  async function handleToggle(key: string, value: boolean) {
    if (key === "demoMode") setDemoMode(value);
    if (key === "allowRegister") setAllowRegister(value);
    try {
      await updateConfig(key, String(value));
    } catch {}
  }

  async function handleLlmChange(value: string) {
    setLlmProvider(value);
    try {
      await updateConfig("llmProvider", value);
    } catch {}
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto p-7 max-w-[720px] mx-auto w-full">
        <h1 className="text-xl font-semibold mb-6 tracking-[-0.01em]">系统设置</h1>
        <div className="bg-white border border-[#E4E4E7] rounded-lg p-6 mb-6">
          <h3 className="text-sm font-semibold mb-4">功能开关</h3>
          <div className="flex items-center justify-between py-4 border-b border-[#F4F4F5]">
            <div className="flex-1 pr-6"><div className="text-[13px] font-medium text-[#09090B]">演示模式</div><p className="text-xs text-[#A1A1AA] mt-0.5">开启后登录页显示快捷演示入口，方便答辩/演示场景使用</p></div>
            <label className="relative w-11 h-6 shrink-0 cursor-pointer"><input type="checkbox" checked={demoMode} onChange={e => handleToggle("demoMode", e.target.checked)} className="sr-only" /><span className={`block w-full h-full rounded-full transition-colors duration-200 ${demoMode ? "bg-[#18181B]" : "bg-[#E4E4E7]"}`} /><span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${demoMode ? "translate-x-5" : ""}`} /></label>
            <span className={`text-xs font-medium w-8 text-right ${demoMode ? "text-[#166534]" : "text-[#A1A1AA]"}`}>{demoMode ? "开" : "关"}</span>
          </div>
          <div className="flex items-center justify-between py-4 border-b border-[#F4F4F5]">
            <div className="flex-1 pr-6"><div className="text-[13px] font-medium text-[#09090B]">新用户注册</div><p className="text-xs text-[#A1A1AA] mt-0.5">关闭后新用户无法自主注册，需联系管理员创建账号</p></div>
            <label className="relative w-11 h-6 shrink-0 cursor-pointer"><input type="checkbox" checked={allowRegister} onChange={e => handleToggle("allowRegister", e.target.checked)} className="sr-only" /><span className={`block w-full h-full rounded-full transition-colors duration-200 ${allowRegister ? "bg-[#18181B]" : "bg-[#E4E4E7]"}`} /><span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${allowRegister ? "translate-x-5" : ""}`} /></label>
            <span className={`text-xs font-medium w-8 text-right ${allowRegister ? "text-[#166534]" : "text-[#A1A1AA]"}`}>{allowRegister ? "开" : "关"}</span>
          </div>
          <div className="flex items-center justify-between py-4">
            <div className="flex-1 pr-6"><div className="text-[13px] font-medium text-[#09090B]">LLM 模型</div><p className="text-xs text-[#A1A1AA] mt-0.5">当前使用的问答大语言模型提供商</p></div>
            <select value={llmProvider} onChange={e => handleLlmChange(e.target.value)} className="px-2.5 py-1.5 border border-[#E4E4E7] rounded-md text-[13px] outline-none bg-white"><option>DeepSeek</option><option>通义千问</option><option>智谱 GLM</option></select>
          </div>
        </div>
        <div className="bg-white border border-[#E4E4E7] rounded-lg overflow-hidden">
          <h3 className="px-5 py-4 text-sm font-semibold border-b border-[#E4E4E7]">操作日志</h3>
          {auditLogs.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-[#A1A1AA]">{loading ? "加载中..." : "暂无操作记录"}</div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead><tr className="bg-[#FAFAFA] border-b border-[#E4E4E7]">{["时间","用户","操作","详情"].map(h => <th key={h} className="text-left p-2.5 text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.04em]">{h}</th>)}</tr></thead>
              <tbody>{auditLogs.map((l: any, i: number) => <tr key={i} className="border-b border-[#F4F4F5]"><td className="p-2.5 text-[#52525B]">{l.time}</td><td className="p-2.5 text-[#52525B]">{l.user}</td><td className="p-2.5 text-[#52525B]">{l.action}</td><td className="p-2.5 text-[#52525B]">{l.detail}</td></tr>)}</tbody>
            </table>
          )}
        </div>
        {missTerms.length > 0 && (
          <div className="bg-white border border-[#E4E4E7] rounded-lg overflow-hidden mt-6">
            <h3 className="px-5 py-4 text-sm font-semibold border-b border-[#E4E4E7] flex items-center gap-2">
              未命中搜索词 <span className="text-[11px] font-normal text-[#A1A1AA]">用户搜索但知识库未收录的词</span>
            </h3>
            <div className="max-h-[300px] overflow-y-auto">
              <table className="w-full border-collapse text-xs">
                <thead><tr className="bg-[#FAFAFA] border-b border-[#E4E4E7]">{["搜索词","次数","最近搜索"].map(h => <th key={h} className="text-left p-2.5 text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-[0.04em]">{h}</th>)}</tr></thead>
                <tbody>{missTerms.map((m: any, i: number) => (
                  <tr key={i} className="border-b border-[#F4F4F5] hover:bg-[#FAFAFA]">
                    <td className="p-2.5 font-medium text-[#09090B]">{m.term}</td>
                    <td className="p-2.5"><span className="inline-flex items-center justify-center w-6 h-5 rounded-full bg-[#F4F4F5] text-[11px] font-semibold text-[#52525B]">{m.count}</span></td>
                    <td className="p-2.5 text-[#52525B]">{m.lastSearchedAt?.slice(0, 16) || "-"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
