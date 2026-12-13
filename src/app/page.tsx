import { io } from "next/cache";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hasSupabaseAuthCookie } from "@/lib/supabase/config";
import {
  createSupabaseServerClient,
  getVerifiedSessionUser,
} from "@/lib/supabase/server";

async function RootRedirect(): Promise<React.ReactNode> {
  await io();

  const cookieStore = await cookies();
  if (!hasSupabaseAuthCookie(cookieStore.getAll())) {
    return redirect("/login");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return redirect("/login");
  }

  const user = await getVerifiedSessionUser(supabase);
  if (user) {
    return redirect("/dashboard");
  }

  return redirect("/login");
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#090909]" />}>
      <RootRedirect />
    </Suspense>
  );
}
