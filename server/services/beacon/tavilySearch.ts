import { getTavilyPool } from "./keyManager";
import { hasUrl, normalizeUrl, type HackathonItem } from "./store";
import { extractHackathonsBatch } from "./aiExtract";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const QUERIES = [
  "hackathon 2026 registration open",
  "AI buildathon apply online devfolio unstop mlh",
  "global hackathon competition 2026 linkedin",
];

interface TavilyResult {
  title: string;
  url: string;
  content?: string;
}

async function searchTavilyWithFailover(query: string, maxResults = 4): Promise<TavilyResult[]> {
  const pool = getTavilyPool();
  const maxAttempts = Math.max(1, pool.getHealth().total);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const apiKey = pool.getNextKey();
    if (!apiKey) {
      throw new Error("No healthy Tavily API keys available.");
    }

    try {
      const res = await fetch(TAVILY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          api_key: apiKey,
          query,
          search_depth: "advanced",
          max_results: maxResults,
          include_answer: false,
        }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        pool.reportFailure(apiKey, { status: res.status, message: text || `HTTP ${res.status}` });
        continue;
      }

      const data: any = await res.json();
      pool.reportSuccess(apiKey);
      return Array.isArray(data?.results) ? data.results : [];
    } catch (err: any) {
      pool.reportFailure(apiKey, { message: err?.message || "Tavily request failed" });
    }
  }

  return [];
}

export async function runBoundedQueue<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function next(): Promise<void> {
    while (index < items.length) {
      const current = items[index++];
      results.push(await worker(current));
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export async function fetchViaTavily({ maxPerQuery = 4 } = {}): Promise<HackathonItem[]> {
  const seenInRun = new Set<string>();
  const candidates: TavilyResult[] = [];

  for (const q of QUERIES) {
    try {
      const hits = await searchTavilyWithFailover(q, maxPerQuery);
      for (const hit of hits) {
        if (!hit.url) continue;
        const norm = normalizeUrl(hit.url);
        if (seenInRun.has(norm) || hasUrl(norm)) {
          continue; // Deduplicate before AI extraction
        }
        seenInRun.add(norm);
        candidates.push({ ...hit, url: norm });
      }
    } catch (err: any) {
      console.error("[tavily] query failed:", q, err?.message || err);
    }
  }

  if (candidates.length === 0) return [];

  const extractedList = await extractHackathonsBatch(candidates);
  const byUrl = new Map(extractedList.map((e) => [e.url, e]));

  return candidates
    .map((hit) => {
      const extracted = byUrl.get(hit.url);
      if (!extracted?.isHackathon) return null;
      return {
        ...extracted,
        id: `tavily-${Buffer.from(hit.url).toString("base64").slice(0, 16)}`,
        source: "tavily",
        url: hit.url,
        title: extracted.title || hit.title,
        org: extracted.org || "Web Discovery",
        addedAt: new Date().toISOString(),
      } as HackathonItem;
    })
    .filter((x): x is HackathonItem => x !== null);
}
