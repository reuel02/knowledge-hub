import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { getEntryStatusLabel } from "../domain/entry-form";
import type { DerivedTransactionStatus, FinanceNature } from "../domain/types";

const STATUS_VARIANT: Record<DerivedTransactionStatus, BadgeVariant> = {
  settled: "success",
  overdue: "danger",
  cancelled: "neutral",
  pending: "warning",
};

export function EntryStatusBadge({
  nature,
  status,
}: {
  nature: FinanceNature;
  status: DerivedTransactionStatus;
}) {
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      {getEntryStatusLabel(nature, status)}
    </Badge>
  );
}
