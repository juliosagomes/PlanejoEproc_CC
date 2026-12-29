import { describe, expect, it } from 'vitest';
import { reguaDeNomes } from './nomeLocalizador';

describe('reguaDeNomes (D-50)', () => {
  it('com um só de nome parecido na unidade, vale a régua folgada', () => {
    const mesmo = reguaDeNomes(['📝 Minutar (Secretaria)', 'Outro']);
    expect(mesmo('minutar secretaria', '📝 Minutar (Secretaria)')).toBe(true);
    expect(mesmo('Outro', '📝 Minutar (Secretaria)')).toBe(false);
  });

  it('com dois, o emoji e a pontuação separam; espaço e caixa, não', () => {
    const mesmo = reguaDeNomes(['🔔 TRIAGEM 🔔', 'TRIAGEM', 'ARQUIVO - PROVISÓRIO', 'ARQUIVO-PROVISÓRIO']);
    expect(mesmo('🔔 TRIAGEM 🔔', 'TRIAGEM')).toBe(false);
    expect(mesmo('triagem', 'TRIAGEM')).toBe(true);
    expect(mesmo('triagem', '🔔 TRIAGEM 🔔')).toBe(false);
    expect(mesmo('🔔TRIAGEM 🔔', '🔔 TRIAGEM 🔔')).toBe(true);
    expect(mesmo('ARQUIVO - PROVISÓRIO', 'ARQUIVO-PROVISÓRIO')).toBe(false);
  });

  it('o mesmo nome com outro espaçamento nas regras não vira um segundo localizador', () => {
    const mesmo = reguaDeNomes(['Seguir ➡️ ➡️'], ['Seguir ➡️➡️']);
    expect(mesmo('Seguir ➡️➡️', 'Seguir ➡️ ➡️')).toBe(true);
    expect(mesmo('Seguir', 'Seguir ➡️ ➡️')).toBe(true);
  });

  it('sem catálogo nenhum, é a régua folgada', () => {
    expect(reguaDeNomes([])('🔔 TRIAGEM 🔔', 'TRIAGEM')).toBe(true);
  });
});
