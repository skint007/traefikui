import Link from "next/link";
import { FileCode } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status?: string }) {
  const variant =
    status === "enabled"
      ? "success"
      : status === "warning"
        ? "warning"
        : status === "disabled"
          ? "secondary"
          : "destructive";

  return <Badge variant={variant}>{status ?? "unknown"}</Badge>;
}

export function ProviderBadge({
  provider,
  configFile,
}: {
  provider?: string;
  configFile?: string;
}) {
  if (provider === "file" && configFile) {
    return (
      <Link
        href={`/config?file=${encodeURIComponent(configFile)}`}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <FileCode className="h-3 w-3" />
        {configFile}
      </Link>
    );
  }

  return (
    <Badge variant="outline" className="text-xs">
      {provider ?? "unknown"}
    </Badge>
  );
}
