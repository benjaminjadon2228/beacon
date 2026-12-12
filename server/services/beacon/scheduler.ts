import cron from "node-cron";
import { fetchDirectAndRssFeeds } from "./directFeeds";
import { fetchViaTavily } from "./tavilySearch";
import { classifyDifficulty } from "./classify";
import { upsertMany } from "./store";

let activeRun: Promise<number> | null = null;
let lastSyncAt: string | null = null;

export function getLastSyncAt(): string | null {
  return lastSyncAt;
}

export async function runIngestion(): Promise<number> {
  if (activeRun) {
    console.log("[ingest] refresh already in progress, joining active run");
    return activeRun;
  }

  activeRun = (async () => {
    console.log("[ingest] starting 6h refresh:", new Date().toISOString());
    let [direct, tavily] = await Promise.all([
      fetchDirectAndRssFeeds().catch((e) => {
        console.error("[ingest] direct/RSS failed", e);
        return [];
      }),
      fetchViaTavily().catch((e) => {
        console.error("[ingest] tavily failed", e);
        return [];
      }),
    ]);

    direct = await classifyDifficulty(direct);
    const all = [...direct, ...tavily];
    await upsertMany(all);
    lastSyncAt = new Date().toISOString();
    console.log(
      `[ingest] merged ${all.length} new items (direct/RSS: ${direct.length}, tavily: ${tavily.length})`
    );
    return all.length;
  })();

  try {
    return await activeRun;
  } finally {
    activeRun = null;
  }
}

/** Schedule with a cron string, default: every 6 hours ("0 *\/6 * * *"). */
export function startScheduler(cronExpr = "0 */6 * * *"): void {
  runIngestion();
  cron.schedule(cronExpr, runIngestion);
  console.log("[ingest] scheduler active (every 6h):", cronExpr);
}
