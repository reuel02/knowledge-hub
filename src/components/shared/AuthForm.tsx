"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Terminal } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export interface AuthFormProps {
  mode: "login" | "signup";
  supabaseConfigured: boolean;
}

export function AuthForm({ mode, supabaseConfigured }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!supabaseConfigured) {
    return (
      <div className="rounded-lg border border-[#252525] bg-[#101010] p-6">
        <div className="flex items-start gap-3">
          <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <div>
            <h1 className="text-sm font-semibold text-[#F5F5F5]">
              Supabase configuration required
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A3A3A3]">
              Set{" "}
              <code className="rounded bg-[#161616] px-1 py-0.5 font-mono text-[#F5F5F5]">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="rounded bg-[#161616] px-1 py-0.5 font-mono text-[#F5F5F5]">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              in <code className="font-mono text-[#F5F5F5]">.env.local</code>, then
              apply the SQL migrations in{" "}
              <code className="font-mono text-[#F5F5F5]">supabase/migrations/</code>.
            </p>
            <p className="mt-3 text-xs text-[#737373]">
              See <code className="font-mono text-[#A3A3A3]">.env.example</code> and{" "}
              <code className="font-mono text-[#A3A3A3]">README.md</code> for full
              instructions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (mode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const detectedTimezone = (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        } catch {
          return "UTC";
        }
      })();

      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        const safeNext = nextPath.startsWith("/") ? nextPath : "/dashboard";
        router.push(safeNext);
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || undefined,
              timezone: detectedTimezone,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (data.session) {
          router.push("/dashboard");
          router.refresh();
        } else {
          setNotice(
            "Account created. Check your inbox to confirm your email address, then sign in.",
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#252525] bg-[#101010] p-6">
      <div className="mb-5">
        <h1 className="text-lg font-semibold tracking-tight text-[#F5F5F5]">
          {mode === "login" ? "Sign in" : "Create account"}
        </h1>
        <p className="mt-1 text-xs text-[#A3A3A3]">
          {mode === "login"
            ? "Access your personal study workspace."
            : "Start organizing your flashcards, tasks, goals, and notes."}
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2.5 text-xs text-[#EF4444]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-md border border-[#22C55E]/40 bg-[#22C55E]/10 px-3 py-2.5 text-xs text-[#22C55E]"
        >
          {notice}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "signup" ? (
          <Input
            label="Full name (optional)"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your name"
            autoComplete="name"
          />
        ) : null}

        <Input
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <Input
          label="Password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={loading}
          className="w-full"
        >
          {mode === "login" ? "Sign in" : "Create account"}
        </Button>
      </form>

      <div className="mt-5 border-t border-[#252525] pt-4 text-center text-xs text-[#A3A3A3]">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="font-medium text-[#FFFFFF] underline-offset-4 hover:underline"
            >
              Sign up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-[#FFFFFF] underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
