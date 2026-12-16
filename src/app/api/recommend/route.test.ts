import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => vi.fn());
vi.mock('@/auth', () => ({ auth: authMock }));

import { POST } from './route';

const validBody = () => ({
  profile: {
    lifestyle: {
      wakeTime: '06:30', sleepTime: '22:00', schedule: 'Office',
      activityLevel: 'moderate', currentHabits: 'coffee', timeSinks: 'phone',
    },
    goals: { items: ['Move daily'], timeframe: '3 months', why: 'Energy' },
    challenges: 'No time',
    preferences: { reminderTime: '08:00', tone: 'gentle' },
  },
  history: { activeDays: 4, completions: 9, ratePct: 40, habitNames: ['Walk'] },
});

const request = (payload: unknown, headers: Record<string, string> = {}) => new Request('http://localhost/api/recommend', {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(payload),
});
let ipCounter = 0;
/** A fresh client IP per call so tests never share a rate-limit bucket. */
const freshIp = () => { ipCounter += 1; return `203.0.113.${ipCounter % 250}-${ipCounter}`; };
const anonymous = () => { authMock.mockResolvedValue(null); };
const okFetch = () => vi.stubGlobal('fetch', vi.fn(async () => gemini(JSON.stringify({
  suggestions: [{ name: 'Read', reason: '', suggestedTime: '', firstStep: '' }],
}))));

const gemini = (text: string, status = 200) => new Response(
  JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
  { status, headers: { 'content-type': 'application/json' } },
);

let emailCounter = 0;
const signedIn = () => {
  emailCounter += 1;
  authMock.mockResolvedValue({ user: { email: `user${emailCounter}@example.com` } });
};

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_MODEL;
  emailCounter += 1;
  authMock.mockReset();
});

afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  vi.unstubAllGlobals();
});

