import Groq from "groq-sdk";
import {
  MODEL_NAME,
  GEMINI_MODEL_NAME,
  SYSTEM_PROMPT,
  TEXT_MODEL_NAME,
  TEXT_FALLBACK_MODEL_NAME,
} from "../constants/books.constants";
import { logger } from "../utils/logger";

export interface VisionInput {
  prompt: string;
  image: string; // base64, no data: prefix
  imageMimeType: string;
  // Defaults to SYSTEM_PROMPT (the /identify-books schema)
  systemPrompt?: string;
}

/** A text-only call, such as genre tagging. */
export interface TextInput {
  prompt: string;
  systemPrompt: string;
}

// What callGroq takes: a photo is optional
type ModelInput = TextInput | VisionInput;

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface VisionResult {
  provider: "groq" | "gemini";
  responseText: string;
  usage: TokenUsage;
}

interface ModelReply {
  responseText: string;
  usage: TokenUsage;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    totalTokenCount?: number;
  };
}

/** Thrown when neither Groq nor Gemini can answer. */
export class ModelsUnavailableError extends Error {
  constructor() {
    super("Models not available");
    this.name = "ModelsUnavailableError";
  }
}

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_NAME}:generateContent`;

// Gemini can hang under load; give up before the app's 60 s timeout.
const GEMINI_TIMEOUT_MS = 30_000;

// Genre tags take about a second; two tries fit inside the app's 30 s wait
const TEXT_TIMEOUT_MS = 12_000;

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GROQ_API_KEY) {
  logger.error("Missing GROQ_API_KEY in .env — refusing to start.");
  process.exit(1);
}

if (!GEMINI_API_KEY) {
  logger.warn("GEMINI_API_KEY not set — no fallback when Groq is rate limited.");
}

// No SDK retries: on a 429 or outage we switch to Gemini instead of waiting.
const groq = new Groq({ apiKey: GROQ_API_KEY, maxRetries: 0 });

// Providers sometimes leave counts out; treat a missing count as 0
function count(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

// Groq errors that Gemini can cover: rate limits, Groq server errors and
// network failures. Anything else (bad request, bad key) is rethrown.
function shouldFallBack(err: unknown) {
  return (
    err instanceof Groq.RateLimitError ||
    err instanceof Groq.InternalServerError ||
    err instanceof Groq.APIConnectionError
  );
}

async function callGroq(
  input: ModelInput,
  model = MODEL_NAME,
): Promise<ModelReply> {
  const { prompt, systemPrompt = SYSTEM_PROMPT } = input;
  const isText = !("image" in input);
  // A stuck text model times out as a connection error, so the next model
  // gets a turn well inside the app's wait
  const requestOptions = isText ? { timeout: TEXT_TIMEOUT_MS } : undefined;
  const completion = await groq.chat.completions.create({
    model,
    // Text calls run on gpt-oss, which thinks before answering; genre tags
    // don't need much of it
    ...(isText && { reasoning_effort: "low" as const }),
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content:
          "image" in input
            ? [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${input.imageMimeType};base64,${input.image}`,
                  },
                },
              ]
            : prompt,
      },
    ],
    response_format: { type: "json_object" },
  }, requestOptions);

  // Groq's limit is per-minute tokens, so log what each scan costs
  const usage = completion.usage;
  logger.info(
    {
      provider: "groq",
      model,
      promptTokens: usage?.prompt_tokens,
      completionTokens: usage?.completion_tokens,
      totalTokens: usage?.total_tokens,
    },
    "Model token usage",
  );

  return {
    responseText: completion.choices[0]?.message?.content ?? "",
    usage: {
      promptTokens: count(usage?.prompt_tokens),
      completionTokens: count(usage?.completion_tokens),
      totalTokens: count(usage?.total_tokens),
    },
  };
}

async function callGemini({
  prompt,
  image,
  imageMimeType,
  systemPrompt = SYSTEM_PROMPT,
}: VisionInput): Promise<ModelReply> {
  const response = await fetch(GEMINI_URL, {
    method: "POST",
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": GEMINI_API_KEY ?? "",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inline_data: { mime_type: imageMimeType, data: image } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        // Less reasoning before answering, for a faster reply
        thinkingConfig: { thinkingLevel: "low" },
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Gemini API error: ${response.status} ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as GeminiResponse;
  const usage = data.usageMetadata;
  logger.info(
    {
      provider: "gemini",
      promptTokens: usage?.promptTokenCount,
      completionTokens: usage?.candidatesTokenCount,
      thoughtsTokens: usage?.thoughtsTokenCount,
      totalTokens: usage?.totalTokenCount,
    },
    "Model token usage",
  );

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  // Gemini bills thinking tokens as output, so they count as completion here
  const completionTokens =
    count(usage?.candidatesTokenCount) + count(usage?.thoughtsTokenCount);
  return {
    responseText: parts.map((p) => p.text ?? "").join(""),
    usage: {
      promptTokens: count(usage?.promptTokenCount),
      completionTokens,
      totalTokens:
        count(usage?.totalTokenCount) ||
        count(usage?.promptTokenCount) + completionTokens,
    },
  };
}

/**
 * Asks a vision model to read the spines in the photo. Tries Groq first; if
 * Groq is rate limited or down, falls back to Gemini. Throws
 * ModelsUnavailableError if both are out. Other Groq errors are rethrown.
 */
export async function identifySpines(input: VisionInput): Promise<VisionResult> {
  try {
    return { provider: "groq", ...(await callGroq(input)) };
  } catch (err) {
    if (!shouldFallBack(err)) throw err;
    logger.warn({ err }, "Groq unavailable, falling back to Gemini");
  }

  if (!GEMINI_API_KEY) throw new ModelsUnavailableError();

  try {
    return { provider: "gemini", ...(await callGemini(input)) };
  } catch (err) {
    logger.error({ err }, "Gemini fallback failed");
    throw new ModelsUnavailableError();
  }
}

/**
 * A text-only JSON reply, for genre tagging. Runs on Groq's text models,
 * which have their own rate limits, so it never eats into the scan model's
 * tokens; Gemini is left alone too, since its quota is the scans' fallback.
 * Tries TEXT_MODEL_NAME, then TEXT_FALLBACK_MODEL_NAME. Throws
 * ModelsUnavailableError if both are out; other errors are rethrown.
 */
export async function completeText(input: TextInput): Promise<VisionResult> {
  for (const model of [TEXT_MODEL_NAME, TEXT_FALLBACK_MODEL_NAME]) {
    try {
      return { provider: "groq", ...(await callGroq(input, model)) };
    } catch (err) {
      if (!shouldFallBack(err)) throw err;
      logger.warn({ err, model }, "Groq text model unavailable");
    }
  }
  throw new ModelsUnavailableError();
}
