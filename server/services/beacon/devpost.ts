import type { HackathonItem } from "./store";

const ENDPOINT = "https://devpost.com/api/hackathons";

function guessMode(location?: string): string {
  if (!location) return "Online";
  if (/online/i.test(location)) return "Online";
  return "Hybrid";
}

export async function fetchDevpost({ pages = 2, status = "open" } = {}): Promise<HackathonItem[]> {
  const results: HackathonItem[] = [];
  for (let page = 1; page <= pages; page++) {
    const url = `${ENDPOINT}?status[]=${status}&order_by=recently-added&page=${page}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" },
      });
      if (!res.ok) break;
      const data: any = await res.json();
      const list = data?.hackathons ?? [];
      if (list.length === 0) break;

      for (const h of list) {
        results.push({
          id: `devpost-${h.id}`,
          title: h.title,
          org: h.organization_name || "Devpost",
          source: "devpost",
          url: h.url,
          date: h.submission_period_dates || "Upcoming",
          mode: guessMode(h.displayed_location?.location),
          place: h.displayed_location?.location || "Online",
          tags: (h.themes || []).map((t: any) => t.name).slice(0, 4),
          addedAt: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      console.error("[devpost] fetch failed:", err?.message || err);
      break;
    }
  }
  return results;
}