describe('POST /api/recommend (spec R6)', () => {
  it('serves an anonymous caller (optional sign-in spec O7)', async () => {
    anonymous();
    okFetch();
    const response = await POST(request(validBody(), { 'x-forwarded-for': freshIp() }));
    expect(response.status).toBe(200);
    expect((await response.json()).suggestions).toHaveLength(1);
  });
  it('treats a failing auth() (no AUTH_SECRET) as anonymous instead of a 500', async () => {
    authMock.mockRejectedValue(new Error('MissingSecret'));
    okFetch();
    const response = await POST(request(validBody(), { 'x-forwarded-for': freshIp() }));
    expect(response.status).toBe(200);
  });

  it('returns 400 for an invalid body', async () => {
    signedIn();
    const response = await POST(request({ profile: 'nope' }));
    expect(response.status).toBe(400);
  });

  it('returns 503 when the key is missing', async () => {
    signedIn();
    delete process.env.GEMINI_API_KEY;
    const response = await POST(request(validBody()));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('GEMINI_API_KEY');
  });

  it('asks Gemini for schema-bound JSON and returns normalised suggestions', async () => {
    signedIn();
    const fetchMock = vi.fn(async () => gemini(JSON.stringify({
      suggestions: [
        { name: ' Walk ', reason: 'Cheap movement', suggestedTime: '13:00', firstStep: '5 min' },
        { name: 'walk', reason: 'duplicate' },
      ],
    })));
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(request(validBody()));
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.suggestions).toHaveLength(1);
    expect(data.suggestions[0]).toMatchObject({ name: 'Walk', suggestedTime: '13:00' });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('gemini-3.5-flash:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const sent = JSON.parse(init.body as string);
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.generationConfig.responseSchema.required).toEqual(['suggestions']);
    expect(sent.systemInstruction.parts[0].text).toContain('suggest');
    // Only the answer surface crosses the wire.
    expect(init.body).not.toContain('@example.com');
  });

  it('honours GEMINI_MODEL', async () => {
    signedIn();
    process.env.GEMINI_MODEL = 'gemini-test';
    const fetchMock = vi.fn(async () => gemini(JSON.stringify({
      suggestions: [{ name: 'Read', reason: '', suggestedTime: '', firstStep: '' }],
    })));
    vi.stubGlobal('fetch', fetchMock);
    await POST(request(validBody()));
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('gemini-test:generateContent');
  });

  it('maps an upstream 429 to 429', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })));
    const response = await POST(request(validBody()));
    expect(response.status).toBe(429);
  });

  it('returns 502 for an unparseable or empty reply', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn(async () => gemini('not json')));
    expect((await POST(request(validBody()))).status).toBe(502);
  });

  it('returns 502 when the network call fails', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect((await POST(request(validBody()))).status).toBe(502);
  });

  it('rate-limits one account after ten generations in an hour', async () => {
    emailCounter += 1;
    const email = `limit${emailCounter}@example.com`;
    authMock.mockResolvedValue({ user: { email } });
    vi.stubGlobal('fetch', vi.fn(async () => gemini(JSON.stringify({
      suggestions: [{ name: 'Read', reason: '', suggestedTime: '', firstStep: '' }],
    }))));

    for (let i = 0; i < 10; i += 1) {
      expect((await POST(request(validBody()))).status).toBe(200);
    }
    expect((await POST(request(validBody()))).status).toBe(429);
  });
  describe('abuse limits (optional sign-in spec O7)', () => {
    it('limits an anonymous client to five generations an hour, per IP', async () => {
      anonymous();
      okFetch();
      const ip = freshIp();
      for (let i = 0; i < 5; i += 1) {
        expect((await POST(request(validBody(), { 'x-forwarded-for': ip }))).status).toBe(200);
      }
      const blocked = await POST(request(validBody(), { 'x-forwarded-for': ip }));
      expect(blocked.status).toBe(429);
      expect((await blocked.json()).error).toMatch(/hour/i);
    });
    it('keeps buckets separate: one IP being limited does not limit another', async () => {
      anonymous();
      okFetch();
      const busy = freshIp();
      for (let i = 0; i < 6; i += 1) await POST(request(validBody(), { 'x-forwarded-for': busy }));
      expect((await POST(request(validBody(), { 'x-forwarded-for': freshIp() }))).status).toBe(200);
    });
    it('a signed-in account keeps its own ten-per-hour bucket, independent of its IP', async () => {
      okFetch();
      const ip = freshIp();
      anonymous();
      for (let i = 0; i < 6; i += 1) await POST(request(validBody(), { 'x-forwarded-for': ip }));
      authMock.mockResolvedValue({ user: { email: `shared${ipCounter}@example.com` } });
      expect((await POST(request(validBody(), { 'x-forwarded-for': ip }))).status).toBe(200);
    });
    it('uses only the first hop of x-forwarded-for, so a client cannot dodge the limit by appending hops', async () => {
      anonymous();
      okFetch();
      const ip = freshIp();
      for (let i = 0; i < 5; i += 1) {
        await POST(request(validBody(), { 'x-forwarded-for': `${ip}, 10.0.0.${i}` }));
      }
      const blocked = await POST(request(validBody(), { 'x-forwarded-for': `${ip}, 10.9.9.9` }));
      expect(blocked.status).toBe(429);
    });
    it('falls back to x-real-ip, and to one shared bucket when no address is known', async () => {
      anonymous();
      okFetch();
      const ip = freshIp();
      for (let i = 0; i < 5; i += 1) await POST(request(validBody(), { 'x-real-ip': ip }));
      expect((await POST(request(validBody(), { 'x-real-ip': ip }))).status).toBe(429);
      // no headers at all: shared 'unknown' bucket, still limited (exact count is not asserted)
      let last = 200;
      for (let i = 0; i < 7; i += 1) last = (await POST(request(validBody()))).status;
      expect(last).toBe(429);
    });
    it('does not spend quota on a rejected request', async () => {
      anonymous();
      okFetch();
      const ip = freshIp();
      for (let i = 0; i < 20; i += 1) await POST(request({ profile: 'nope' }, { 'x-forwarded-for': ip }));
      expect((await POST(request(validBody(), { 'x-forwarded-for': ip }))).status).toBe(200);
    });
    it('caps all callers together per server instance', async () => {
      vi.resetModules();
      vi.doMock('@/auth', () => ({ auth: authMock }));
      const fresh = await import('./route');
      anonymous();
      okFetch();
      let firstBlocked = -1;
      for (let i = 0; i < 160; i += 1) {
        const status = (await fresh.POST(request(validBody(), { 'x-forwarded-for': `198.51.100.${i}` }))).status;
        if (status === 429 && firstBlocked < 0) firstBlocked = i;
      }
      expect(firstBlocked).toBe(150);
      vi.doUnmock('@/auth');
    });
    it('answers 413 for an oversized body without calling Gemini', async () => {
      anonymous();
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const huge = { ...validBody(), padding: 'x'.repeat(40_000) };
      const response = await POST(request(huge, { 'x-forwarded-for': freshIp() }));
      expect(response.status).toBe(413);
      expect(fetchMock).not.toHaveBeenCalled();
    });
    it('refuses a browser request that is not same-origin', async () => {
      anonymous();
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      for (const site of ['cross-site', 'same-site', 'none']) {
        const response = await POST(request(validBody(), { 'x-forwarded-for': freshIp(), 'sec-fetch-site': site }));
        expect(response.status).toBe(403);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });
    it('accepts same-origin browser requests and requests with no fetch-metadata header', async () => {
      anonymous();
      okFetch();
      expect((await POST(request(validBody(), { 'x-forwarded-for': freshIp(), 'sec-fetch-site': 'same-origin' }))).status).toBe(200);
      expect((await POST(request(validBody(), { 'x-forwarded-for': freshIp() }))).status).toBe(200);
    });
  });
});
