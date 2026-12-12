import { readFileSync, existsSync } from "fs";
import path from "path";
import { generateCompletion, generateStructuredJSON } from "./beacon/llmClient";

const GUIDANCE_PATH = path.resolve(process.cwd(), "server", "data", "guidance.md");

function loadCompactGuidance(): string {
  if (!existsSync(GUIDANCE_PATH)) {
    return "Score hackathon projects on Innovation (25%), Technical Execution (25%), Impact (25%), and Completeness/Pitch (25%).";
  }
  try {
    return readFileSync(GUIDANCE_PATH, "utf-8").slice(0, 2000);
  } catch {
    return "Score hackathon projects on Innovation, Technical Execution, Impact, and Completeness.";
  }
}

export async function judgeProject(
  description: string,
  githubUrl?: string,
  skillLevel: string = "Intermediate"
) {
  if (!description || !description.trim()) {
    throw new Error("Project description is required.");
  }

  const guidance = loadCompactGuidance();
  const system = `You are Beacon's AI Hackathon Judge. Evaluate the project concisely using this rubric:\n${guidance}\n\nRespond with ONLY JSON: {"score": number (0-100), "strengths": string[], "improvements": string[], "recommendedTracks": string[], "summary": string}`;
  const user = `Skill Level: ${skillLevel}\nGitHub: ${githubUrl || "Not provided"}\nProject:\n${description.slice(0, 2500)}`;

  try {
    return await generateStructuredJSON<{
      score: number;
      strengths: string[];
      improvements: string[];
      recommendedTracks: string[];
      summary: string;
    }>({ system, user, maxTokens: 700 });
  } catch {
    const { text } = await generateCompletion({
      system: "You are Beacon's AI Hackathon Judge. Give a concise score (0-100), 2 strengths, and 2 improvements.",
      user,
      maxTokens: 500,
    });
    return { score: 75, strengths: [], improvements: [], recommendedTracks: [], summary: text };
  }
}

export async function judgeProjectChat(
  messages: Array<{ role: string; content: string }>,
  skillLevel: string = "Intermediate"
) {
  const last = messages[messages.length - 1]?.content || "";
  const { text } = await generateCompletion({
    system: `You are Beacon's AI Hackathon Mentor. Tailor advice to a ${skillLevel} builder. Be concise and actionable.`,
    user: last,
    maxTokens: 600,
  });
  return [{ type: "content_block_delta", delta: { type: "text_delta", text } }];
}

export async function extractHackathonDetails(text: string) {
  return generateStructuredJSON<Record<string, unknown>>({
    system: "Extract hackathon title, org, date, mode, place, tags as JSON.",
    user: text.slice(0, 3000),
    maxTokens: 400,
  });
}

export async function classifyDifficulty(title: string, tags: string[] = []) {
  const { text } = await generateCompletion({
    system: 'Reply with only one word: "Beginner", "Intermediate", or "Advanced".',
    user: `Title: ${title}\nTags: ${tags.join(", ")}`,
    maxTokens: 20,
  });
  return /beginner/i.test(text) ? "Beginner" : /advanced/i.test(text) ? "Advanced" : "Intermediate";
}
