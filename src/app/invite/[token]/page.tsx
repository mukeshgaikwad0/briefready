"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/AppShell";

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params?.token ?? "";

  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleAccept = async () => {
    setError(null);
    setAccepting(true);
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Unable to accept this invitation.");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/app"), 1200);
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4">
      <div className="mb-6">
        <BrandMark />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xs">
        {done ? (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-teal-600" />
            <h1 className="mt-3 text-xl font-bold text-navy">Welcome to the team!</h1>
            <p className="mt-1 text-sm text-slate-600">Redirecting to your Agency Workspace...</p>
          </>
        ) : (
          <>
            <ShieldCheck className="mx-auto h-10 w-10 text-royal" />
            <h1 className="mt-3 text-xl font-bold text-navy">Join Agency Workspace</h1>
            <p className="mt-2 text-sm text-slate-600">
              Click below to accept your organization invitation. Make sure you are signed in with the invited email address.
            </p>
            {error && (
              <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={accepting}
              onClick={handleAccept}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {accepting && <Loader2 className="h-4 w-4 animate-spin" />}
              Accept Invitation
            </button>
            <div className="mt-4 text-xs text-slate-500">
              Need to sign in first?{" "}
              <Link href="/login" className="font-semibold text-royal hover:underline">
                Sign In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
