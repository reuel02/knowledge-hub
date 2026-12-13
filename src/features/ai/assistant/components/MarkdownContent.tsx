"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/utils/cn";

export function MarkdownContent({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "kh-prose space-y-2.5 text-sm leading-relaxed text-[#F5F5F5]",
        "[&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-semibold [&_h1]:text-[#FFFFFF]",
        "[&_h2]:mt-3 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-[#FFFFFF]",
        "[&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-medium [&_h3]:text-[#F5F5F5]",
        "[&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5",
        "[&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-[#2F2F2F] [&_blockquote]:pl-3 [&_blockquote]:text-[#A1A1AA]",
        "[&_code]:rounded [&_code]:bg-[#181818] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-[#F5F5F5]",
        "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-[#242424] [&_pre]:bg-[#090909] [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs",
        "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
        "[&_table]:w-full [&_table]:border-collapse [&_table]:text-xs",
        "[&_th]:border [&_th]:border-[#242424] [&_th]:bg-[#181818] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium",
        "[&_td]:border [&_td]:border-[#242424] [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-[#A1A1AA]",
        "[&_strong]:font-semibold [&_strong]:text-[#FFFFFF]",
        "[&_a]:underline [&_a]:underline-offset-4 [&_a]:text-[#FFFFFF]",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
