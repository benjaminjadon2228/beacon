export type ServiceName = "tavily" | "groq" | "gemini" | "openrouter";

export type KeyStatus = "healthy" | "cooldown" | "exhausted" | "invalid";

interface KeyEntry {
  key: string;
  masked: string;
  status: KeyStatus;
  cooldownUntil: number;
  lastError?: string;
  failures: number;
}

export interface PoolHealth {
  service: ServiceName;
  total: number;
  healthy: number;
  degraded: number;
  usable: boolean;
  keys: Array<{
    masked: string;
    status: KeyStatus;
    lastError?: string;
    cooldownRemainingSec?: number;
  }>;
}

export function maskKey(key: string): string {
  if (!key || key.length < 10) return "***";
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

export class KeyPool {
  private entries: KeyEntry[] = [];
  private cursor = 0;

  constructor(
    public readonly service: ServiceName,
    rawKeys: string[]
  ) {
    const unique = Array.from(new Set(rawKeys.map((k) => k.trim()).filter(Boolean)));
    this.entries = unique.map((key) => ({
      key,
      masked: maskKey(key),
      status: "healthy",
      cooldownUntil: 0,
      failures: 0,
    }));
  }

  private refreshCooldowns(): void {
    const now = Date.now();
    for (const entry of this.entries) {
      if (entry.status === "cooldown" && entry.cooldownUntil <= now) {
        entry.status = "healthy";
        entry.cooldownUntil = 0;
        entry.failures = 0;
        console.log(`[keyManager:${this.service}] key ${entry.masked} recovered from cooldown`);
      }
    }
  }

  getNextKey(): string | null {
    this.refreshCooldowns();
    if (this.entries.length === 0) return null;

    const total = this.entries.length;
    for (let i = 0; i < total; i++) {
      const idx = (this.cursor + i) % total;
      const entry = this.entries[idx];
      if (entry.status === "healthy") {
        this.cursor = (idx + 1) % total;
        return entry.key;
      }
    }
    return null;
  }

  reportSuccess(key: string): void {
    const entry = this.entries.find((e) => e.key === key);
    if (entry) {
      entry.status = "healthy";
      entry.failures = 0;
      entry.lastError = undefined;
    }
  }

  reportFailure(key: string, err: { status?: number; message?: string }): void {
    const entry = this.entries.find((e) => e.key === key);
    if (!entry) return;

    const status = err.status;
    const msg = (err.message || "").toLowerCase();
    entry.failures += 1;
    entry.lastError = err.message || `HTTP ${status || "error"}`;

    if (status === 401 || status === 403 || msg.includes("invalid api key") || msg.includes("unauthorized")) {
      entry.status = "invalid";
      console.error(`[keyManager:${this.service}] key ${entry.masked} marked INVALID: ${entry.lastError}`);
    } else if (
      status === 402 ||
      msg.includes("quota") ||
      msg.includes("credit") ||
      msg.includes("billing") ||
      msg.includes("exhausted")
    ) {
      entry.status = "exhausted";
      entry.cooldownUntil = Date.now() + 60 * 60 * 1000;
      console.error(`[keyManager:${this.service}] key ${entry.masked} marked EXHAUSTED: ${entry.lastError}`);
    } else if (status === 429 || msg.includes("rate limit")) {
      entry.status = "cooldown";
      entry.cooldownUntil = Date.now() + 3 * 60 * 1000;
      console.warn(`[keyManager:${this.service}] key ${entry.masked} rate-limited (3m cooldown)`);
    } else {
      entry.status = "cooldown";
      entry.cooldownUntil = Date.now() + 2 * 60 * 1000;
      console.warn(`[keyManager:${this.service}] key ${entry.masked} transient failure (2m cooldown): ${entry.lastError}`);
    }
  }

  getHealth(): PoolHealth {
    this.refreshCooldowns();
    const now = Date.now();
    const healthy = this.entries.filter((e) => e.status === "healthy").length;
    return {
      service: this.service,
      total: this.entries.length,
      healthy,
      degraded: this.entries.length - healthy,
      usable: healthy > 0,
      keys: this.entries.map((e) => ({
        masked: e.masked,
        status: e.status,
        lastError: e.lastError,
        cooldownRemainingSec:
          e.status === "cooldown" && e.cooldownUntil > now
            ? Math.ceil((e.cooldownUntil - now) / 1000)
            : undefined,
      })),
    };
  }
}

function parseKeys(primary?: string, fallback?: string): string[] {
  const list = (primary || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length > 0) return list;
  if (fallback?.trim()) return [fallback.trim()];
  return [];
}

let tavilyPool: KeyPool | null = null;
let groqPool: KeyPool | null = null;
let geminiPool: KeyPool | null = null;
let openrouterPool: KeyPool | null = null;

export function getTavilyPool(): KeyPool {
  if (!tavilyPool) tavilyPool = new KeyPool("tavily", parseKeys(process.env.TAVILY_API_KEYS));
  return tavilyPool;
}

export function getGroqPool(): KeyPool {
  if (!groqPool) groqPool = new KeyPool("groq", parseKeys(process.env.GROQ_API_KEYS));
  return groqPool;
}

export function getGeminiPool(): KeyPool {
  if (!geminiPool) geminiPool = new KeyPool("gemini", parseKeys(process.env.GEMINI_API_KEYS));
  return geminiPool;
}

export function getOpenRouterPool(): KeyPool {
  if (!openrouterPool) openrouterPool = new KeyPool("openrouter", parseKeys(process.env.OPENROUTER_API_KEYS));
  return openrouterPool;
}

export function getSystemMaintenanceState(): {
  maintenance: boolean;
  failedService: "tavily" | "llm" | "both" | null;
  reason: string | null;
  tavily: PoolHealth;
  llm: {
    usable: boolean;
    groq: PoolHealth;
    gemini: PoolHealth;
    openrouter: PoolHealth;
  };
} {
  const tavily = getTavilyPool().getHealth();
  const groq = getGroqPool().getHealth();
  const gemini = getGeminiPool().getHealth();
  const openrouter = getOpenRouterPool().getHealth();

  const tavilyDown = !tavily.usable;
  const llmUsable = groq.usable || gemini.usable || openrouter.usable;
  const llmDown = !llmUsable;

  if (!tavilyDown && !llmDown) {
    return {
      maintenance: false,
      failedService: null,
      reason: null,
      tavily,
      llm: { usable: true, groq, gemini, openrouter },
    };
  }

  const failedService = tavilyDown && llmDown ? "both" : tavilyDown ? "tavily" : "llm";
  const reasons: string[] = [];
  if (tavilyDown) {
    reasons.push(
      tavily.total === 0
        ? "Tavily search pool has no configured API keys."
        : "All Tavily search API keys are exhausted, invalid, or in cooldown."
    );
  }
  if (llmDown) {
    reasons.push("All free LLM providers (Groq, Gemini, OpenRouter) are exhausted, invalid, or in cooldown.");
  }

  return {
    maintenance: true,
    failedService,
    reason: reasons.join(" "),
    tavily,
    llm: { usable: llmUsable, groq, gemini, openrouter },
  };
}
