"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { registerApi } from "@/lib/api";
import { ArrowLeft } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", fullName: "", email: "", password: "", confirm: "" });
  const [pwStrength, setPwStrength] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function update(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
    if (field === "password") {
      let s = 0;
      if (value.length >= 8) s++;
      if (/[a-zA-Z]/.test(value) && /[0-9]/.test(value)) s++;
      if (/[^a-zA-Z0-9]/.test(value)) s++;
      setPwStrength(s);
    }
  }

  const valid = form.username.length >= 3 && form.fullName.length >= 2 && form.password.length >= 8 && form.password === form.confirm && pwStrength >= 1;
  const strengthLabel = ["", "弱", "中", "强"];
  const strengthColors = ["bg-[#E4E4E7]", "bg-[#DC2626]", "bg-[#F59E0B]", "bg-[#16A34A]"];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || loading) return;
    setLoading(true);
    setError("");
    try {
      await registerApi({
        username: form.username,
        realName: form.fullName,
        email: form.email,
        password: form.password,
      });
      setSubmitted(true);
    } catch (e: any) {
      setError(e.message || "注册失败");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="w-[420px] bg-white border border-[#E4E4E7] rounded-xl p-10 text-center">
          <h2 className="text-lg font-semibold mb-2">注册成功</h2>
          <p className="text-sm text-[#A1A1AA] mb-6">账号已创建，请登录系统。</p>
          <button onClick={() => router.push("/login")} className="inline-block w-full py-2.5 bg-[#18181B] text-white no-underline rounded-md text-sm font-medium hover:bg-[#27272A] transition-colors cursor-pointer">前往登录</button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex items-center justify-center bg-[#FAFAFA]">
      <div className="w-[420px] bg-white border border-[#E4E4E7] rounded-xl p-10">
        <a href="/login" className="inline-flex items-center gap-1 text-xs text-[#52525B] no-underline mb-4 hover:text-[#09090B]"><ArrowLeft size={14} /> 返回登录</a>
        <h2 className="text-lg font-semibold mb-1">创建账号</h2>
        <p className="text-sm text-[#A1A1AA] mb-6">注册成为录井工程师用户</p>
        {error && <div className="mb-4 p-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-md text-xs">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="mb-3.5"><label className="block text-xs font-medium text-[#52525B] mb-1">用户名 *</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] transition-colors" placeholder="3-20位字母数字" value={form.username} onChange={e => update("username", e.target.value)} /><span className="text-[11px] text-[#A1A1AA]">3-20位字母、数字或下划线</span></div>
          <div className="mb-3.5"><label className="block text-xs font-medium text-[#52525B] mb-1">真实姓名 *</label><input className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] transition-colors" placeholder="请输入真实姓名" value={form.fullName} onChange={e => update("fullName", e.target.value)} /></div>
          <div className="mb-3.5"><label className="block text-xs font-medium text-[#52525B] mb-1">邮箱（选填）</label><input type="email" className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] transition-colors" placeholder="name@example.com" value={form.email} onChange={e => update("email", e.target.value)} /></div>
          <div className="mb-3.5"><label className="block text-xs font-medium text-[#52525B] mb-1">密码 *</label><input type="password" className="w-full px-3 py-2 border border-[#E4E4E7] rounded-md text-sm outline-none focus:border-[#3F3F46] transition-colors" placeholder="至少8位，含字母和数字" value={form.password} onChange={e => update("password", e.target.value)} />
            <div className="flex gap-1 mt-1.5">
              {[1, 2, 3].map(i => (<div key={i} className={`flex-1 h-1 rounded-sm ${i <= pwStrength ? strengthColors[pwStrength] : "bg-[#E4E4E7]"}`} />))}
              {pwStrength > 0 && <span className="text-[10px] text-[#A1A1AA] ml-2">{strengthLabel[pwStrength]}</span>}
            </div>
          </div>
          <div className="mb-5"><label className="block text-xs font-medium text-[#52525B] mb-1">确认密码 *</label><input type="password" className={`w-full px-3 py-2 border rounded-md text-sm outline-none transition-colors ${form.confirm && form.password !== form.confirm ? "border-[#DC2626]" : "border-[#E4E4E7] focus:border-[#3F3F46]"}`} placeholder="请再次输入密码" value={form.confirm} onChange={e => update("confirm", e.target.value)} />{form.confirm && form.password !== form.confirm && <span className="text-[11px] text-[#DC2626]">两次输入的密码不一致</span>}</div>
          <button type="submit" disabled={!valid || loading} className="w-full py-2.5 bg-[#18181B] text-white border-none rounded-md text-sm font-medium cursor-pointer hover:bg-[#27272A] transition-colors disabled:bg-[#E4E4E7] disabled:text-[#A1A1AA] disabled:cursor-not-allowed">{loading ? "注册中..." : "创建账号"}</button>
        </form>
        <div className="text-center mt-5 text-xs text-[#A1A1AA]">已有账号？<a href="/login" className="text-[#3F3F46] no-underline font-medium hover:text-[#09090B]">立即登录</a></div>
      </div>
    </div>
  );
}
