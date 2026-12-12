import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { isHackathonEligible, sanitizeHackathonItem } from "./hygiene";

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), "server", "data");
const DATA_DIR = process.env.VERCEL ? "/tmp/beacon-data" : BUNDLED_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, "hackathons.json");

export interface HackathonItem {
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
  isHackathon?: boolean;
}

let cache: HackathonItem[] = [];

function normalizeKey(item: HackathonItem): string {
  return `${item.title}`.trim().toLowerCase().replace(/\s+/g, " ") + "|" + item.source;
}

export function normalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hostname = u.hostname.toLowerCase();
    const stripParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref"];
    for (const p of stripParams) u.searchParams.delete(p);
    u.hash = "";
    let out = u.toString();
    if (out.endsWith("/") && u.pathname !== "/") {
      out = out.slice(0, -1);
    }
    return out;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function hasUrl(rawUrl: string): boolean {
  const target = normalizeUrl(rawUrl);
  return cache.some((item) => item.url && normalizeUrl(item.url) === target);
}

export async function loadStore(): Promise<HackathonItem[]> {
  await mkdir(DATA_DIR, { recursive: true });
  const seedFile = path.join(BUNDLED_DATA_DIR, "hackathons.json");
  const sourceFile = existsSync(DB_FILE) ? DB_FILE : existsSync(seedFile) ? seedFile : null;
  if (sourceFile) {
    try {
      const raw = await readFile(sourceFile, "utf-8");
      const parsed: HackathonItem[] = JSON.parse(raw);
      cache = parsed.map(sanitizeHackathonItem).filter((item) => isHackathonEligible(item));
      if (cache.length !== parsed.length || sourceFile !== DB_FILE) {
        await persist();
      }
    } catch {
      cache = [];
    }
  }
  return cache;
}

async function persist(): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DB_FILE, JSON.stringify(cache, null, 2), "utf-8");
}

/** Merge new items in, de-duping by title+source. Newer data wins. */
export async function upsertMany(items: HackathonItem[]): Promise<HackathonItem[]> {
  const byKey = new Map(cache.map((i) => [normalizeKey(i), i]));
  for (const rawItem of items) {
    const clean = sanitizeHackathonItem(rawItem);
    if (!isHackathonEligible(clean)) continue;
    byKey.set(normalizeKey(clean), { ...byKey.get(normalizeKey(clean)), ...clean });
  }
  cache = Array.from(byKey.values())
    .filter((item) => isHackathonEligible(item))
    .sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
  await persist();
  return cache;
}

export async function upsertOne(item: HackathonItem): Promise<HackathonItem[]> {
  return upsertMany([item]);
}

export function getAll({
  source,
  mode,
  difficulty,
}: { source?: string; mode?: string; difficulty?: string } = {}): HackathonItem[] {
  const active = cache.filter((item) => isHackathonEligible(item));
  if (active.length !== cache.length) {
    cache = active;
    persist().catch(() => {});
  }
  return active.filter(
    (h) =>
      (!source || source === "all" || h.source === source) &&
      (!mode || mode === "all" || h.mode === mode) &&
      (!difficulty || difficulty === "all" || h.difficulty === difficulty)
  );
}

export function stats() {
  return {
    total: cache.length,
    bySource: cache.reduce<Record<string, number>>((acc, h) => {
      acc[h.source] = (acc[h.source] || 0) + 1;
      return acc;
    }, {}),
  };
}
