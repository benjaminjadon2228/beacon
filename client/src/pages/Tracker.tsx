import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  Bookmark,
  ExternalLink,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { MaintenancePage } from "@/components/MaintenancePage";
import { ProceduralBeacon } from "@/components/ProceduralBeacon";
import { SpotlightCard } from "@/components/SpotlightCard";
import { normalizeCity } from "@/lib/locationNormalizer";

interface HackathonItem {
  id: string;
  title: string;
  org: string;
  source: string;
  url: string;
  date?: string;
  mode?: string;
  place?: string;
  tags?: string[];
  difficulty?: string;
  addedAt?: string;
}

interface HealthState {
  status: number;
  maintenance: boolean;
  failedService: "tavily" | "llm" | "both" | null;
  reason: string | null;
  lastSyncAt?: string | null;
  total?: number;
}

export default function Home({ onNavigateToJudge: _onNavigateToJudge }: { onNavigateToJudge?: () => void } = {}) {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [items, setItems] = useState<HackathonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [mode, setMode] = useState("all");
  const [city, setCity] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("beacon:bookmarks") || "[]");
    } catch {
      return [];
    }
  });

  // Modals
  const [showSubmit, setShowSubmit] = useState(false);
  const [submitUrl, setSubmitUrl] = useState("");
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showJudge, setShowJudge] = useState(false);
  const [judgeDesc, setJudgeDesc] = useState("");
  const [judgeGithub, setJudgeGithub] = useState("");
  const [judgeLevel, setJudgeLevel] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [judgeResult, setJudgeResult] = useState<any>(null);
  const [judging, setJudging] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const hRes = await fetch("/api/health");
      const hData: HealthState = await hRes.json();
      setHealth(hData);
      if (hRes.status === 500 || hData.maintenance) {
        setLoading(false);
        return;
      }
      const res = await fetch("/api/hackathons");
      const data = await res.json();
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setHealth({
        status: 500,
        maintenance: true,
        failedService: "both",
        reason: "Unable to reach Beacon backend server.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function toggleBookmark(id: string) {
    setBookmarks((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem("beacon:bookmarks", JSON.stringify(next));
      return next;
    });
  }

  async function handleRefresh() {
    setSyncing(true);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      if (res.status === 500) {
        await loadAll();
        return;
      }
      await loadAll();
    } finally {
      setSyncing(false);
    }
  }

  async function handleSubmitUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!submitUrl.trim()) return;
    setSubmitting(true);
    setSubmitStatus(null);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: submitUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitStatus(data.error || "Failed to extract hackathon.");
      } else {
        setSubmitUrl("");
        setShowSubmit(false);
        await loadAll();
      }
    } catch {
      setSubmitStatus("Network error while submitting.");
    } finally {
      setSubmitting(false);
    }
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

  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const m = (item.mode || "").toLowerCase();
      if (m === "offline" || m === "hybrid") {
        const c = normalizeCity(item.place, item.title);
        counts.set(c, (counts.get(c) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (source !== "all" && item.source !== source) return false;
      if (mode !== "all" && (item.mode || "").toLowerCase() !== mode.toLowerCase()) return false;
      if ((mode === "Offline" || mode === "Hybrid") && city !== "all") {
        if (normalizeCity(item.place, item.title) !== city) return false;
      }
      if (difficulty !== "all" && (item.difficulty || "").toLowerCase() !== difficulty.toLowerCase()) return false;
      if (onlyBookmarked && !bookmarks.includes(item.id)) return false;
      if (q) {
        const hay = `${item.title} ${item.org} ${(item.tags || []).join(" ")} ${item.place || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, source, mode, city, difficulty, onlyBookmarked, bookmarks, search]);

  if (health?.maintenance) {
    return (
      <MaintenancePage
        failedService={health.failedService}
        reason={health.reason}
        onRetry={loadAll}
        retrying={loading}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#090B10] text-[#F3F5F8] selection:bg-emerald-500/30">
      {/* Command Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090B10]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
              <ProceduralBeacon active={!health?.maintenance} />
              <div>
                <div className="flex items-center gap-2">
                  <img
                    src="/beacon-radar-wordmark.png"
                    alt="Beacon"
                    className="h-4 w-auto object-contain"
                  />
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-400">
                    {items.length} tracked
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#8B95A7]">
                  {health?.lastSyncAt
                    ? `Synced ${new Date(health.lastSyncAt).toLocaleTimeString()}`
                    : "6h auto-discovery"}
                </p>
              </div>
            </Link>
            <nav className="hidden sm:flex items-center gap-1 ml-4 border-l border-white/10 pl-4">
              <Link href="/" className="px-2.5 py-1 rounded-md text-xs text-[#8B95A7] hover:text-[#F3F5F8] transition-colors">
                Home
              </Link>
              <Link href="/tracker" className="px-2.5 py-1 rounded-md text-xs font-medium bg-white/10 text-[#F3F5F8]">
                Tracker
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowJudge(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#11151F] px-3 py-1.5 text-xs font-medium text-[#F3F5F8] hover:bg-[#161B28] transition-colors cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              AI Judge
            </button>
            <button
              onClick={() => setShowSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#11151F] px-3 py-1.5 text-xs font-medium text-[#F3F5F8] hover:bg-[#161B28] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Submit URL
            </button>
            <button
              onClick={handleRefresh}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F3F5F8] px-3 py-1.5 text-xs font-semibold text-[#090B10] hover:bg-white/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing" : "Sync Now"}
            </button>
          </div>
        </div>
      </header>

      {/* Filter & Search Bar */}
      <section className="border-b border-white/10 bg-[#0D1017]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B95A7]" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hackathons, tags, organizers... (press /)"
              className="w-full rounded-lg border border-white/10 bg-[#11151F] py-1.5 pl-9 pr-3 text-xs text-[#F3F5F8] placeholder:text-[#8B95A7] focus:border-emerald-500/50 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {["all", "devpost", "tavily", "rss", "community"].map((s) => (
              <button
                key={s}
                onClick={() => setSource(s)}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] uppercase transition-colors cursor-pointer ${source === s
                  ? "bg-[#F3F5F8] text-[#090B10] font-semibold"
                  : "border border-white/10 bg-[#11151F] text-[#8B95A7] hover:text-[#F3F5F8]"
                  }`}
              >
                {s}
              </button>
            ))}

            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setCity("all");
              }}
              className="rounded-md border border-white/10 bg-[#11151F] px-2.5 py-1 font-mono text-[11px] text-[#8B95A7] focus:outline-none"
            >
              <option value="all">Mode: All</option>
              <option value="Online">Online</option>
              <option value="Offline">Offline</option>
              <option value="Hybrid">Hybrid</option>
            </select>

            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-md border border-white/10 bg-[#11151F] px-2.5 py-1 font-mono text-[11px] text-[#8B95A7] focus:outline-none"
            >
              <option value="all">Level: All</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <button
              onClick={() => setOnlyBookmarked((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${onlyBookmarked
                ? "bg-amber-500/20 border border-amber-500/40 text-amber-300"
                : "border border-white/10 bg-[#11151F] text-[#8B95A7] hover:text-[#F3F5F8]"
                }`}
            >
              <Bookmark className="h-3 w-3" />
              Saved ({bookmarks.length})
            </button>
          </div>
        </div>

        {(mode === "Offline" || mode === "Hybrid") && cityCounts.length > 0 && (
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 border-t border-white/5 px-4 py-2.5 sm:px-6">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8B95A7]">
              <MapPin className="h-3 w-3 text-emerald-400" />
              City:
            </span>
            <button
              onClick={() => setCity("all")}
              className={`rounded-md px-2.5 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${city === "all"
                ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                : "border border-white/10 bg-[#11151F] text-[#8B95A7] hover:text-[#F3F5F8]"
                }`}
            >
              All Cities
            </button>
            {cityCounts.map(([c, count]) => (
              <button
                key={c}
                onClick={() => setCity(c)}
                className={`rounded-md px-2.5 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${city === c
                  ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                  : "border border-white/10 bg-[#11151F] text-[#8B95A7] hover:text-[#F3F5F8]"
                  }`}
              >
                {c} ({count})
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Main Grid */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-44 rounded-xl border border-white/10 bg-[#11151F] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#11151F] p-12 text-center">
            <p className="text-sm font-medium text-[#F3F5F8]">No hackathons match your filters.</p>
            <p className="mt-1 text-xs text-[#8B95A7]">
              Try clearing search/filters or click Sync Now to fetch fresh listings.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((h) => {
              const saved = bookmarks.includes(h.id);
              return (
                <SpotlightCard
                  key={h.id}
                  theme="dark"
                  spotlightColor="#93C5FD"
                  intensity={0.15}
                  spotlightSize={240}
                  softness={0.7}
                  borderGlow={0.6}
                  proximity={80}
                  smoothing={0.3}
                  style={
                    {
                      "--spotlight-card-surface": "#0F1219",
                      "--spotlight-card-border": "rgba(255, 255, 255, 0.1)",
                    } as React.CSSProperties
                  }
                  className="p-5"
                >
                  <article className="flex h-full flex-col justify-between bg-transparent">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                        {h.source} · {h.mode || "Online"}
                      </span>
                      <span className="font-mono text-[11px] text-amber-400">
                        {h.date || "Upcoming"}
                      </span>
                    </div>

                    <h2 className="mt-2 text-sm font-semibold leading-snug text-[#F3F5F8] line-clamp-2">
                      {h.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#8B95A7] truncate">
                      {h.org} {h.place ? `· ${h.place}` : ""}
                    </p>

                    {h.tags && h.tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {h.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-white/10 bg-[#090B10] px-1.5 py-0.5 font-mono text-[10px] text-[#8B95A7]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <button
                      onClick={() => toggleBookmark(h.id)}
                      className={`inline-flex items-center gap-1 font-mono text-[11px] cursor-pointer ${saved ? "text-amber-400" : "text-[#8B95A7] hover:text-[#F3F5F8]"
                        }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-amber-400" : ""}`} />
                      {saved ? "Tracked" : "Track"}
                    </button>

                    <a
                      href={h.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-[#F3F5F8] hover:bg-white/20 transition-colors"
                    >
                      Register
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  </article>
                </SpotlightCard>
              );
            })}
          </div>
        )}
      </main>

      {/* Submit URL Modal */}
      {showSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#11151F] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">Submit Hackathon URL</h3>
              <button onClick={() => setShowSubmit(false)} className="text-[#8B95A7] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitUrl} className="space-y-3">
              <input
                type="url"
                required
                value={submitUrl}
                onChange={(e) => setSubmitUrl(e.target.value)}
                placeholder="https://devfolio.co/... or LinkedIn/Unstop link"
                className="w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-xs text-[#F3F5F8] focus:border-emerald-500/50 focus:outline-none"
              />
              {submitStatus && <p className="text-xs text-red-400">{submitStatus}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmit(false)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#8B95A7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#F3F5F8] px-3 py-1.5 text-xs font-semibold text-[#090B10] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Extracting..." : "Extract & Add"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
