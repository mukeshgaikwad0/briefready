"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { WorkspaceOrg } from "@/modules/workspace/types";

interface WorkspaceUser {
  id: string;
  email: string | undefined;
}

interface WorkspaceContextValue {
  configured: boolean;
  loading: boolean;
  authenticated: boolean;
  user: WorkspaceUser | null;
  organizations: WorkspaceOrg[];
  activeOrg: WorkspaceOrg | null;
  unreadNotifications: number;
  error: string | null;
  setActiveOrgId: (orgId: string) => void;
  refreshWorkspace: () => Promise<void>;
  refreshUnreadCount: (orgId?: string) => Promise<void>;
  createOrg: (name: string, slug: string) => Promise<{ ok: boolean; error?: string }>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const ACTIVE_ORG_STORAGE_KEY = "briefready_active_org_id";

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );

  const [loading, setLoading] = useState(configured);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [organizations, setOrganizations] = useState<WorkspaceOrg[]>([]);
  const [activeOrgIdState, setActiveOrgIdState] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const refreshUnreadCount = useCallback(
    async (orgId?: string) => {
      const target = orgId ?? activeOrgIdState;
      if (!configured || !target) return;
      try {
        const res = await fetch(`/api/orgs/${target}/notifications`);
        if (!res.ok) return;
        const json = await res.json();
        if (json.success) {
          setUnreadNotifications(json.data.unread_count ?? 0);
        }
      } catch {
        // ignore transient badge polling error
      }
    },
    [configured, activeOrgIdState]
  );

  const refreshWorkspace = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/orgs");
      if (res.status === 401) {
        setAuthenticated(false);
        setUser(null);
        setOrganizations([]);
        setActiveOrgIdState(null);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Failed to load workspace.");
        return;
      }

      setAuthenticated(true);
      setUser(json.data.user);
      const orgs: WorkspaceOrg[] = json.data.organizations ?? [];
      setOrganizations(orgs);

      const saved =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem(ACTIVE_ORG_STORAGE_KEY)
          : null;
      const chosen =
        orgs.find((o) => o.id === saved)?.id ?? orgs[0]?.id ?? null;
      setActiveOrgIdState(chosen);
      if (chosen) {
        void refreshUnreadCount(chosen);
      }
    } catch {
      setError("Network error while loading agency workspace.");
    } finally {
      setLoading(false);
    }
  }, [configured, refreshUnreadCount]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const setActiveOrgId = useCallback(
    (orgId: string) => {
      setActiveOrgIdState(orgId);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
      }
      void refreshUnreadCount(orgId);
    },
    [refreshUnreadCount]
  );

  const createOrg = useCallback(
    async (name: string, slug: string) => {
      try {
        const res = await fetch("/api/orgs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, slug }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          return {
            ok: false,
            error: json?.error?.message || "Could not create organization.",
          };
        }
        await refreshWorkspace();
        if (json.data?.organizationId) {
          setActiveOrgId(json.data.organizationId);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while creating organization." };
      }
    },
    [refreshWorkspace, setActiveOrgId]
  );

  const activeOrg =
    organizations.find((o) => o.id === activeOrgIdState) ?? null;

  return (
    <WorkspaceContext.Provider
      value={{
        configured,
        loading,
        authenticated,
        user,
        organizations,
        activeOrg,
        unreadNotifications,
        error,
        setActiveOrgId,
        refreshWorkspace,
        refreshUnreadCount,
        createOrg,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
