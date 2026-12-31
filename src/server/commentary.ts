import { GoogleGenAI } from '@google/genai';
import { retrieveWimbledonContext, type RagDocument } from './wimbledonRag.ts';

let sharedClient: GoogleGenAI | null = null;
let sharedAudioClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim().length === 0) {
    return null;
  }
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedClient;
}

function getAudioGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim().length === 0) {
    return null;
  }
  if (!sharedAudioClient) {
    sharedAudioClient = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioClient;
}

export interface CommentaryRequest {
  eventType: string;
  scoreText: string;
  nearName: string;
  farName: string;
  setsText: string;
  gamesText: string;
  rallyLength?: number;
  shotType?: string;
  ballSpeedKmh?: number;
  server?: string;
  language?: 'en' | 'hi' | 'both';
}

export interface CommentaryResult {
  en: string;
  hi: string;
  tacticNote: string;
  ragSources: Array<{ id: string; title: string; content: string }>;
  model: string;
}

export async function generateLiveCommentary(
  req: CommentaryRequest
): Promise<{ ok: true; data: CommentaryResult } | { ok: false; status: number; error: string; ragSources: RagDocument[] }> {
  const ragQuery = `${req.eventType} ${req.shotType ?? ''} ${req.scoreText} grass wimbledon tactics`;
  const ragDocs = retrieveWimbledonContext(ragQuery, 2);

  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      status: 503,
      error: 'Gemini API key is not configured in Settings > Secrets.',
      ragSources: ragDocs,
    };
  }

  const contextBlock = ragDocs
    .map((d) => `[${d.title}]: ${d.content}`)
    .join('\n');

  const prompt = [
    `You are the official Centre Court Wimbledon television commentator.`,
    `Use these retrieved Wimbledon reference facts naturally when relevant (do not invent fake statistics):`,
    contextBlock,
    ``,
    `Live Match State:`,
    `- Event: ${req.eventType}`,
    `- Players: ${req.nearName} vs ${req.farName}`,
    `- Sets: ${req.setsText} | Games: ${req.gamesText} | Score Call: ${req.scoreText}`,
    `- Rally length: ${req.rallyLength ?? 1} shots`,
    req.shotType ? `- Winning/last shot: ${req.shotType}` : '',
    req.ballSpeedKmh ? `- Shot speed: ${Math.round(req.ballSpeedKmh)} km/h` : '',
    req.server ? `- Server: ${req.server}` : '',
    ``,
    `Respond with strict JSON containing:`,
    `- "en": One punchy, authentic English Wimbledon commentary line (max 22 words).`,
    `- "hi": One energetic, natural Hindi commentary line in Devanagari script (max 22 words).`,
    `- "tacticNote": One concise tactical insight grounded in grass physics or match scoring (max 14 words).`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You deliver crisp, broadcast-authentic Wimbledon lawn tennis commentary in English and Hindi (Devanagari). Never add markdown, emojis, or extra keys.',
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            en: { type: 'string', description: 'Short authentic English Wimbledon broadcast call.' },
            hi: { type: 'string', description: 'Short energetic Hindi broadcast call in Devanagari script.' },
            tacticNote: { type: 'string', description: 'Brief tactical grass-court insight.' },
          },
          required: ['en', 'hi', 'tacticNote'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() ?? '';
    if (!raw) {
      return {
        ok: false,
        status: 502,
        error: 'Commentary model returned an empty response.',
        ragSources: ragDocs,
      };
    }

    const parsed = JSON.parse(raw) as { en?: string; hi?: string; tacticNote?: string };
    return {
      ok: true,
      data: {
        en: String(parsed.en ?? '').trim(),
        hi: String(parsed.hi ?? '').trim(),
        tacticNote: String(parsed.tacticNote ?? '').trim(),
        ragSources: ragDocs.map((d) => ({ id: d.id, title: d.title, content: d.content })),
        model: 'gemini-helium',
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini commentary request failed.';
    return {
      ok: false,
      status: 502,
      error: msg,
      ragSources: ragDocs,
    };
  }
}

export async function synthesizeCommentarySpeech(
  text: string,
  lang: 'en' | 'hi'
): Promise<
  | { ok: true; audioBase64: string; mimeType: string; model: string }
  | { ok: false; status: number; error: string }
> {
  const cleanText = text.trim().slice(0, 320);
  if (!cleanText) {
    return { ok: false, status: 400, error: 'Speech text is required.' };
  }

  const audioAi = getAudioGeminiClient();
  if (!audioAi) {
    return {
      ok: false,
      status: 503,
      error: 'Gemini API key is not configured in Settings > Secrets.',
    };
  }

  const style =
    lang === 'hi'
      ? 'Energetic, crisp Indian sports television tennis commentator speaking natural Hindi'
      : 'Poised, exciting British Wimbledon Centre Court television commentator';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: lang === 'hi' ? 'hi-IN' : 'en-GB',
            voice: lang === 'hi' ? 'Puck' : 'Charon',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return { ok: false, status: 502, error: 'TTS model returned no audio output.' };
    }

    return {
      ok: true,
      audioBase64: audio.data,
      mimeType: audio.mime_type ?? 'audio/wav',
      model: 'gemini-3.8-flash-lite-tts',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Speech synthesis failed.';
    return { ok: false, status: 502, error: msg };
  }
}
