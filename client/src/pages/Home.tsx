import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  Radar,
  Sparkles,
  X,
} from "lucide-react";
import { MaintenancePage } from "@/components/MaintenancePage";
import { ProceduralBeacon } from "@/components/ProceduralBeacon";

interface HealthState {
  status: number;
  maintenance: boolean;
  failedService: "tavily" | "llm" | "both" | null;
  reason: string | null;
}

export default function Home({
  onNavigateToJudge: _onNavigateToJudge,
}: { onNavigateToJudge?: () => void } = {}) {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<number>(0);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  // AI Judge Modal
  const [showJudge, setShowJudge] = useState(false);
  const [judgeDesc, setJudgeDesc] = useState("");
  const [judgeGithub, setJudgeGithub] = useState("");
  const [judgeLevel, setJudgeLevel] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [judgeResult, setJudgeResult] = useState<any>(null);
  const [judging, setJudging] = useState(false);

  async function checkHealth() {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/health");
      const data: HealthState = await res.json();
      setHealth(data);
    } catch {
      setHealth({
        status: 500,
        maintenance: true,
        failedService: "both",
        reason: "Unable to reach Beacon backend server.",
      });
    } finally {
      setCheckingHealth(false);
    }
  }

  useEffect(() => {
    checkHealth();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const mid = window.innerHeight * 0.45;
      const rows = document.querySelectorAll<HTMLElement>("[data-approach-row]");
      let closestRow = 0;
      let closestRowDist = Infinity;
      rows.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height * 0.4;
        const dist = Math.abs(center - mid);
        if (dist < closestRowDist) {
          closestRowDist = dist;
          closestRow = Number(el.dataset.approachRow || 0);
        }
      });
      setActiveRow(closestRow);

      const steps = document.querySelectorAll<HTMLElement>("[data-approach-step]");
      let closestStep = 0;
      let closestStepDist = Infinity;
      steps.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - mid);
        if (dist < closestStepDist) {
          closestStepDist = dist;
          closestStep = Number(el.dataset.approachStep || 0);
        }
      });
      setActiveStepIndex(closestStep);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function copyEmail(email: string) {
    navigator.clipboard?.writeText(email).catch(() => { });
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2000);
  }

  async function handleJudge(e: React.FormEvent) {
    e.preventDefault();
    if (!judgeDesc.trim()) return;
    setJudging(true);
    setJudgeResult(null);
    try {
      const res = await fetch("/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: judgeDesc,
          githubUrl: judgeGithub || undefined,
          skillLevel: judgeLevel,
        }),
      });
      const data = await res.json();
      setJudgeResult(data.review || data.error || "No response");
    } finally {
      setJudging(false);
    }
  }

  if (health?.maintenance) {
    return (
      <MaintenancePage
        failedService={health.failedService}
        reason={health.reason}
        onRetry={checkHealth}
        retrying={checkingHealth}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#090B10] text-[#F3F5F8] selection:bg-emerald-500/30">
      {/* Shared Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090B10]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <ProceduralBeacon active={!health?.maintenance} />
              <img
                src="/beacon-radar-wordmark.png"
                alt="Beacon"
                className="h-5 w-auto object-contain"
              />
            </Link>
            <nav className="flex items-center gap-1 border-l border-white/10 pl-4">
              <Link href="/" className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-[#F3F5F8]">
                Home
              </Link>
              <Link href="/tracker" className="rounded-md px-2.5 py-1 text-xs text-[#8B95A7] hover:text-[#F3F5F8] transition-colors">
                Tracker
              </Link>
            </nav>
          </div>

          <Link
            href="/tracker"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#F3F5F8] px-3 py-1.5 text-xs font-semibold text-[#090B10] hover:bg-white/90 transition-colors"
          >
            Launch Tracker
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Hero Section with Full-Bleed Background Video */}
      <section className="relative min-h-[78vh] sm:min-h-[82vh] flex items-center overflow-hidden border-b border-white/10">
        <video
          src="/hero-bg.mp4"
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover object-center md:object-right"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090B10] via-[#090B10]/85 to-[#090B10]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-transparent md:hidden" />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-20 sm:px-6">
          <div className="max-w-3xl space-y-7">
            <h1 className="sr-only">Beacon</h1>
            <img
              src="/beacon-radar-wordmark.png"
              alt="Beacon"
              className="h-16 sm:h-24 lg:h-28 max-w-full w-auto object-contain"
            />

            <p className="max-w-2xl font-mono text-sm sm:text-base lg:text-[17px] leading-relaxed tracking-[0.02em] text-[#E6ECF7]">
              Discover and track verified, active hackathons across Devpost, web search, and direct
              community feeds—automatically purged of expired events and noise.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/tracker"
                className="inline-flex items-center gap-2 rounded-lg bg-[#F3F5F8] px-4 py-2 font-mono text-xs sm:text-[13px] font-bold uppercase tracking-[0.12em] text-[#090B10] hover:bg-white transition-colors"
              >
                Launch Tracker
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                onClick={() => setShowJudge(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-[#11151F]/90 px-4 py-2 font-mono text-xs sm:text-[13px] font-semibold uppercase tracking-[0.12em] text-[#F3F5F8] hover:bg-[#161B28] transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Open AI Judge
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Content Below Hero — Unified Matte Graphite Surface */}
      <div className="relative z-20 bg-[#101215] text-[#EEF4FF] border-t border-white/10">
        {/* SECTION 1 — Gold Front "Our Approach" (Enlarged Left / Medium-Small Right + Scroll Highlight/Fade) */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="grid grid-cols-12 items-center border-b border-white/10 pb-5 font-mono text-xs uppercase tracking-[0.2em] text-[#9BB0D3]">
            <div className="col-span-4 font-semibold text-[#EEF4FF]">[B]</div>
            <div className="col-span-8 flex items-center justify-between">
              <span>Our Approach</span>
              <span className="font-semibold text-[#EEF4FF]">Beacon</span>
            </div>
          </div>

          <div className="divide-y divide-white/10">
            {/* Row [01] — Live Hackathon Tracking */}
            <div
              data-approach-row="0"
              className="grid gap-8 py-16 lg:grid-cols-12 lg:gap-12 items-start"
            >
              <div
                className={`lg:col-span-5 space-y-3 transition-opacity duration-300 ${
                  activeRow === 0 ? "opacity-100" : "opacity-35"
                }`}
              >
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-sky-300">
                  [01] · Discovery
                </span>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl leading-[1.08]">
                  Live Hackathon Tracking
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <p
                  data-approach-step="0"
                  className={`text-base sm:text-lg leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 0
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  Beacon discovers, verifies, and tracks live hackathons every six hours across
                  Devpost, web search, and direct RSS feeds.
                </p>
                <p
                  data-approach-step="1"
                  className={`text-xs sm:text-sm leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 1
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  Zero expired noise: ended events are automatically purged, old posts (&gt;7 days)
                  and Instagram listings undergo strict date/tag checks, and offline venues group
                  into clean parent cities with deadline bookmarks and Sync Now.
                </p>
                <div className="pt-2 pl-4">
                  <Link
                    href="/tracker"
                    className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-sky-300 hover:text-white transition-colors"
                  >
                    Explore Live Tracker →
                  </Link>
                </div>
              </div>
            </div>

            {/* Row [02] — AI Project Judge */}
            <div
              data-approach-row="1"
              className="grid gap-8 py-16 lg:grid-cols-12 lg:gap-12 items-start"
            >
              <div
                className={`lg:col-span-5 space-y-3 transition-opacity duration-300 ${
                  activeRow === 1 ? "opacity-100" : "opacity-35"
                }`}
              >
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-sky-300">
                  [02] · Evaluation
                </span>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl leading-[1.08]">
                  AI Project Judge
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <p
                  data-approach-step="2"
                  className={`text-base sm:text-lg leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 2
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  01. Submit Idea &amp; Stack — Paste your project concept, stack, and optional
                  GitHub or target track.
                </p>
                <p
                  data-approach-step="3"
                  className={`text-xs sm:text-sm leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 3
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  02. Rubric-Based Scoring &amp; Refine — Receive innovation, technical feasibility,
                  impact, and track-fit feedback to sharpen your pitch before submitting.
                </p>
                <div className="pt-2 pl-4">
                  <button
                    type="button"
                    onClick={() => setShowJudge(true)}
                    className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-sky-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Open AI Project Judge →
                  </button>
                </div>
              </div>
            </div>

            {/* Row [03] — Submit Hackathon URL */}
            <div
              data-approach-row="2"
              className="grid gap-8 py-16 lg:grid-cols-12 lg:gap-12 items-start"
            >
              <div
                className={`lg:col-span-5 space-y-3 transition-opacity duration-300 ${
                  activeRow === 2 ? "opacity-100" : "opacity-35"
                }`}
              >
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-sky-300">
                  [03] · Community
                </span>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl leading-[1.08]">
                  Submit Hackathon URL
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <p
                  data-approach-step="4"
                  className={`text-base sm:text-lg leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 4
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  Paste URL — Builders and organizers can submit any missing hackathon link directly
                  into Beacon.
                </p>
                <p
                  data-approach-step="5"
                  className={`text-xs sm:text-sm leading-relaxed transition-all duration-300 border-l-2 pl-4 ${
                    activeStepIndex === 5
                      ? "opacity-100 text-white border-sky-400"
                      : "opacity-40 text-[#B8C7E0] border-transparent"
                  }`}
                >
                  Metadata &amp; Date Check — Beacon extracts event details, validates that the
                  deadline has not passed, normalizes city and mode, and publishes it to /tracker.
                </p>
                <div className="pt-2 pl-4">
                  <Link
                    href="/tracker"
                    className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-sky-300 hover:text-white transition-colors"
                  >
                    Submit a Hackathon URL →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 — Eleviq Promo Banner */}
        <section className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-8 px-4 py-16 sm:px-6 md:flex-row">
            <div className="space-y-4 text-center md:text-left">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#9BB0D3]">
                If you want a site like this
              </p>
              <img
                src="/eleviq-logo.png"
                alt="Eleviq"
                className="h-10 w-auto object-contain mx-auto md:mx-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="https://eleviqtech.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#101C36] hover:bg-blue-50 transition-colors"
              >
                Visit Website
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <div className="inline-flex items-center rounded-lg border border-blue-200/20 bg-white/5 p-1">
                <a
                  href="mailto:eleviqtechh@gmail.com"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs text-[#EEF4FF] hover:text-sky-300 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[#9BB0D3]" />
                  eleviqtechh@gmail.com
                </a>
                <button
                  type="button"
                  onClick={() => copyEmail("eleviqtechh@gmail.com")}
                  className="rounded px-2 py-1.5 text-[#9BB0D3] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  title="Copy email"
                >
                  {copiedEmail === "eleviqtechh@gmail.com" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3 — Final Contact Us Footer */}
        <footer className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-16 sm:flex-row sm:items-center sm:px-6">
            <div>
              <h4 className="text-lg font-semibold tracking-tight text-white">Contact Us</h4>
              <p className="mt-1 text-xs text-[#9BB0D3]">
                Questions, feedback, or hackathon partnerships for Beacon? Reach out directly.
              </p>
            </div>

            <div className="inline-flex items-center rounded-lg border border-blue-200/20 bg-white/5 p-1">
              <a
                href="mailto:benjaminjadonm@gmail.com"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs text-[#EEF4FF] hover:text-sky-300 transition-colors"
              >
                <Mail className="h-3.5 w-3.5 text-[#9BB0D3]" />
                benjaminjadonm@gmail.com
              </a>
              <button
                type="button"
                onClick={() => copyEmail("benjaminjadonm@gmail.com")}
                className="rounded px-2 py-1.5 text-[#9BB0D3] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                title="Copy email"
              >
                {copiedEmail === "benjaminjadonm@gmail.com" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* AI Judge Modal */}
      {showJudge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-white/10 bg-[#11151F] p-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                AI Project Judge
              </h3>
              <button onClick={() => setShowJudge(false)} className="text-[#8B95A7] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleJudge} className="space-y-3">
              <textarea
                required
                rows={4}
                value={judgeDesc}
                onChange={(e) => setJudgeDesc(e.target.value)}
                placeholder="Describe your hackathon project idea, stack, and problem solved..."
                className="w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-xs text-[#F3F5F8] focus:border-emerald-500/50 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  value={judgeGithub}
                  onChange={(e) => setJudgeGithub(e.target.value)}
                  placeholder="Optional GitHub URL"
                  className="flex-1 rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-xs text-[#F3F5F8] focus:outline-none"
                />
                <select
                  value={judgeLevel}
                  onChange={(e) => setJudgeLevel(e.target.value as any)}
                  className="rounded-lg border border-white/10 bg-[#090B10] px-2.5 py-2 text-xs text-[#F3F5F8]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={judging}
                className="w-full rounded-lg bg-[#F3F5F8] py-2 text-xs font-semibold text-[#090B10] disabled:opacity-50 cursor-pointer"
              >
                {judging ? "Evaluating..." : "Evaluate Project"}
              </button>
            </form>
            {judgeResult && (
              <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-white/10 bg-[#090B10] p-3 font-mono text-[11px] text-[#8B95A7]">
                {typeof judgeResult === "string" ? judgeResult : JSON.stringify(judgeResult, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
