import "server-only";
import { addSpend, geminiAllowed } from "@/lib/server/spend";
import { premiumNow } from "@/lib/server/premium";
import { charge } from "@/lib/server/meter";
import { choice } from "@/lib/server/choices";

/*
  One interface for the writing model, so the provider can be swapped with an env var:
    LLM_PROVIDER=sarvam (default)  uses SARVAM_API_KEY, model sarvam-105b
    LLM_PROVIDER=claude            uses ANTHROPIC_API_KEY, model from CLAUDE_MODEL (default claude-haiku-5-5)
    LLM_PROVIDER=gemini            uses GEMINI_API_KEY, model from GEMINI_MODEL (default gemini-3.8-flash)
  With no LLM_PROVIDER set, Gemini is used whenever GEMINI_API_KEY exists, else Sarvam.
  If Gemini fails, the request falls back to Sarvam so writing never stops.
*/

export type LlmResult = { text: string; model: string; tokensIn: number; tokensOut: number; costUsd: number };
/** "plan": turning a script into scenes and shots (a faster, cheaper model does this well) */
type Message = { system: string; user: string; maxTokens: number; task?: "write" | "plan"; model?: string; purpose?: "writing" | "planning" | "premium" };

const INR_PER_USD = 88;

async function sarvam({ system, user, maxTokens }: Message): Promise<LlmResult> {
  const model = process.env.SARVAM_CHAT_MODEL || "sarvam-105b";
  const base = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.7,
    max_tokens: maxTokens,
  };
  const send = (body: object) =>
    fetch("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
  let res = await send({ ...base, reasoning_effort: "low", response_format: { type: "json_object" } });
  if (res.status === 400) {
    // Some models reject the optional JSON mode or reasoning setting; the prompt asks for JSON anyway
    console.warn("Sarvam rejected optional params, retrying plainly:", (await res.text()).slice(0, 300));
    res = await send(base);
  }
  if (!res.ok) throw new Error(`Sarvam chat failed: ${res.status} ${(await res.text()).slice(0, 800)}`);
  const data = (await res.json()) as {
    choices: { message: { content?: string; reasoning_content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const tokensIn = data.usage?.prompt_tokens ?? 0;
  const tokensOut = data.usage?.completion_tokens ?? 0;
  // Sarvam 105B rate card: Rs 29.28 in / Rs 73.2 out per million tokens
  const costInr = (tokensIn * 29.28 + tokensOut * 73.2) / 1e6;
  const msg = data.choices[0]?.message;
  charge(costInr / INR_PER_USD, "writing");
  return { text: msg?.content?.trim() ? msg.content : msg?.reasoning_content ?? "", model, tokensIn, tokensOut, costUsd: costInr / INR_PER_USD };
}

async function claude({ system, user, maxTokens, task, model: msg_model }: Message): Promise<LlmResult> {
  // Switched off on the owner's request: Rupantar writes with Gemini, then Sarvam, never Claude
  if (CLAUDE_OFF) throw new Error("Claude is switched off");
  // Writing the week uses CLAUDE_MODEL; planning video scenes uses CLAUDE_PLAN_MODEL (Sonnet by default)
  const model = msg_model ?? (task === "plan" ? process.env.CLAUDE_PLAN_MODEL || "claude-sonnet-5-5" : process.env.CLAUDE_MODEL || "claude-haiku-5-5");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
    cache: "no-store",
    signal: AbortSignal.timeout(Math.min(170_000, 40_000 + maxTokens * 10)),
  });
  if (!res.ok) throw new Error(`Claude failed: ${res.status} ${(await res.text()).slice(0, 800)}`);
  const data = (await res.json()) as { content: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  const tokensIn = data.usage?.input_tokens ?? 0;
  const tokensOut = data.usage?.output_tokens ?? 0;
  // Rates per million tokens (USD); update when switching models
  const rates: Record<string, [number, number]> = { "claude-haiku-5-5": [0.1, 0.5], "claude-sonnet-5-5": [2, 10], "claude-opus-5-5": [4, 20] };
  const [rin, rout] = rates[model] ?? [2, 10];
  console.log("llm", model, tokensIn, "in", tokensOut, "out", `$${((tokensIn * rin + tokensOut * rout) / 1e6).toFixed(4)}`);
  charge((tokensIn * rin + tokensOut * rout) / 1e6, "writing");
  return { text: data.content.filter((c) => c.type === "text").map((c) => c.text).join(""), model, tokensIn, tokensOut, costUsd: (tokensIn * rin + tokensOut * rout) / 1e6 };
}

// When Google says the model is busy, skip Gemini for a few minutes instead of waiting on it every call
let busyUntil = 0;

async function gemini(msg: Message): Promise<LlmResult> {
  // Premium users: Gemini Pro first. Everyone: the newest Flash, then the previous one if it's overloaded
  const flash = [process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.7-flash"];
  const models = premiumNow() ? [process.env.GEMINI_PREMIUM_MODEL || "gemini-3.1-pro-preview", "gemini-3-pro-preview", ...flash] : flash;
  let last: unknown;
  for (const model of models) {
    try {
      return await slot(async () => {
        // Busy for a moment: wait what Google asks (up to 25 s, twice) on the same model before moving on
        for (let attempt = 0; ; attempt++) {
          try {
            return await geminiOnce(model, msg);
          } catch (e) {
            const w = e instanceof Busy && !e.daily ? (e.waitSec ?? 4 * (attempt + 1)) : null;
            if (w === null || w > 25 || attempt >= 2) throw e;
            await new Promise((r) => setTimeout(r, w * 1000 + 300));
          }
        }
      });
    } catch (e) {
      last = e;
      const timedOut = e instanceof Error && e.name === "TimeoutError";
      if (!(e instanceof Busy) && !timedOut && !(e instanceof Missing)) throw e;
      console.warn(`${model} ${timedOut ? "timed out" : e instanceof Missing ? "not available" : "busy"}, trying the next model`);
    }
  }
  busyUntil = Date.now() + 3 * 60_000;
  throw last;
}

class Busy extends Error {
  constructor(message: string, readonly waitSec: number | null = null, readonly daily = false) {
    super(message);
  }
}

// A few Gemini requests at a time: many at once (a week's writing runs parts in parallel) trip the per-minute limit
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
class Missing extends Error {} // model name not available to this key

async function geminiOnce(model: string, { system, user, maxTokens }: Message): Promise<LlmResult> {
  const send = (json: boolean) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      // Long replies take time (Pro writing a whole week can need two minutes or more)
      signal: AbortSignal.timeout(Math.min(model.includes("pro") ? 170_000 : 120_000, 40_000 + maxTokens * (model.includes("pro") ? 12 : 8))),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: maxTokens + 4000, // room for its thinking as well as the answer
          thinkingConfig: { thinkingLevel: model.includes("pro") ? "medium" : "low" },
          ...(json ? { responseMimeType: "application/json" } : {}),
        },
      }),
      cache: "no-store",
    });
  let res = await send(true);
  if (res.status === 400) {
    console.warn("Gemini rejected JSON mode, retrying plainly:", (await res.text()).slice(0, 300));
    res = await send(false);
  }
  if (res.status === 404) throw new Missing(`Gemini ${model} not available`);
  if (res.status === 503 || res.status === 429 || res.status === 500) {
    // Google says why and how long to wait (e.g. "retryDelay": "17s"); a daily quota can't be waited out
    const body = await res.text().catch(() => "");
    const wait = Number(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1] ?? "");
    const daily = /PerDay|per day|daily/i.test(body);
    console.warn(`Gemini ${model} ${res.status}${daily ? " (daily limit)" : ""}: ${body.replace(/\s+/g, " ").slice(0, 300)}`);
    throw new Busy(`Gemini ${model} busy: ${res.status}`, Number.isFinite(wait) ? wait : null, daily);
  }
  if (!res.ok) throw new Error(`Gemini failed: ${res.status} ${(await res.text()).slice(0, 800)}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  if (!text.trim()) throw new Error("Gemini returned no text");
  const tokensIn = data.usageMetadata?.promptTokenCount ?? 0;
  const tokensOut = (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);
  // Gemini 3.8 Flash introductory rate (to 31 Dec 2026): $0.75 in / $3.75 out per million tokens
  const pro = model.includes("pro");
  // Flash introductory $0.75/$3.75; Pro $2/$12 per million tokens
  const costUsd = pro ? (tokensIn * 2 + tokensOut * 12) / 1e6 : (tokensIn * 0.75 + tokensOut * 3.75) / 1e6;
  await addSpend(costUsd, "writing");
  console.log("llm", model, tokensIn, "in", tokensOut, "out", `$${costUsd.toFixed(4)}`);
  return { text, model, tokensIn, tokensOut, costUsd };
}

/**
 * FreeLLMAPI (github.com/tashfeenahmed/freellmapi): the creator's own server pooling free tiers of many providers
 * behind one OpenAI-style address, moving on when one is busy. Off until FREELLMAPI_URL and FREELLMAPI_KEY are set.
 */
const freeReady = () => Boolean(process.env.FREELLMAPI_URL && process.env.FREELLMAPI_KEY);

async function freellm({ system, user, maxTokens }: Message): Promise<LlmResult> {
  const base = process.env.FREELLMAPI_URL!.replace(/\/+$/, "").replace(/\/v1$/, "");
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.FREELLMAPI_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(Math.min(150_000, 40_000 + maxTokens * 10)),
    body: JSON.stringify({
      model: process.env.FREELLMAPI_MODEL || "auto",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: maxTokens,
      temperature: 0.7,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`FreeLLMAPI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { model?: string; choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = (data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  if (!text.trim()) throw new Error("FreeLLMAPI returned no text");
  const model = `free:${data.model ?? "?"}`;
  console.log("llm", model, data.usage?.prompt_tokens ?? 0, "in", data.usage?.completion_tokens ?? 0, "out", "$0 (free tier)");
  return { text, model, tokensIn: data.usage?.prompt_tokens ?? 0, tokensOut: data.usage?.completion_tokens ?? 0, costUsd: 0 };
}

/**
 * The owner wants every text step written only by FreeLLMAPI's free pool: no Gemini, no Sarvam. On while the pool is set
 * up; set FREE_ONLY=false in Vercel to go back to Gemini first. A failed try is repeated (the pool moves to another model
 * each time) and, if all fail, the step reports it rather than quietly paying for another service.
 */
const freeOnly = () => freeReady() && process.env.FREE_ONLY !== "false";

async function onlyFree(msg: Message): Promise<LlmResult> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await freellm(msg);
    } catch (e) {
      last = e;
      console.error(`FreeLLMAPI try ${i + 1} of 3 failed:`, e);
      if (i < 2) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw last instanceof Error ? last : new Error("FreeLLMAPI failed");
}

/** FreeLLMAPI when it's set up, else Sarvam: the step after Gemini */
async function freeThenSarvam(msg: Message): Promise<LlmResult> {
  if (freeReady()) {
    try {
      return await freellm(msg);
    } catch (e) {
      console.error("FreeLLMAPI failed, using Sarvam:", e);
    }
  }
  return sarvam(msg);
}

/** The owner asked that Claude write nothing: no scripts, plans or scenes. Flip to false to allow it again. */
const CLAUDE_OFF = true;

/**
 * The service chosen in Settings for this step runs first; if it fails, the usual chain takes over so a video never
 * stops. "auto" keeps the server's default behaviour.
 */
async function chosen(msg: Message): Promise<LlmResult | null> {
  const step = msg.purpose ?? (msg.task === "plan" ? "planning" : "writing");
  const c = await choice(step).catch(() => "auto");
  if (c === "auto") return null;
  try {
    if (!CLAUDE_OFF && c === "claude-haiku" && process.env.ANTHROPIC_API_KEY) return await claude({ ...msg, model: "claude-haiku-5-5" });
    if (!CLAUDE_OFF && c === "claude-sonnet" && process.env.ANTHROPIC_API_KEY) return await claude({ ...msg, model: "claude-sonnet-5-5" });
    if (c === "gemini-flash" && process.env.GEMINI_API_KEY && (await geminiAllowed("text"))) return await gemini(msg);
    if (c === "sarvam") return await sarvam(msg);
    if (c === "freellmapi" && freeReady()) return await freellm(msg);
  } catch (e) {
    console.error(`${c} (chosen for ${step}) failed, using the usual chain:`, e);
  }
  return null;
}

export async function complete(msg: Message): Promise<LlmResult> {
  if (freeOnly()) return onlyFree(msg);
  const picked = await chosen(msg);
  if (picked) return picked;
  return completeDefault(msg);
}

async function completeDefault(msg: Message): Promise<LlmResult> {
  let provider = process.env.LLM_PROVIDER || (process.env.GEMINI_API_KEY ? "gemini" : "sarvam");
  if (provider === "claude" && CLAUDE_OFF) provider = process.env.GEMINI_API_KEY ? "gemini" : "sarvam";
  if (provider === "claude") {
    try {
      return await claude(msg);
    } catch (e) {
      // Claude unavailable: Gemini Flash, then Sarvam, so writing never stops
      console.error("Claude failed, falling back:", e);
      if (process.env.GEMINI_API_KEY && (await geminiAllowed("text"))) {
        try {
          return await gemini(msg);
        } catch (g) {
          console.error("Gemini failed too, moving on:", g);
        }
      }
      return freeThenSarvam(msg);
    }
  }
  // Gemini, then FreeLLMAPI's free pool (when set up), then Sarvam, so writing never stops
  if (provider === "gemini" && (Date.now() > busyUntil || premiumNow()) && (await geminiAllowed("text"))) {
    try {
      return await gemini(msg);
    } catch (e) {
      console.error("Gemini failed, moving on:", e);
    }
  }
  return freeThenSarvam(msg);
}

/** The planning writer: the service chosen for planning, else Claude when allowed, else Gemini then Sarvam */
export async function completeWithClaude(msg: Message): Promise<LlmResult> {
  if (freeOnly()) return onlyFree(msg);
  const picked = await chosen({ ...msg, purpose: msg.purpose ?? "planning" });
  if (picked) return picked;
  if (!CLAUDE_OFF && process.env.ANTHROPIC_API_KEY) {
    try {
      return await claude({ ...msg, task: "plan" });
    } catch (e) {
      console.error("Claude failed, using the usual writer:", e);
    }
  }
  return completeDefault(msg);
}

/** Pulls the first JSON object out of a model reply (some models wrap it in prose or fences). */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}
