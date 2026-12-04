// Testes da regra "obra concluída e sem fiscalização" (filtro do Mapa e selo "Aguard. Fiscalização").
// Rodar na pasta do projeto:  node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
function extrai(nome) {
  const i = src.indexOf('function ' + nome + '(');
  if (i < 0) throw new Error('função não encontrada: ' + nome);
  let nivel = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') nivel++; else if (src[j] === '}' && --nivel === 0) break; }
  return src.slice(i, j + 1);
}
const F = vm.runInContext(extrai('obraConcluidaSemFiscalizacao') + '\n;({ obraConcluidaSemFiscalizacao })', vm.createContext({}));

test('concluída sem data de fiscalização entra, qualquer que seja o status ou medida lançada', () => {
  assert.equal(F.obraConcluidaSemFiscalizacao({ conclusao: '2026-10-01' }), true);
  assert.equal(F.obraConcluidaSemFiscalizacao({ conclusao: '2026-10-01', medida70: '2026-11-01', medida230: '2026-11-20' }), true);
});

test('fiscalizada, não concluída, cancelada ou armazenada fica de fora', () => {
  assert.equal(F.obraConcluidaSemFiscalizacao({ conclusao: '2026-10-01', fiscalizacao: '2026-10-05' }), false);
  assert.equal(F.obraConcluidaSemFiscalizacao({}), false);
  assert.equal(F.obraConcluidaSemFiscalizacao({ conclusao: '2026-10-01', cancelado: true }), false);
  assert.equal(F.obraConcluidaSemFiscalizacao({ conclusao: '2026-10-01', armazenado: true }), false);
});
