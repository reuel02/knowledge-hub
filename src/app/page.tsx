import { io } from "next/cache";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  DEFAULT_MODULE_ID,
  getModuleById,
  isValidModuleId,
  MODULE_COOKIE_NAME,
} from "@/lib/modules/registry";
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
    const cookieModule = cookieStore.get(MODULE_COOKIE_NAME)?.value;
    if (isValidModuleId(cookieModule)) {
      return redirect(getModuleById(cookieModule).defaultHref);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("last_active_module")
      .eq("id", user.id)
      .maybeSingle<{ last_active_module?: string | null }>();

    const resolvedId = isValidModuleId(profile?.last_active_module)
      ? profile.last_active_module
      : DEFAULT_MODULE_ID;

    return redirect(getModuleById(resolvedId).defaultHref);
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
