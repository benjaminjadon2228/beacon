import { describe, it, expect } from "vitest";
import Anthropic from "@anthropic-ai/sdk";

describe("Anthropic API Configuration", () => {
  it("should have ANTHROPIC_API_KEY environment variable set", () => {
    expect(process.env.ANTHROPIC_API_KEY).toBeDefined();
    expect(process.env.ANTHROPIC_API_KEY).toBeTruthy();
  });

  it("should have valid API key format", () => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    expect(apiKey).toMatch(/^(sk-ant-|gsk_)/);
  });

  it("should be able to initialize Anthropic client with API key", () => {
    const client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });

    expect(client).toBeDefined();
    expect(client.messages).toBeDefined();
    expect(typeof client.messages.create).toBe("function");
  });
});
