"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { Button } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }
      router.push("/app");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Check Supabase configuration."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas bg-grid-subtle flex flex-col items-center justify-center p-4">
      <div className="mb-7">
        <BrandMark />
      </div>
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[400px] rounded-2xl border border-border-subtle bg-white p-7 shadow-elevated"
      >
        <h1 className="text-xl font-bold tracking-[-0.02em] text-navy">
          Sign in to BriefReady
        </h1>
        <p className="mt-1 text-[13px] text-slate-500">
          Access your organization&apos;s multi-tenant workspace and audit trail.
        </p>

        <div className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-slate-600">
              Work Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@agency.com"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-slate-600">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
            />
          </div>
          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {error}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          loading={loading}
          iconRight={<ArrowRight className="h-4 w-4" />}
          className="mt-5 w-full"
        >
          Sign In
        </Button>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
          <Link href="/signup" className="font-semibold text-royal hover:underline">
            Create account
          </Link>
          <Link href="/input" className="hover:text-navy">
            Manual Analyzer →
          </Link>
        </div>
      </form>
      <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
        <Lock className="h-3 w-3 text-teal-600" />
        Protected by Supabase Auth & PostgreSQL Row Level Security
      </p>
    </div>
  );
}
