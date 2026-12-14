import type { ReactNode } from "react";
import JasaDesainWorkspaceShell from "./workspace-shell";
import "./design-typography.css";
import { DesignFeedbackProvider } from "./ui/design-feedback-provider";

export default function JasaDesainLayout({ children }: { children: ReactNode }) {
  return (
    <DesignFeedbackProvider>
      <JasaDesainWorkspaceShell>{children}</JasaDesainWorkspaceShell>
    </DesignFeedbackProvider>
  );
}
