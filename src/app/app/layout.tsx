import React from "react";
import { WorkspaceProvider } from "@/context/WorkspaceContext";
import { WorkspaceShell } from "@/components/WorkspaceShell";

export default function AppWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceProvider>
  );
}
