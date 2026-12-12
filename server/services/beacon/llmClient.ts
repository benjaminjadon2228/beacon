import { getGroqPool, getGeminiPool, getOpenRouterPool } from "./keyManager";

export interface LLMCompletionOptions {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
}

async function callGroq(
  apiKey: string,
  model: string,
  opts: LLMCompletionOptions
): Promise<{ ok: true; text: string } | { ok: false; status?: number; message: string }> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens ?? 800,
        temperature: opts.temperature ?? 0.2,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data: any = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true, text };
  } catch (err: any) {
    return { ok: false, message: err?.message || "Groq request failed" };
  }
}

async function callGemini(
  apiKey: string,
  opts: LLMCompletionOptions
): Promise<{ ok: true; text: string } | { ok: false; status?: number; message: string }> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [{ text: opts.user }] }],
        generationConfig: {
          maxOutputTokens: opts.maxTokens ?? 800,
          temperature: opts.temperature ?? 0.2,
        },
      }),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    return { ok: true, text };
  } catch (err: any) {
    return { ok: false, message: err?.message || "Gemini request failed" };
  }
}

async function callOpenRouter(
  apiKey: string,
  opts: LLMCompletionOptions
): Promise<{ ok: true; text: string } | { ok: false; status?: number; message: string }> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://beacon.local",
        "X-Title": "Beacon Hackathon Tracker",
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: "openrouter/free",
        max_tokens: opts.maxTokens ?? 800,
        temperature: opts.temperature ?? 0.2,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data: any = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true, text };
  } catch (err: any) {
    return { ok: false, message: err?.message || "OpenRouter request failed" };
  }
}

export async function generateCompletion(opts: LLMCompletionOptions): Promise<{
  text: string;
  provider: "groq" | "gemini" | "openrouter";
}> {
  // Tier 1: Groq (llama-3.1-8b-instant -> qwen/qwen3-32b)
  const groqPool = getGroqPool();
  const groqKey = groqPool.getNextKey();
  if (groqKey) {
    let res = await callGroq(groqKey, "llama-3.1-8b-instant", opts);
    if (!res.ok && res.status === 429) {
      res = await callGroq(groqKey, "qwen/qwen3-32b", opts);
    }
    if (res.ok && res.text) {
      groqPool.reportSuccess(groqKey);
      return { text: res.text, provider: "groq" };
    }
    groqPool.reportFailure(groqKey, { status: res.ok ? undefined : res.status, message: res.ok ? "Empty response" : res.message });
  }

  // Tier 2: Google Gemini (gemini-3.5-flash-lite)
  const geminiPool = getGeminiPool();
  const geminiKey = geminiPool.getNextKey();
  if (geminiKey) {
    const res = await callGemini(geminiKey, opts);
    if (res.ok && res.text) {
      geminiPool.reportSuccess(geminiKey);
      return { text: res.text, provider: "gemini" };
    }
    geminiPool.reportFailure(geminiKey, { status: res.ok ? undefined : res.status, message: res.ok ? "Empty response" : res.message });
  }

  // Tier 3: OpenRouter (openrouter/free)
  const orPool = getOpenRouterPool();
  const orKey = orPool.getNextKey();
  if (orKey) {
    const res = await callOpenRouter(orKey, opts);
    if (res.ok && res.text) {
      orPool.reportSuccess(orKey);
      return { text: res.text, provider: "openrouter" };
    }
    orPool.reportFailure(orKey, { status: res.ok ? undefined : res.status, message: res.ok ? "Empty response" : res.message });
  }

  throw new Error("All free LLM providers (Groq, Gemini, OpenRouter) failed or are in cooldown.");
}

export async function generateStructuredJSON<T>(opts: LLMCompletionOptions): Promise<T> {
  const { text } = await generateCompletion(opts);
  const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
  return JSON.parse(cleaned) as T;
}
