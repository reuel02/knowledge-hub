import React from "react";
import { Badge } from "@/components/ui/Badge";

export interface ModelBadgeProps {
  model: string | null | undefined;
  wasDowngraded?: boolean;
}

export function ModelBadge({ model, wasDowngraded = false }: ModelBadgeProps) {
  if (!model) return null;

  const isEconomy = model.includes("2.5-flash-lite");
  const isAdvanced = model.includes("hydrogen") || model.includes("pro");

  return (
    <Badge
      variant={isAdvanced ? "warning" : isEconomy ? "info" : "neutral"}
      title={
        wasDowngraded
          ? "Automatically switched to preserve budget headroom"
          : `Model used: ${model}`
      }
    >
      <span className="font-mono">{model}</span>
      {wasDowngraded ? <span>· eco</span> : null}
    </Badge>
  );
}
