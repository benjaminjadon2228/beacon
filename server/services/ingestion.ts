import { extractHackathonFromUrl } from "./beacon/aiExtract";

export const SAMPLE_HACKATHONS = [
  {
    id: 1,
    title: "Global AI Agents Hackathon",
    organizer: "Devpost",
    source: "devpost",
    url: "https://devpost.com/hackathons",
    deadline: "Rolling",
    mode: "Online",
    location: "Remote",
    tags: ["AI", "Agents", "LLM"],
    difficulty: "Intermediate",
    approved: true,
  },
];

export async function extractHackathonFromURL(url: string) {
  return extractHackathonFromUrl(url);
}
