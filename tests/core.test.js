import { describe, it, expect } from 'vitest';
import { levenshtein, similarity, parseSpeaker, cleanOcrBlock, Stabilizer, MultiStabilizer, DialogueLog,
  parsePhoneScreen, PauseDetector, homography, applyH, orderCorners } from '../app/js/core.js';

describe('levenshtein/similarity', () => {
  it('počítá vzdálenost', () => { expect(levenshtein('kitten', 'sitting')).toBe(3); expect(levenshtein('', 'ab')).toBe(2); });
  it('ignoruje velikost písmen a interpunkci', () => { expect(similarity('Hello, World!', 'hello world')).toBe(1); });
  it('OCR šum je stále podobný', () => { expect(similarity('Meet me at the marina.', 'Meet rne at the rnarina')).toBeGreaterThan(0.8); });
});

describe('mluvčí', () => {
  it('NAME: text', () => expect(parseSpeaker('LUCIA: We need a car.')).toEqual({ speaker: 'Lucia', text: 'We need a car.' }));
  it('bez jména', () => expect(parseSpeaker('Time: 10 minutes left and more').speaker).toBe('Time'));
  it('dlouhá věta s dvojtečkou není jméno', () => expect(parseSpeaker('I told you the rule was this: no guns').speaker).toBeNull());
  it('jmenovka nad textem', () => {
    expect(cleanOcrBlock('Elder Toma\nTraveler, our supplies are\nrunning low.')).toEqual({ speaker: 'Elder Toma', text: 'Traveler, our supplies are running low.' });
  });
  it('zahodí šumové řádky', () => expect(cleanOcrBlock('~ ; .\nHello there friend\n|| _').text).toBe('Hello there friend'));
});

describe('Stabilizer', () => {
  it('přijme až po N stejných snímcích a jen jednou', () => {
    const s = new Stabilizer({ frames: 2 });
    expect(s.push('Hello there')).toBeNull();
    expect(s.push('Hello there')).toBe('Hello there');
    expect(s.push('Hello there')).toBeNull();
  });
  it('fuzzy shoda mezi snímky, vrací delší variantu', () => {
    const s = new Stabilizer({ frames: 2 });
    s.push('We need a car that nobody wil recognize');
    expect(s.push('We need a car that nobody will recognize')).toBe('We need a car that nobody will recognize');
  });
  it('změna textu resetuje', () => {
    const s = new Stabilizer({ frames: 2 });
    s.push('First line here'); expect(s.push('Totally different text')).toBeNull();
    expect(s.push('Totally different text')).toBe('Totally different text');
  });
  it('prázdný snímek resetuje', () => { const s = new Stabilizer({ frames: 2 }); s.push('abc def'); s.push(''); expect(s.push('abc def')).toBeNull(); });
});

describe('DialogueLog', () => {
  const mk = () => { let t = 1000; return new DialogueLog({ now: () => (t += 1000) }); };
  it('fuzzy deduplikace', () => {
    const l = mk();
    expect(l.add({ text: 'Give me an hour and meet me at the marina.' }).action).toBe('added');
    expect(l.add({ text: 'Give me an hour and meet rne at the marina' }).action).toBe('duplicate');
    expect(l.entries).toHaveLength(1);
  });
  it('psací stroj: rozepsaný → plný se aktualizuje', () => {
    const l = mk();
    l.add({ text: 'He said the old bridge' });
    expect(l.add({ text: 'He said the old bridge to the forest collapsed last night.' }).action).toBe('updated');
    expect(l.entries).toHaveLength(1);
    expect(l.entries[0].text).toMatch(/collapsed/);
  });
  it('rozepsaný snímek po plném je duplikát', () => {
    const l = mk(); l.add({ text: 'He said the old bridge to the forest collapsed.' });
    expect(l.add({ text: 'He said the old' }).action).toBe('duplicate');
  });
  it('časová značka a zdroj', () => {
    const l = mk(); const r = l.add({ text: 'Cash only.', source: 'phone', sender: 'Cal' });
    expect(r.entry.t).toBeGreaterThan(0); expect(r.entry.source).toBe('phone');
    expect(l.add({ text: 'Cash only.', source: 'dialog' }).action).toBe('added'); // jiný zdroj
  });
});

describe('telefon', () => {
  it('odesílatel + bubliny', () => {
    const p = parsePhoneScreen('Cal\n\nHey, the boat guy\nwants cash only.\n\nMeet him at pier 9\nafter midnight.');
    expect(p.sender).toBe('Cal');
    expect(p.bubbles).toEqual(['Hey, the boat guy wants cash only.', 'Meet him at pier 9 after midnight.']);
  });
  it('jen nové bubliny (MultiStabilizer + log)', () => {
    const ms = new MultiStabilizer({ frames: 2 }); const l = new DialogueLog();
    const seen = [];
    for (const frame of [['A message one here'], ['A message one here'], ['A message one here', 'Second bubble text'], ['A message one here', 'Second bubble text']])
      for (const b of ms.push(frame)) seen.push(l.add({ text: b, source: 'phone' }).action);
    expect(seen).toEqual(['added', 'added']); expect(l.entries.map(e => e.text)).toEqual(['A message one here', 'Second bubble text']);
  });
});

