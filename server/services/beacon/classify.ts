import { generateStructuredJSON } from "./llmClient";
import type { HackathonItem } from "./store";

const SYSTEM = `Classify each hackathon's typical participant skill level as exactly one of
"Beginner", "Intermediate", or "Advanced" — based only on its title, tags, and organizer.
Respond with ONLY a JSON array, same order and length as the input, like:
[{"id":"...","difficulty":"Beginner"}]`;

function heuristicDifficulty(item: HackathonItem): string {
  const text = `${item.title} ${(item.tags || []).join(" ")} ${item.org}`.toLowerCase();
  if (/beginner|first-timer|student|campus|no experience/.test(text)) return "Beginner";
  if (/advanced|research|protocol|systems|security|invite-only/.test(text)) return "Advanced";
  return "Intermediate";
}

export async function classifyDifficulty(items: HackathonItem[]): Promise<HackathonItem[]> {
  const todo = items.filter((i) => !i.difficulty);
  if (todo.length === 0) return items;

  try {
    const compact = todo.slice(0, 20).map((i) => ({
      id: i.id,
      title: i.title,
      tags: i.tags,
      org: i.org,
    }));
    const parsed = await generateStructuredJSON<Array<{ id: string; difficulty: string }>>({
      system: SYSTEM,
      user: JSON.stringify(compact),
      maxTokens: 1000,
    });
    const byId = new Map(parsed.map((r) => [r.id, r.difficulty]));
    return items.map((i) => ({
      ...i,
      difficulty: i.difficulty || byId.get(i.id) || heuristicDifficulty(i),
    }));
  } catch (err: any) {
    console.warn("[classify] LLM failed, using heuristic fallback:", err?.message || err);
    return items.map((i) => ({ ...i, difficulty: i.difficulty || heuristicDifficulty(i) }));
  }
}
