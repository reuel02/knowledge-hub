import React from "react";
import { BrandMark } from "@/components/layout/BrandMark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#090909] px-4 py-12 text-[#F5F5F5]">
      <div className="mb-8 flex items-center gap-2.5">
        <BrandMark className="h-6 w-6 text-[#FFFFFF]" />
        <div>
          <span className="block text-base font-semibold tracking-tight text-[#FFFFFF]">
            Knowledge Hub
          </span>
          <span className="block text-[10px] font-medium uppercase tracking-widest text-[#737373]">
            Personal Learning Platform
          </span>
        </div>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