describe('PauseDetector', () => {
  it('spustí se po X s bez nového textu, jen jednou', () => {
    const p = new PauseDetector({ idleMs: 5000 }); p.noteNew(1000);
    expect(p.shouldTrigger(3000)).toBe(false); expect(p.shouldTrigger(6500)).toBe(true);
    p.noteSummary(6500); expect(p.shouldTrigger(20000)).toBe(false);
  });
  it('vypnuto při 0', () => { const p = new PauseDetector({ idleMs: 0 }); p.noteNew(1); expect(p.shouldTrigger(1e9)).toBe(false); });
});

describe('homografie', () => {
  it('mapuje rohy přesně a je invertovatelná', () => {
    const quad = [[103, 52], [880, 90], [860, 470], [120, 520]];
    const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad);
    for (const [i, [u, v]] of [[0, 0], [1, 0], [1, 1], [0, 1]].entries()) {
      const [x, y] = applyH(H, u, v); expect(x).toBeCloseTo(quad[i][0], 6); expect(y).toBeCloseTo(quad[i][1], 6);
    }
    const Hi = homography(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const [x, y] = applyH(H, .3, .7); const [u, v] = applyH(Hi, x, y);
    expect(u).toBeCloseTo(.3, 6); expect(v).toBeCloseTo(.7, 6);
  });
  it('seřadí klepnutí na TL,TR,BR,BL', () => {
    expect(orderCorners([[860, 470], [103, 52], [120, 520], [880, 90]])).toEqual([[103, 52], [880, 90], [860, 470], [120, 520]]);
  });
});

import { trimLineJunk } from '../app/js/core.js';
describe('čištění OCR smetí', () => {
  it('okraje boxu', () => {
    expect(trimLineJunk('I Oh, you finally woke up! The village elder wants to see you right I')).toBe('Oh, you finally woke up! The village elder wants to see you right');
    expect(trimLineJunk('~ marina: J')).toBe('marina:');
    expect(trimLineJunk("I will wait for you")).toBe('I will wait for you');
    expect(trimLineJunk("[Mia]")).toBe('Mia');
  });
  it('jméno bez mezery za dvojtečkou', () => expect(cleanOcrBlock('LUCIA:We need a car.')).toEqual({ speaker: 'Lucia', text: 'We need a car.' }));
});
describe('GTA titulky', () => {
  it('JMÉNO s chybným oddělovačem a smetím před', () => {
    expect(parseSpeaker('LUCIA. We need a car')).toEqual({ speaker: 'Lucia', text: 'We need a car' });
    expect(parseSpeaker('EEE 4 n Im tata LUCIA: And keep your phone on')).toEqual({ speaker: 'Lucia', text: 'And keep your phone on' });
    expect(parseSpeaker("I'M serious. Okay").speaker).toBeNull();
  });
});
describe('telefon – rozdělená bublina', () => {
  it('spojí pokračování', () => expect(parsePhoneScreen('Cal\n\nMeet him at pier 9\n\nafter midnight.\n\nDon\'t bring him.').bubbles)
    .toEqual(['Meet him at pier 9 after midnight.', "Don't bring him."]));
});
describe('GTA titulky bez oddělovače', () => {
  it('LUCIA We need…', () => expect(parseSpeaker('LUCIA We need a cat')).toEqual({ speaker: 'Lucia', text: 'We need a cat' }));
  it('HEY Jason není jméno', () => expect(parseSpeaker('HEY Jason, wait').speaker).toBeNull());
});
describe('jmenovka', () => {
  it('nečitelná jmenovka se zahodí', () => expect(cleanOcrBlock('vow tone] I oo\nBe careful near the river. Wolves have been seen').text).toBe('Be careful near the river. Wolves have been seen'));
  it('1 → I', () => expect(cleanOcrBlock('1 will wait for you at the inn').text).toBe('I will wait for you at the inn'));
});

import { phoneTextFromBlocks } from '../app/js/core.js';
describe('phoneTextFromBlocks', () => {
  it('rozdělí bubliny podle mezer mezi řádky i z jednoho bloku', () => {
    const L = (t, y0, y1) => ({ text: t, bbox: { y0, y1 } });
    const blocks = [{ paragraphs: [{ lines: [L('Cal', 0, 30), L('Hey, the boat guy', 80, 110), L('wants cash only.', 115, 145), L('Meet him at pier 9', 200, 230)] }] }];
    expect(phoneTextFromBlocks(blocks)).toBe('Cal\n\nHey, the boat guy\nwants cash only.\n\nMeet him at pier 9');
    expect(phoneTextFromBlocks([])).toBe('');
  });
});
