import { ApiError } from './apiError';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const MODEL = import.meta.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export async function askGeminiForJson(prompt) {
  if (!API_KEY) {
    throw new ApiError('AI is not configured: add VITE_GEMINI_API_KEY to .env.local', { status: 500 });
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = response.status === 429 ? 'AI rate limit reached, try again in a minute' : (data?.error?.message ?? 'AI request failed');
    throw new ApiError(message, { status: response.status });
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError('AI returned an unexpected answer', { status: 502 });
  }
}
