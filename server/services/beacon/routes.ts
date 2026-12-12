import type { Express, Request, Response, NextFunction } from "express";
import { loadStore, getAll, upsertOne, stats } from "./store";
import { extractHackathonFromUrl } from "./aiExtract";
import { startScheduler, runIngestion, getLastSyncAt } from "./scheduler";
import { getSystemMaintenanceState } from "./keyManager";
import { judgeProject } from "../aiJudge";

function requireHealthyPools(_req: Request, res: Response, next: NextFunction) {
  const state = getSystemMaintenanceState();
  if (state.maintenance) {
    return res.status(500).json({
      status: 500,
      maintenance: true,
      failedService: state.failedService,
      reason: state.reason,
    });
  }
  next();
}

export async function registerBeaconRoutes(
  app: Express,
  opts: { skipScheduler?: boolean } = {}
): Promise<void> {
  await loadStore();

  app.get("/api/health", (_req: Request, res: Response) => {
    const state = getSystemMaintenanceState();
    const payload = {
      status: state.maintenance ? 500 : 200,
      ok: !state.maintenance,
      maintenance: state.maintenance,
      failedService: state.failedService,
      reason: state.reason,
      tavily: state.tavily,
      llm: state.llm,
      lastSyncAt: getLastSyncAt(),
      ...stats(),
    };
    return res.status(state.maintenance ? 500 : 200).json(payload);
  });

  app.get("/api/hackathons", requireHealthyPools, (req: Request, res: Response) => {
    const { source, mode, difficulty } = req.query as Record<string, string | undefined>;
    res.json({ items: getAll({ source, mode, difficulty }) });
  });

  app.post("/api/judge", requireHealthyPools, async (req: Request, res: Response) => {
    const { description, githubUrl, skillLevel } = req.body || {};
    try {
      const review = await judgeProject(description, githubUrl, skillLevel);
      res.json({ ok: true, review });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || "Judge failed" });
    }
  });

  app.post("/api/refresh", requireHealthyPools, async (_req: Request, res: Response) => {
    try {
      const count = await runIngestion();
      res.json({ ok: true, ingested: count, lastSyncAt: getLastSyncAt() });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || "Refresh failed" });
    }
  });

  app.post("/api/submit", requireHealthyPools, async (req: Request, res: Response) => {
    const { url, postedBy } = req.body || {};
    if (!url || !/^https?:\/\//.test(url)) {
      return res.status(400).json({ ok: false, error: "Provide a valid http(s) URL." });
    }
    try {
      const extracted = await extractHackathonFromUrl(url);
      if (!extracted.isHackathon) {
        return res
          .status(422)
          .json({ ok: false, error: "That link doesn't look like a hackathon/buildathon listing." });
      }
      const item = {
        id: `community-${Date.now()}`,
        source: "community",
        url,
        title: extracted.title || "Community Hackathon",
        org: extracted.org || (postedBy ? `Posted by ${postedBy}` : "Community submission"),
        addedAt: new Date().toISOString(),
        ...extracted,
      };
      await upsertOne(item);
      res.json({ ok: true, item });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || "Submit failed" });
    }
  });

  if (!opts.skipScheduler) {
    startScheduler(process.env.REFRESH_CRON || "0 */6 * * *");
  }
}
