import { Suspense } from "react";
import { AuthForm } from "@/components/shared/AuthForm";
import { Skeleton } from "@/components/ui/Skeleton";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const configured = isSupabaseConfigured();

  return (
    <Suspense fallback={<Skeleton className="h-80 w-full rounded-lg" />}>
      <AuthForm mode="login" supabaseConfigured={configured} />
    </Suspense>
  );
}
