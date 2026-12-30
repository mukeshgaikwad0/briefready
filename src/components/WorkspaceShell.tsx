"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Database,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { Button, Modal } from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badge?: boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Workspace",
    items: [
      { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/app/inbox", label: "Requests Inbox", icon: Inbox },
      { href: "/app/projects", label: "Projects", icon: Briefcase },
      { href: "/app/clients", label: "Clients", icon: Users },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/app/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/app/activity", label: "Activity Timeline", icon: Activity },
      { href: "/app/notifications", label: "Notifications", icon: Bell, badge: true },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/app/team", label: "Team & Roles", icon: Shield },
      { href: "/app/settings/integrations", label: "Integrations", icon: Plug },
      { href: "/app/settings/security", label: "Security & Retention", icon: ShieldCheck },
    ],
  },
];

function orgInitials(name?: string): string {
  if (!name) return "BR";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    configured,
    loading,
    authenticated,
    user,
    organizations,
    activeOrg,
    unreadNotifications,
    setActiveOrgId,
    createOrg,
    refreshWorkspace,
  } = useWorkspace();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [newOrgOpen, setNewOrgOpen] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [orgError, setOrgError] = useState<string | null>(null);
  const [creatingOrg, setCreatingOrg] = useState(false);

  const handleSignOut = async () => {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      await refreshWorkspace();
      router.push("/login");
    } catch {
      router.push("/login");
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgError(null);
    setCreatingOrg(true);
    const res = await createOrg(orgName, orgSlug);
    setCreatingOrg(false);
    if (!res.ok) {
      setOrgError(res.error || "Could not create organization.");
      return;
    }
    setOrgName("");
    setOrgSlug("");
    setNewOrgOpen(false);
  };

  if (!configured) {
    return (
      <div className="min-h-screen bg-canvas bg-grid-subtle flex flex-col">
        <header className="border-b border-border-subtle bg-white/95 backdrop-blur px-6 h-[60px] flex items-center justify-between">
          <BrandMark />
          <Link href="/input">
            <Button size="sm" iconLeft={<Sparkles className="h-3.5 w-3.5 text-teal-400" />}>
              Open Manual Analyzer
            </Button>
          </Link>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-2xl border border-border-subtle bg-white p-8 shadow-elevated">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-royal">
              <Database className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-navy">
              Connect Supabase to activate your Agency Workspace
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              The Agency Workspace runs on real multi-tenant PostgreSQL records protected by
              Row Level Security. Add your public Supabase settings to{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-navy">
                .env.local
              </code>{" "}
              and push the migrations under{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-navy">
                supabase/migrations/
              </code>
              .
            </p>
            <div className="mt-5 rounded-xl bg-navy-950 p-4 text-xs font-mono text-teal-300 leading-relaxed">
              <div>NEXT_PUBLIC_SUPABASE_URL=...</div>
              <div>NEXT_PUBLIC_SUPABASE_ANON_KEY=...</div>
              <div className="text-slate-400"># Server credentials configured in .env.local</div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/input">
                <Button size="md">Use Manual Analyzer (No Setup)</Button>
              </Link>
              <Link href="/">
                <Button variant="secondary" size="md">Back to Landing</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-sm text-slate-500 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-royal" />
        Loading Agency Workspace...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-canvas bg-grid-subtle flex flex-col">
        <header className="border-b border-border-subtle bg-white/95 backdrop-blur px-6 h-[60px] flex items-center justify-between">
          <BrandMark />
          <Link href="/input" className="text-xs font-semibold text-royal hover:underline">
            Continue to Manual Analyzer →
          </Link>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-white p-8 text-center shadow-elevated">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-navy">Sign in required</h1>
            <p className="mt-2 text-sm text-slate-500">
              Sign in to access your organization&apos;s multi-tenant workspace.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link href="/login">
                <Button size="lg" className="w-full">Sign In</Button>
              </Link>
              <Link href="/signup">
                <Button variant="secondary" size="lg" className="w-full">Create Account</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (organizations.length === 0) {
    return (
      <div className="min-h-screen bg-canvas bg-grid-subtle flex items-center justify-center p-6">
        <form
          onSubmit={handleCreateOrg}
          className="w-full max-w-md rounded-2xl border border-border-subtle bg-white p-7 shadow-elevated"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-teal-400">
            <Building2 className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-navy">
            Create your agency workspace
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            You&apos;ll start as <strong className="text-navy">Owner</strong> with isolated PostgreSQL tenant storage.
          </p>
          <div className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Agency Name</label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => {
                  const v = e.target.value;
                  setOrgName(v);
                  setOrgSlug(
                    v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 48)
                  );
                }}
                placeholder="e.g., Northstar Digital Studio"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm text-navy focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Workspace Slug</label>
              <input
                type="text"
                required
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                placeholder="northstar-studio"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-canvas/50 px-3.5 py-2.5 text-sm font-mono text-navy focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
              />
            </div>
            {orgError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                {orgError}
              </p>
            )}
          </div>
          <Button type="submit" size="lg" loading={creatingOrg} className="mt-5 w-full">
            Create Organization
          </Button>
        </form>
      </div>
    );
  }

  const SidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-navy text-white">
      {/* Brand + Collapse Toggle */}
      <div
        className={`flex h-[60px] items-center border-b border-white/[0.08] ${
          isCompact ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        <BrandMark dark compact={isCompact} />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
        {!isCompact && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {isCompact && (
        <div className="hidden lg:flex justify-center border-b border-white/[0.08] py-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Org switcher */}
      <div className={`border-b border-white/[0.08] ${isCompact ? "p-2 flex justify-center" : "p-3"}`}>
        {isCompact ? (
          <div
            title={`${activeOrg?.name} (${activeOrg?.role})`}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-teal-300 ring-1 ring-white/10"
          >
            {orgInitials(activeOrg?.name)}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[11px] font-bold text-teal-300">
              {orgInitials(activeOrg?.name)}
            </div>
            <select
              value={activeOrg?.id ?? ""}
              onChange={(e) => setActiveOrgId(e.target.value)}
              aria-label="Select active organization"
              className="min-w-0 flex-1 rounded-lg bg-white/[0.06] px-2 py-1.5 text-xs font-semibold text-white ring-1 ring-white/10 focus:ring-teal-400"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id} className="text-navy">
                  {org.name} ({org.role})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setNewOrgOpen(true)}
              title="New organization"
              aria-label="New organization"
              className="rounded-lg bg-white/[0.06] p-1.5 text-teal-300 ring-1 ring-white/10 transition hover:bg-white/15"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav
        className="pane-scroll flex-1 overflow-y-auto px-2.5 py-3 space-y-5"
        aria-label="Agency navigation"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={isCompact ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center rounded-lg text-[12.5px] font-medium transition-all duration-150 ${
                      isCompact
                        ? "justify-center p-2.5"
                        : "justify-between px-2.5 py-2"
                    } ${
                      active
                        ? "bg-royal/90 text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                        : "text-slate-300 hover:bg-white/[0.07] hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {!isCompact && <span>{item.label}</span>}
                    </span>
                    {!isCompact && item.badge && unreadNotifications > 0 && (
                      <span className="tabular-nums inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-teal-400 px-1.5 text-[10px] font-bold text-navy">
                        {unreadNotifications}
                      </span>
                    )}
                    {isCompact && item.badge && unreadNotifications > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-teal-400" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {/* Quick access */}
        <div className="border-t border-white/[0.08] pt-3 space-y-0.5">
          {!isCompact && (
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              Quick Access
            </p>
          )}
          {activeOrg && (
            <Link
              href={`/request/${activeOrg.slug}`}
              target="_blank"
              title="Public Request Portal"
              className={`flex items-center rounded-lg text-[12.5px] font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-white ${
                isCompact ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
              }`}
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-teal-400" />
              {!isCompact && <span>Public Request Portal</span>}
            </Link>
          )}
          <Link
            href="/input"
            title="Manual Analyzer"
            className={`flex items-center rounded-lg text-[12.5px] font-medium text-teal-300 transition hover:bg-white/[0.07] ${
              isCompact ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            {!isCompact && <span>Manual Analyzer</span>}
          </Link>
        </div>
      </nav>

      {/* User footer */}
      <div className={`border-t border-white/[0.08] ${isCompact ? "p-2 flex justify-center" : "p-3"}`}>
        {isCompact ? (
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-white">
                {user?.email ?? "Authenticated User"}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-teal-400">
                {activeOrg?.role ?? "member"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-[width] duration-200 ${
          collapsed ? "lg:w-[68px]" : "lg:w-[248px]"
        }`}
      >
        {SidebarContent(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[260px] max-w-[82vw]">{SidebarContent(false)}</div>
          <button
            type="button"
            className="flex-1 bg-navy/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close overlay"
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border-subtle bg-white/95 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-navy hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-bold text-navy">
            {activeOrg?.name ?? "BriefReady"}
          </span>
          <Link href="/app/notifications" className="relative p-1.5 text-slate-600">
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-teal-500" />
            )}
          </Link>
        </header>

        <main className="flex-1">{children}</main>
      </div>

      <Modal
        open={newOrgOpen}
        onClose={() => setNewOrgOpen(false)}
        title="New Organization"
        subtitle="Create a separate multi-tenant agency workspace."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateOrg} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Organization Name</label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => {
                setOrgName(e.target.value);
                setOrgSlug(
                  e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
                );
              }}
              placeholder="Acme Digital"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-navy focus:border-royal focus:ring-2 focus:ring-royal/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Portal Slug</label>
            <input
              type="text"
              required
              value={orgSlug}
              onChange={(e) => setOrgSlug(e.target.value)}
              placeholder="acme-digital"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono text-navy focus:border-royal focus:ring-2 focus:ring-royal/15"
            />
          </div>
          {orgError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{orgError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setNewOrgOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={creatingOrg}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
