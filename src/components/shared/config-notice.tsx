import { AlertTriangle, ExternalLink } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/**
 * Shown wherever an external dependency is not configured, instead of
 * pretending the feature works. Honest dependency reporting is a platform
 * requirement of SYNTRIX.
 */
export function ConfigNotice({
  service,
  children,
}: {
  service: string;
  children?: React.ReactNode;
}) {
  return (
    <Alert variant="warning">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>{service} is not configured</AlertTitle>
      <AlertDescription>
        {children ?? (
          <>
            <p>
              This feature depends on {service}. Add the required credentials to{" "}
              <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">.env.local</code>{" "}
              (see <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">.env.example</code>) and
              restart the server. The interface will connect automatically once configured.
            </p>
          </>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** Inline notice for API responses rendered in the UI. */
export function DependencyNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 text-xs text-slate-500">
      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{text}</span>
    </p>
  );
}
