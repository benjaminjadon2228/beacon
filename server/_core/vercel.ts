import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { registerBeaconRoutes } from "../services/beacon/routes";
import { appRouter } from "../routers";
import { createContext } from "./context";

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

let initialized = false;
async function ensureInit() {
  if (initialized) return;
  initialized = true;
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  await registerBeaconRoutes(app, { skipScheduler: true });
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
}

export default async function handler(req: any, res: any) {
  await ensureInit();
  return app(req, res);
}
