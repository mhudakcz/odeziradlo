import { describe, it, expect, vi } from 'vitest';
import { summarize, buildUserPrompt, parseLLMJson, fallbackTranslate } from '../app/js/llm.js';

const entries = [
  { id: 1, t: 1000, text: 'We need a car that nobody will recognize.', speaker: 'Lucia', source: 'dialog' },
  { id: 2, t: 4000, text: 'Meet him at pier 9 after midnight.', source: 'phone', sender: 'Cal' },
];

describe('LLM (mock)', () => {
  it('posílá OpenAI-kompatibilní požadavek s klíčem jen v hlavičce', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content:
      '```json\n{"shrnuti":"Lucia chce nenápadné auto.","ukoly":["Jet do přístavu"],"zpravy":[{"od":"Cal","cs":"Sejdi se s ním na molu 9 po půlnoci.","co_chce":"schůzka"}],"preklad":[{"id":1,"kdo":"Lucia","cs":"Potřebujeme auto, které nikdo nepozná."}]}\n```' } }] }) }));
    const r = await summarize({ entries, t0: 0, settings: { apiKey: 'TEST', endpoint: 'https://llm.example/v1/', model: 'm' }, fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://llm.example/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer TEST');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('m'); expect(body.messages[1].content).toContain('[TELEFON od Cal]');
    expect(body.messages[1].content).toContain('Lucia: We need a car');
    expect(r.shrnuti).toMatch(/Lucia/); expect(r.zpravy[0].od).toBe('Cal'); expect(r.preklad).toHaveLength(1);
  });
  it('chyba HTTP se propíše', async () => {
    const fetchImpl = async () => ({ ok: false, status: 401, text: async () => 'bad key' });
    await expect(summarize({ entries, t0: 0, settings: { apiKey: 'x' }, fetchImpl })).rejects.toThrow('401');
  });
  it('prompt obsahuje čas a předchozí shrnutí', () => {
    const p = buildUserPrompt(entries, 0, 'Dříve: loupež.');
    expect(p).toContain('Dříve: loupež.'); expect(p).toContain('[00:04]');
  });
  it('parseLLMJson snese text kolem JSON', () => expect(parseLLMJson('Tady: {"shrnuti":"x"} hotovo').shrnuti).toBe('x'));
  it('bez klíče a bez Translator API vrátí originál', async () => {
    const r = await fallbackTranslate(entries); expect(r.kind).toBe('original'); expect(r.preklad[1].kdo).toBe('Cal');
  });
});
