import { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export function ErrorAlert({
  message,
  onDismiss,
  className,
}: {
  message: string;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <Alert variant="destructive" className={cn("pr-10", className)}>
      <AlertCircle />
      <AlertDescription>{message}</AlertDescription>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="absolute right-3 top-3 rounded-sm px-1 text-destructive hover:bg-destructive/10"
          aria-label="Dismiss"
        >
          ×
        </button>
      )}
    </Alert>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[4px] border-2 border-dashed border-input px-6 py-16 text-center",
        className
      )}
    >
      <div className="mb-4 [&_svg]:size-10 [&_svg]:stroke-[1.4]">
        {icon}
      </div>
      <h3 className="type-wide text-2xl font-extrabold">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
