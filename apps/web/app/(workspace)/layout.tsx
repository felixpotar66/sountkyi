import { ScopeProvider } from "@/features/national/Scope";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers/Providers";
import { AppShell } from "@/components/shell/AppShell";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <ScopeProvider><AppShell>{children}</AppShell></ScopeProvider>
    </Providers>
  );
}
