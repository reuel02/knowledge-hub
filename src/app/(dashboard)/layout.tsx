import React, { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { TimezoneSync } from "@/components/layout/TimezoneSync";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPageUserProfile, requirePageAuth } from "@/lib/supabase/server";

async function AuthenticatedUserFooter() {
  const { email, fullName, timezone } = await getPageUserProfile();

  return (
    <div className="mb-2.5 px-2.5">
      <p className="truncate text-xs font-medium text-[#F5F5F5]">
        {fullName || email}
      </p>
      {fullName ? (
        <p className="truncate text-xs text-[#8A8A93]">{email}</p>
      ) : null}
      <p className="mt-1 truncate font-mono text-xs text-[#8A8A93]">
        {timezone}
      </p>
    </div>
  );
}

function UserFooterSkeleton() {
  return (
    <div className="mb-2.5 space-y-1.5 px-2.5" aria-hidden="true">
      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="h-3 w-36" />
      <Skeleton className="h-3 w-24" />
    </div>
  );
}

async function AuthenticatedTimezoneSync() {
  const { timezone } = await requirePageAuth();
  return <TimezoneSync currentTimezone={timezone} />;
}

export default function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <AuthenticatedTimezoneSync />
      </Suspense>
      <AppShell
        userFooter={
          <Suspense fallback={<UserFooterSkeleton />}>
            <AuthenticatedUserFooter />
          </Suspense>
        }
      >
        {children}
      </AppShell>
    </>
  );
}
