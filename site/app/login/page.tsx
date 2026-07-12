"use client";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Shield, User, Layers } from "lucide-react";

export default function LoginPage() {
  const { login, demoLogin, loginError } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;
    setLoading(true);
    await login(username, password);
    setLoading(false);
  }

  async function handleDemo(role: "admin" | "user") {
    setDemoLoading(role);
    await demoLogin(role);
    setDemoLoading(null);
  }

  return (
    <div className="h-screen flex items-center justify-center bg-[#FAFAFA]">
      <div className="flex w-[880px] min-h-[520px] bg-white border border-[#E4E4E7] rounded-xl overflow-hidden shadow-sm">
        <div className="w-[420px] bg-[#18181B] text-[#FAFAFA] flex flex-col items-center justify-center px-12 text-center">
          <div className="w-12 h-12 bg-[#3F3F46] rounded-lg flex items-center justify-center text-[22px] font-bold mb-5">
            <Layers size={26} />
          </div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] mb-2">地质录井智能问答系统</h1>
          <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-[260px]">
            专业地质录井领域智能问答平台。提问录井相关问题，获取规范依据的专业回答。
          </p>
        </div>

        <div className="flex-1 px-10 py-12 flex flex-col justify-center">
          <h2 className="text-lg font-semibold mb-6 tracking-[-0.01em]">账号登录</h2>
          {loginError && <div className="mb-4 p-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-md text-xs">{loginError}</div>}
          <form onSubmit={handleLogin}>
            <div className="mb-4">
              <label className="block text-xs font-medium text-[#52525B] mb-1.5">用户名</label>
              <input className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-md text-sm bg-[#FAFAFA] focus:border-[#3F3F46] focus:bg-white outline-none transition-colors duration-200" placeholder="请输入用户名" value={username} onChange={e => setUsername(e.target.value)} />
            </div>
            <div className="mb-4">
              <label className="block text-xs font-medium text-[#52525B] mb-1.5">密码</label>
              <input type="password" className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-md text-sm bg-[#FAFAFA] focus:border-[#3F3F46] focus:bg-white outline-none transition-colors duration-200" placeholder="请输入密码" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <div className="flex items-center justify-between mb-5 text-xs text-[#52525B]">
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" /> 记住我</label>
              <a href="#" className="text-[#3F3F46] no-underline font-medium">忘记密码？</a>
            </div>
            <button type="submit" disabled={loading} className="w-full py-2.5 bg-[#18181B] text-white border-none rounded-md text-sm font-medium cursor-pointer hover:bg-[#27272A] transition-colors duration-200 disabled:opacity-50">
              {loading ? "登录中..." : "登 录"}
            </button>
          </form>

          <div className="flex items-center gap-3 my-6 text-[11px] text-[#A1A1AA] tracking-[0.05em]">
            <span className="flex-1 h-px bg-[#E4E4E7]" />
            快捷演示入口
            <span className="flex-1 h-px bg-[#E4E4E7]" />
          </div>

          <div className="flex flex-col gap-2">
            <button onClick={() => handleDemo("admin")} disabled={demoLoading !== null} className="w-full py-2.5 border border-[#27272A] rounded-md text-sm font-medium cursor-pointer bg-white text-[#18181B] hover:bg-[#FAFAFA] transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50">
              <Shield size={14} /> {demoLoading === "admin" ? "进入中..." : "管理员演示"} <span className="text-[11px] text-[#A1A1AA] font-normal">全部功能</span>
            </button>
            <button onClick={() => handleDemo("user")} disabled={demoLoading !== null} className="w-full py-2.5 border border-[#E4E4E7] rounded-md text-sm font-medium cursor-pointer bg-white text-[#52525B] hover:border-[#18181B] hover:text-[#09090B] hover:bg-[#FAFAFA] transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50">
              <User size={14} /> {demoLoading === "user" ? "进入中..." : "工程师演示"} <span className="text-[11px] text-[#A1A1AA] font-normal">仅问答检索</span>
            </button>
          </div>

          <div className="text-center mt-5 text-xs text-[#A1A1AA]">
            还没有账号？<a href="/register" className="text-[#3F3F46] no-underline font-medium hover:text-[#09090B]">立即注册</a>
          </div>
        </div>
      </div>
    </div>
  );
}
