"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { Button } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }
      setDone(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create account. Check Supabase setup."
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
      <div className="w-full max-w-[400px] rounded-2xl border border-border-subtle bg-white p-7 shadow-elevated">
        {done ? (
          <div className="text-center py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-navy">
              Check your email
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
              We sent a confirmation link to <strong className="text-navy">{email}</strong>.
              Confirm your email, then sign in to create your agency workspace.
            </p>
            <Link href="/login" className="mt-5 inline-block w-full">
              <Button size="lg" className="w-full">Go to Sign In</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-navy">
              Create your account
            </h1>
            <p className="mt-1 text-[13px] text-slate-500">
              Launch an isolated workspace for your agency or studio.
            </p>

            <div className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="fullName" className="block text-xs font-semibold text-slate-600">
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
                />
              </div>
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
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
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
              Create Account
            </Button>

            <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
              <Link href="/login" className="font-semibold text-royal hover:underline">
                Already have an account?
              </Link>
              <Link href="/input" className="hover:text-navy">
                Manual Analyzer →
              </Link>
            </div>
          </form>
        )}
      </div>
      <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
        <Lock className="h-3 w-3 text-teal-600" />
        Zero data sharing between organizations
      </p>
    </div>
  );
}
