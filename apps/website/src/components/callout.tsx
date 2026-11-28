import { AlertCircle, AlertTriangle, CheckCircle2, Info, Lightbulb } from "lucide-react";
import type { ReactNode } from "react";

export type CalloutType = "info" | "warn" | "warning" | "error" | "success" | "idea";

export type CalloutProps = {
  title?: ReactNode;
  type?: CalloutType;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
};

function getTone(type: CalloutType): "info" | "warn" | "error" | "success" {
  if (type === "warn" || type === "warning") return "warn";
  if (type === "error") return "error";
  if (type === "success") return "success";
  return "info";
}

function DefaultIcon({ type }: { type: CalloutType }) {
  switch (type) {
    case "warn":
    case "warning": {
      return <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />;
    }
    case "error": {
      return <AlertCircle className="size-4 shrink-0" aria-hidden="true" />;
    }
    case "success": {
      return <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />;
    }
    case "idea": {
      return <Lightbulb className="size-4 shrink-0" aria-hidden="true" />;
    }
    default: {
      return <Info className="size-4 shrink-0" aria-hidden="true" />;
    }
  }
}

export function Callout({ title, type = "info", icon, children, className = "" }: CalloutProps) {
  const tone = getTone(type);
  const resolvedIcon = icon ?? <DefaultIcon type={type} />;

  return (
    <aside className={`pk-callout not-prose ${className}`} data-tone={tone}>
      {title ? (
        <>
          <div className="pk-callout-header">
            <span className="pk-callout-icon">{resolvedIcon}</span>
            <span className="pk-callout-title">{title}</span>
          </div>
          <div className="pk-callout-content">{children}</div>
        </>
      ) : (
        <div className="pk-callout-inline">
          <span className="pk-callout-icon">{resolvedIcon}</span>
          <div className="pk-callout-content">{children}</div>
        </div>
      )}
    </aside>
  );
}
