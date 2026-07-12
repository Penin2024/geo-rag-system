"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { LogOut } from "lucide-react";

const mainLinks = [
  { href: "/chat", label: "智能问答" },
  { href: "/search", label: "知识检索" },
];

const adminLinks = [
  { href: "/kb/documents", label: "文档管理" },
  { href: "/terms", label: "术语词典" },
  // { href: "/admin/qa-records", label: "会话管理" },
  { href: "/admin/users", label: "用户管理" },
  { href: "/admin/stats", label: "统计看板" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { user, isAdmin, logout } = useAuth();

  if (!user) return null;

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  const linkClass = (href: string) =>
    `text-[13px] font-medium px-3.5 py-1.5 rounded-md transition-colors duration-200 no-underline ${
      isActive(href) ? "text-[#09090B] bg-[#F4F4F5]" : "text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]"
    }`;

  const adminLinkClass = (href: string) =>
    `text-xs font-medium px-2.5 py-1 rounded-md transition-colors duration-200 no-underline ${
      isActive(href) ? "text-[#52525B] bg-[#F4F4F5]" : "text-[#A1A1AA] hover:text-[#52525B] hover:bg-[#F4F4F5]"
    }`;

  return (
    <nav className="h-[52px] bg-white border-b border-[#E4E4E7] flex items-center px-6 gap-8 shrink-0">
      <Link href="/chat" className="flex items-center gap-2.5 font-semibold text-[15px] text-[#09090B] no-underline tracking-[-0.01em]">
        <span className="w-7 h-7 bg-[#18181B] rounded-md flex items-center justify-center text-white text-sm font-bold">L</span>
        录井智能问答
      </Link>

      {mainLinks.map((l) => (
        <Link key={l.href} href={l.href} className={linkClass(l.href)}>{l.label}</Link>
      ))}

      {isAdmin && adminLinks.map((l) => (
        <Link key={l.href} href={l.href} className={adminLinkClass(l.href)}>{l.label}</Link>
      ))}

      <div className="ml-auto flex items-center gap-4">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[#52525B]">
          <span className="w-7 h-7 rounded-full bg-[#18181B] text-white flex items-center justify-center text-xs font-semibold">
            {user.username.charAt(0).toUpperCase()}
          </span>
          {user.username}
          {user.isDemo && <span className="text-[11px] text-[#A1A1AA]">(演示)</span>}
        </div>
        <button onClick={logout} className="flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-[#52525B] transition-colors bg-transparent border-none cursor-pointer">
          <LogOut size={14} /> 退出
        </button>
      </div>
    </nav>
  );
}
