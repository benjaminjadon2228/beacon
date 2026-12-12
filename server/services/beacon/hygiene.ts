import type { HackathonItem } from "./store";

const BOILERPLATE_PATTERNS = [
  /\bsee listing\b/gi,
  /\bview listing\b/gi,
  /\bread more\b/gi,
  /\bclick here\b/gi,
  /\blearn more\b/gi,
  /\bsign up now\b/gi,
  /\bregister here\b/gi,
  /\b(twilio|devpost|devfolio|unstop|mlh|linkedin|instagram)\s+online\b/gi,
];

const THROWBACK_RE = /\b(throwback|tbt|recap|memories|last year|highlights from|aftermovie)\b/i;
const HACKATHON_CONTEXT_RE = /\b(hackathon|buildathon|ideathon|register|registration|deadline|submit|prize|tracks)\b/i;
const DATE_MENTION_RE =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:\s*[-–—]\s*\d{1,2})?(?:,?\s*\d{4})?|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;

export function scrubText(input?: string): string {
  if (!input) return "";
  let out = input;
  for (const pat of BOILERPLATE_PATTERNS) {
    out = out.replace(pat, " ");
  }
  return out.replace(/\s+/g, " ").trim();
}

export function parseEventEndDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const cleaned = scrubText(dateStr);
  if (!cleaned || /^(upcoming|rolling|tbd|ongoing)$/i.test(cleaned)) return null;

  // Handle ranges like "Sep 12 - 14, 2026" or "Dec 10-15, 2026" -> take end day
  const rangeMatch = cleaned.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\s*[-–—]\s*(\d{1,2})(?:,?\s*(\d{4}))?/i
  );
  if (rangeMatch) {
    const year = rangeMatch[3] || String(new Date().getFullYear());
    const d = new Date(`${rangeMatch[1]} ${rangeMatch[2]}, ${year} 23:59:59`);
    if (!isNaN(d.getTime())) return d;
  }

  const direct = new Date(cleaned);
  if (!isNaN(direct.getTime())) {
    direct.setHours(23, 59, 59, 999);
    return direct;
  }

  return null;
}

export function isInstagramUrl(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).hostname.toLowerCase().includes("instagram.com");
  } catch {
    return url.toLowerCase().includes("instagram.com");
  }
}

export function isHackathonEligible(
  item: HackathonItem & { publishedAt?: string; endDate?: string; deadline?: string; description?: string },
  now = new Date()
): boolean {
  // 1. Condition #1: Never track or keep already-ended hackathons
  const end =
    parseEventEndDate(item.endDate) ||
    parseEventEndDate(item.deadline) ||
    parseEventEndDate(item.date);

  if (end && end.getTime() < now.getTime()) {
    return false;
  }

  // 2. Optional 30-day (or custom) horizon sanity check via MAX_EVENT_HORIZON_DAYS
  const maxDays = Number(process.env.MAX_EVENT_HORIZON_DAYS || "0");
  if (maxDays > 0 && end) {
    const horizonMs = maxDays * 24 * 60 * 60 * 1000;
    if (end.getTime() - now.getTime() > horizonMs) {
      return false;
    }
  }

  // 3. Post Age > 7 Days mandatory date verification
  const refDateStr = item.publishedAt || item.addedAt;
  if (refDateStr) {
    const refTime = new Date(refDateStr).getTime();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    if (!isNaN(refTime) && now.getTime() - refTime > sevenDaysMs && !end) {
      return false;
    }
  }

  // 4. Strict Instagram Hackathon Filtering
  if (isInstagramUrl(item.url)) {
    const combined = `${item.title || ""} ${item.description || ""} ${item.date || ""} ${(item.tags || []).join(" ")}`;
    if (THROWBACK_RE.test(combined)) return false;
    if (!HACKATHON_CONTEXT_RE.test(combined)) return false;
    if (!end && !DATE_MENTION_RE.test(combined)) return false;
  }

  return true;
}

export function sanitizeHackathonItem<T extends HackathonItem>(item: T): T {
  const cleanTitle = scrubText(item.title) || "Hackathon";
  const cleanOrg = scrubText(item.org) || "Organizer";
  const cleanDate = scrubText(item.date) || "Upcoming";
  const cleanPlace = scrubText(item.place) || (item.mode === "Online" ? "Online" : "");
  const cleanTags = (item.tags || [])
    .map((t) => scrubText(t))
    .filter((t) => t.length > 0 && t.length <= 28)
    .slice(0, 4);

  return {
    ...item,
    title: cleanTitle,
    org: cleanOrg,
    date: cleanDate,
    place: cleanPlace,
    tags: cleanTags,
  };
}
