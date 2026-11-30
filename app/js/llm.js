// Napojitelný LLM backend (OpenAI-kompatibilní /chat/completions).
// Klíč zadává uživatel v nastavení, ukládá se jen do localStorage. Nic není natvrdo.
import { fmtTime } from './core.js';

export const SYSTEM_PROMPT = `Jsi pomocník hráče videoher. Dostaneš záznam anglických textů přečtených z obrazovky přes OCR
(titulky/dialogy a zprávy na herním telefonu). OCR může obsahovat drobné chyby – opravuj je podle kontextu, nic si nevymýšlej.
Odpověz POUZE validním JSON objektem:
{"shrnuti": "2–6 vět česky: kdo s kým co řešil, o co jde, co má hráč udělat dál",
 "ukoly": ["konkrétní úkol / cíl / schůzka, pokud z textu plyne"],
 "zpravy": [{"od": "odesílatel", "cs": "český překlad zprávy", "co_chce": "co po hráči chce (krátce)"}],
 "preklad": [{"id": 1, "kdo": "mluvčí nebo null", "cs": "věrný český překlad řádku"}]}
Překládej přirozeně, hovorově, slang převeď na český ekvivalent. Jména postav nepřekládej.`;

export function buildUserPrompt(entries, t0, previousSummary = '') {
  const lines = entries.map(e => {
    const who = e.source === 'phone' ? `[TELEFON od ${e.sender || '?'}]` : (e.speaker ? `${e.speaker}:` : '');
    return `#${e.id} [${fmtTime(e.t, t0)}] ${who} ${e.text}`.replace(/\s+/g, ' ');
  });
  return (previousSummary ? `Předchozí shrnutí (kontext): ${previousSummary}\n\n` : '') +
    `Záznam:\n${lines.join('\n')}`;
}

export function parseLLMJson(content) {
  if (!content) throw new Error('Prázdná odpověď');
  let s = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  const j = JSON.parse(s);
  return {
    shrnuti: String(j.shrnuti || ''),
    ukoly: Array.isArray(j.ukoly) ? j.ukoly.map(String) : [],
    zpravy: Array.isArray(j.zpravy) ? j.zpravy : [],
    preklad: Array.isArray(j.preklad) ? j.preklad : [],
  };
}

export async function summarize({ entries, t0, settings, previousSummary = '', fetchImpl = fetch }) {
  const base = (settings.endpoint || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({
      model: settings.model || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(entries, t0, previousSummary) },
      ],
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`LLM chyba ${res.status}: ${txt.slice(0, 200)}`);
  }
  const data = await res.json();
  return parseLLMJson(data?.choices?.[0]?.message?.content);
}

// Záloha bez klíče: vestavěný překladač prohlížeče (Chrome Translator API), jinak originál.
export async function fallbackTranslate(entries) {
  const T = globalThis.Translator;
  if (T && typeof T.create === 'function') {
    try {
      const avail = await T.availability({ sourceLanguage: 'en', targetLanguage: 'cs' });
      if (avail !== 'unavailable') {
        const tr = await T.create({ sourceLanguage: 'en', targetLanguage: 'cs' });
        const out = [];
        for (const e of entries) out.push({ id: e.id, kdo: e.speaker || e.sender || null, cs: await tr.translate(e.text) });
        return { kind: 'device', preklad: out };
      }
    } catch (_) { /* spadne na originál */ }
  }
  return { kind: 'original', preklad: entries.map(e => ({ id: e.id, kdo: e.speaker || e.sender || null, cs: null })) };
}
