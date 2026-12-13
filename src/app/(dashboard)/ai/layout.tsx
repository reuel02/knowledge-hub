import React from "react";
import { AINavTabs } from "@/features/ai/assistant/components/AINavTabs";

export default function AISectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <AINavTabs />
      {children}
    </div>
  );
}
