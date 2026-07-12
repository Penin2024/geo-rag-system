"use client";
import { type ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

const base = "inline-flex items-center justify-center gap-2 font-medium rounded-md transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const variants: Record<string, string> = {
  primary: "bg-[#18181B] text-white hover:bg-[#27272A] border-none",
  outline: "bg-white border border-[#E4E4E7] text-[#52525B] hover:border-[#18181B] hover:text-[#09090B]",
  ghost: "bg-transparent text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] border-none",
  danger: "bg-white border border-[#E4E4E7] text-[#991B1B] hover:border-[#DC2626] hover:bg-[#FEF2F2]",
};
const sizes: Record<string, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-6 py-2.5 text-sm",
};

export default function Button({ variant = "primary", size = "md", className = "", ...props }: Props) {
  return <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props} />;
}
