import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { normalizeSuggestions } from '@/lib/recommendations';
import { createRateLimiter } from '@/lib/rateLimit';
import { buildRecommendationPrompt } from '@/lib/recommendPrompt';
import { parseRecommendRequest } from '@/lib/recommendRequest';

export const runtime = 'nodejs';

// 2.x models are retired for keys created after the 3.x rollout (the API
// answers 404 "no longer available to new users"), so the default must track
// a current generation. Override per-deployment with GEMINI_MODEL.
const DEFAULT_MODEL = 'gemini-3.5-flash';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 30_000;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_ACCOUNT = 10;
const MAX_PER_ANONYMOUS_IP = 5;
const MAX_PER_INSTANCE = 150;
/** A real request is a few KB (see the caps in recommendRequest.ts); anything near this is hostile. */
const MAX_BODY_CHARS = 32_000;

/**
 * Best-effort abuse guard (optional sign-in spec O7): in-memory, per server
 * instance. Sign-in is optional, so this endpoint is reachable by anyone and
 * spends the owner's Gemini quota. It stops a stuck retry loop or a casual
 * abuser; it is not a security boundary.
 */
const limiter = createRateLimiter(WINDOW_MS);

/** The signed-in email, or null. A broken auth setup must not break anonymous use. */
async function signedInEmail(): Promise<string | null> {
  try {
    const session = await auth();
    return session?.user?.email || null;
  } catch {
    return null;
  }
}

/** First hop of x-forwarded-for (what the platform's edge saw), else x-real-ip. */
function clientAddress(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const candidate = forwarded || request.headers.get('x-real-ip')?.trim() || 'unknown';
  return candidate.slice(0, 64);
}

/** Gemini's responseSchema: JSON mode with no room for prose or extra keys. */
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          reason: { type: 'STRING' },
          suggestedTime: { type: 'STRING' },
          firstStep: { type: 'STRING' },
        },
        required: ['name', 'reason', 'suggestedTime', 'firstStep'],
      },
    },
  },
  required: ['suggestions'],
} as const;

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  // A browser always labels its requests. Only this site's own pages may call us.
  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') return fail(403, 'Not allowed.');

  // Read the body before spending any quota: a bad request must cost nothing.
  const raw = await request.text().catch(() => null);
  if (raw === null) return fail(400, 'Expected a JSON object.');
  if (raw.length > MAX_BODY_CHARS) return fail(413, 'That request is too large.');
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch { /* parseRecommendRequest rejects null */ }
  const parsed = parseRecommendRequest(body);
  if (!parsed.ok) return fail(400, parsed.error);

  const email = await signedInEmail();
  const allowed = limiter.tryConsume([
    email
      ? { key: `account:${email}`, limit: MAX_PER_ACCOUNT }
      : { key: `ip:${clientAddress(request)}`, limit: MAX_PER_ANONYMOUS_IP },
    { key: 'instance', limit: MAX_PER_INSTANCE },
  ], Date.now());
  if (!allowed) {
    return fail(429, 'That is a lot of suggestions. Try again in an hour.');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail(503, 'AI suggestions are not configured on this server. Add GEMINI_API_KEY.');
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const prompt = buildRecommendationPrompt(parsed.value);

  let response: Response;
  try {
    response = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
  } catch {
    return fail(502, 'The suggestion service did not answer. Try again.');
  }

  if (response.status === 429) {
    return fail(429, 'The suggestion service is busy. Try again in a minute.');
  }
  if (!response.ok) {
    return fail(502, 'The suggestion service could not generate habits.');
  }

  const reply = await response.json().catch(() => null) as GeminiReply | null;
  const text = reply?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
  let json: unknown = null;
  try { json = JSON.parse(text); } catch { /* handled below */ }

  const list = Array.isArray(json)
    ? json
    : (json && typeof json === 'object' && 'suggestions' in json)
      ? (json as { suggestions?: unknown }).suggestions
      : null;
  const suggestions = normalizeSuggestions(list);
  if (suggestions.length === 0) {
    return fail(502, 'The suggestion service returned nothing usable.');
  }

  return NextResponse.json({ suggestions });
}
