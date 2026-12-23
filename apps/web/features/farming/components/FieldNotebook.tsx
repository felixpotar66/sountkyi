import type { ReactNode } from "react";

export function FieldNotebook({ children }: { children: ReactNode }) {
  return (
    <div className="field-notebook">
      <div className="notebook-workspace">{children}</div>
    </div>
  );
}
