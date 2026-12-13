import { Suspense } from "react";
import { AuthForm } from "@/components/shared/AuthForm";
import { Skeleton } from "@/components/ui/Skeleton";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function SignupPage() {
  const configured = isSupabaseConfigured();

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
      <AuthForm mode="signup" supabaseConfigured={configured} />
    </Suspense>
  );
}
