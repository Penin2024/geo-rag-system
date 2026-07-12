interface Props {
  variant?: "default" | "success" | "warning" | "error" | "admin" | "user";
  children: React.ReactNode;
  className?: string;
}

const colors: Record<string, string> = {
  default: "bg-[#F4F4F5] text-[#52525B]",
  success: "bg-[#F0FDF4] text-[#166534]",
  warning: "bg-[#FFF7ED] text-[#9A3412]",
  error: "bg-[#FEF2F2] text-[#991B1B]",
  admin: "bg-[#F4F4F5] text-[#18181B]",
  user: "bg-[#F4F4F5] text-[#52525B]",
};

export default function Badge({ variant = "default", children, className = "" }: Props) {
  return <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${colors[variant]} ${className}`}>{children}</span>;
}
