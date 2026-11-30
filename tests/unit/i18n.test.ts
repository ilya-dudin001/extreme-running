import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRINGS } from '../../src/localization/strings';
import { MISSION_STRINGS } from '../../src/localization/missions.generated';
import { setLang, t } from '../../src/localization/i18n';

const fontXml = readFileSync(join(__dirname, '..', '..', 'public', 'assets', 'fonts', 'font_small.xml'), 'utf8');
const glyphs = new Set([...fontXml.matchAll(/char id="(\d+)"/g)].map((m) => String.fromCodePoint(Number(m[1]))));

describe('localization', () => {
  it('Russian and English have the same keys', () => {
    expect(Object.keys(STRINGS.ru).sort()).toEqual(Object.keys(STRINGS.en).sort());
    expect(Object.keys(MISSION_STRINGS.ru).sort()).toEqual(Object.keys(MISSION_STRINGS.en).sort());
    expect(Object.keys(MISSION_STRINGS.en).length).toBe(90);
  });

  it('every character of every string exists in the bitmap font (uppercase arcade font)', () => {
    const missing = new Set<string>();
    for (const table of [STRINGS.ru, STRINGS.en, MISSION_STRINGS.ru, MISSION_STRINGS.en]) {
      for (const s of Object.values(table)) for (const ch of s.replace(/\{\w+\}/g, '').toLocaleUpperCase('ru-RU')) if (!glyphs.has(ch) && ch !== '\n') missing.add(ch);
    }
    expect([...missing]).toEqual([]);
  });

  it('substitutes parameters and falls back to English', () => {
    setLang('ru');
    expect(t('hud.flags', { a: 2, b: 5 })).toBe('ФЛАГИ 2/5');
    setLang('en');
    expect(t('hud.flags', { a: 2, b: 5 })).toBe('FLAGS 2/5');
    expect(t('no.such.key')).toBe('no.such.key');
    setLang('ru');
  });
});
