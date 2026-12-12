import { fetchDevpost } from "./devpost";
import { hasUrl, normalizeUrl, type HackathonItem } from "./store";

const DEFAULT_RSS_FEEDS = [
  "https://www.reddit.com/r/hackathons/.rss",
];

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseRssOrAtom(xml: string, feedUrl: string): HackathonItem[] {
  const items: HackathonItem[] = [];
  const entryRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null && items.length < 10) {
    const block = match[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch =
      block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i) ||
      block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);

    const title = titleMatch ? decodeXml(titleMatch[1]) : "";
    const rawLink = linkMatch ? decodeXml(linkMatch[1]) : "";
    if (!title || !rawLink || !/^https?:\/\//.test(rawLink)) continue;

    const norm = normalizeUrl(rawLink);
    if (hasUrl(norm)) continue;

    items.push({
      id: `rss-${Buffer.from(norm).toString("base64").slice(0, 16)}`,
      title,
      org: new URL(feedUrl).hostname.replace(/^www\./, ""),
      source: "rss",
      url: norm,
      date: "Upcoming",
      mode: "Online",
      place: "Online",
      tags: ["Community", "RSS"],
      difficulty: "Intermediate",
      addedAt: new Date().toISOString(),
    });
  }

  return items;
}

export async function fetchDirectAndRssFeeds(): Promise<HackathonItem[]> {
  const customFeeds = (process.env.HACKATHON_RSS_URLS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const feeds = Array.from(new Set([...DEFAULT_RSS_FEEDS, ...customFeeds]));

  const [devpostItems, ...rssBatches] = await Promise.all([
    fetchDevpost().catch((e) => {
      console.error("[directFeeds] devpost failed:", e?.message || e);
      return [] as HackathonItem[];
    }),
    ...feeds.map(async (feedUrl) => {
      try {
        const res = await fetch(feedUrl, {
          headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) return [];
        const text = await res.text();
        return parseRssOrAtom(text, feedUrl);
      } catch (err: any) {
        console.warn("[directFeeds] RSS fetch failed:", feedUrl, err?.message || err);
        return [];
      }
    }),
  ]);

  const dedupedDevpost = devpostItems.filter((item) => !hasUrl(item.url));
  return [...dedupedDevpost, ...rssBatches.flat()];
}
