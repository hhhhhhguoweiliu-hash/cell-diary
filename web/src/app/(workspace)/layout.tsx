import { AppShell } from "@/components/app-shell";
import { WebAuthGate } from "@/components/web-auth-gate";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <WebAuthGate><AppShell>{children}</AppShell></WebAuthGate>;
}
