import { generateStructuredJSON } from "./llmClient";

const SYSTEM_SINGLE = `You extract hackathon/buildathon listing data from a web page's text.
Respond with ONLY a single JSON object, no prose, no markdown fences, matching:
{
  "isHackathon": boolean,
  "title": string,
  "description": string,
  "org": string,
  "date": string,
  "mode": "Online" | "Offline" | "Hybrid",
  "place": string,
  "tags": string[],
  "difficulty": "Beginner" | "Intermediate" | "Advanced"
}`;

const SYSTEM_BATCH = `You extract hackathon/buildathon listings from a JSON array of search results.
Respond with ONLY a JSON array of the same length and order, each item matching:
{
  "url": string,
  "isHackathon": boolean,
  "title": string,
  "org": string,
  "date": string,
  "mode": "Online" | "Offline" | "Hybrid",
  "place": string,
  "tags": string[],
  "difficulty": "Beginner" | "Intermediate" | "Advanced"
}`;

export interface ExtractedHackathon {
  isHackathon: boolean;
  title?: string;
  description?: string;
  org?: string;
  date?: string;
  mode?: string;
  place?: string;
  tags?: string[];
  difficulty?: string;
}

function heuristicFallback(url: string, hint: { title?: string; snippet?: string }): ExtractedHackathon {
  const text = `${hint.title || ""} ${hint.snippet || ""} ${url}`.toLowerCase();
  const isHackathon = /hackathon|buildathon|ideathon|devpost|devfolio|unstop|mlh/.test(text);
  const mode = /in-person|offline|venue/.test(text)
    ? "Offline"
    : /hybrid/.test(text)
    ? "Hybrid"
    : "Online";
  const difficulty = /beginner|first-timer|student|campus/.test(text)
    ? "Beginner"
    : /advanced|research|protocol|security/.test(text)
    ? "Advanced"
    : "Intermediate";

  return {
    isHackathon,
    title: hint.title || "Hackathon Listing",
    description: hint.snippet || "",
    org: new URL(url).hostname.replace(/^www\./, ""),
    date: "See listing",
    mode,
    place: mode === "Online" ? "Online" : "See listing",
    tags: ["Hackathon"],
    difficulty,
  };
}

export async function extractHackathonFromUrl(
  url: string,
  hint: { title?: string; snippet?: string } = {}
): Promise<ExtractedHackathon> {
  let pageText = "";
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" },
      signal: AbortSignal.timeout(15000),
    });
    const html = await res.text();
    pageText = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .slice(0, 5000);
  } catch (err: any) {
    console.warn("[aiExtract] page fetch failed, using hint only:", err?.message || err);
  }

  const user = `URL: ${url}\nHint title: ${hint.title || "(none)"}\nHint snippet: ${hint.snippet || "(none)"}\nPage text:\n${pageText || "(unavailable)"}`;

  try {
    return await generateStructuredJSON<ExtractedHackathon>({
      system: SYSTEM_SINGLE,
      user,
      maxTokens: 400,
    });
  } catch (err: any) {
    console.warn("[aiExtract] LLM failed, using deterministic fallback:", err?.message || err);
    return heuristicFallback(url, hint);
  }
}

export async function extractHackathonsBatch(
  candidates: Array<{ url: string; title?: string; content?: string }>
): Promise<Array<ExtractedHackathon & { url: string }>> {
  const results: Array<ExtractedHackathon & { url: string }> = [];
  const BATCH_SIZE = 6;

  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const chunk = candidates.slice(i, i + BATCH_SIZE);
    const compact = chunk.map((c) => ({
      url: c.url,
      title: c.title || "",
      snippet: (c.content || "").slice(0, 400),
    }));

    try {
      const parsed = await generateStructuredJSON<Array<ExtractedHackathon & { url: string }>>({
        system: SYSTEM_BATCH,
        user: JSON.stringify(compact),
        maxTokens: 1500,
      });
      if (Array.isArray(parsed) && parsed.length > 0) {
        results.push(...parsed);
        continue;
      }
    } catch (err: any) {
      console.warn("[aiExtract] batch LLM failed, using deterministic fallback:", err?.message || err);
    }

    for (const c of chunk) {
      results.push({ url: c.url, ...heuristicFallback(c.url, { title: c.title, snippet: c.content }) });
    }
  }

  return results;
}
