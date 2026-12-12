import { AlertTriangle, RefreshCw, ServerCrash } from "lucide-react";

interface MaintenancePageProps {
  failedService: "tavily" | "llm" | "both" | null;
  reason: string | null;
  onRetry: () => void;
  retrying?: boolean;
}

export function MaintenancePage({
  failedService,
  reason,
  onRetry,
  retrying = false,
}: MaintenancePageProps) {
  const serviceLabel =
    failedService === "both"
      ? "Search (Tavily) & Free LLM (Groq / Gemini / OpenRouter) Pipelines"
      : failedService === "tavily"
      ? "Search & Discovery Pipeline (Tavily API)"
      : failedService === "llm"
      ? "Free LLM Pipeline (Groq / Gemini / OpenRouter)"
      : "Core Backend Pipeline";

  return (
    <div className="min-h-screen bg-[#090B10] text-[#F3F5F8] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-xl border border-red-500/25 bg-[#11151F] p-8 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-5 mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/30 text-red-400">
              <ServerCrash className="h-5 w-5" />
            </div>
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-red-400">
                HTTP 500 · Service Paused
              </span>
              <h1 className="text-xl font-semibold tracking-tight text-[#F3F5F8]">
                Internal Maintenance
              </h1>
            </div>
          </div>
          <span className="font-mono text-3xl font-bold text-red-400/90">500</span>
        </div>

        <div className="space-y-4 text-sm text-[#8B95A7]">
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3.5 flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium text-[#F3F5F8]">{serviceLabel}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#8B95A7]">
                {reason ||
                  "One or more required upstream API key pools are currently exhausted, invalid, or unavailable."}
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed">
            Beacon automatically pauses discovery and AI operations when upstream credits or keys
            are cut off to prevent partial or corrupted listings.
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between pt-4 border-t border-white/10">
          <span className="font-mono text-xs text-[#8B95A7]">beacon://status/500</span>
          <button
            onClick={onRetry}
            disabled={retrying}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F3F5F8] px-4 py-2 text-xs font-semibold text-[#090B10] hover:bg-white/90 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
            {retrying ? "Checking..." : "Check Status / Retry"}
          </button>
        </div>
      </div>
    </div>
  );
}
