import { describe, expect, it } from 'vitest';
import { montarManifest } from '../../manifest.config';

describe('montarManifest', () => {
  it('sem lotação, não pede o backend nem a verificação de fundo (D-48)', () => {
    const m = montarManifest('1.0.0', false);
    expect(m.permissions).toEqual(['storage', 'unlimitedStorage', 'scripting']);
    const hosts = m.host_permissions as string[];
    expect(hosts.some((h) => h.includes('script.google'))).toBe(false);
    expect(hosts.every((h) => h.startsWith('https://*.jus.br/'))).toBe(true);
  });

  it('com lotação, devolve hosts do Apps Script, alarms e notifications', () => {
    const m = montarManifest('1.0.0', true);
    expect(m.permissions).toEqual(
      expect.arrayContaining(['alarms', 'notifications']),
    );
    expect(m.host_permissions).toEqual(
      expect.arrayContaining(['https://script.google.com/*']),
    );
  });

  it('não pede `tabs`, que gera o aviso de histórico de navegação', () => {
    for (const lotacao of [false, true]) {
      expect(montarManifest('1.0.0', lotacao).permissions).not.toContain('tabs');
    }
  });

  it('exige o Chrome que tem `runtime.getContexts`', () => {
    expect(Number(montarManifest('1.0.0').minimum_chrome_version)).toBeGreaterThanOrEqual(116);
  });

  it('o resumo cabe nos 132 caracteres da loja', () => {
    expect((montarManifest('1.0.0').description as string).length).toBeLessThanOrEqual(132);
  });
});
