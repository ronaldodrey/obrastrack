// Testes do filtro "Fiscalizadas no período" da aba Obras.
// Rodar na pasta do projeto:  node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
// extrai só as duas funções puras do filtro
function extrai(nome) {
  const i = src.indexOf('function ' + nome + '(');
  if (i < 0) throw new Error('função não encontrada: ' + nome);
  let nivel = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') nivel++; else if (src[j] === '}' && --nivel === 0) break; }
  return src.slice(i, j + 1);
}
const F = vm.runInContext(extrai('obraFiscalizadaNoPeriodo') + '\n' + extrai('periodoFiscalizacao') +
  '\n;({ obraFiscalizadaNoPeriodo, periodoFiscalizacao })', vm.createContext({}));

test('obra entra quando a data de Fiscalização está dentro do período (limites incluídos)', () => {
  const o = { fiscalizacao: '2026-11-15' };
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '2026-11-01', '2026-11-30'), true);
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '2026-11-15', '2026-11-15'), true);
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '2026-11-16', '2026-11-30'), false);
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '2026-10-01', '2026-11-14'), false);
});

test('só "De" ou só "Até" também funcionam', () => {
  const o = { fiscalizacao: '2026-11-15' };
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '2026-11-01', ''), true);
  assert.equal(F.obraFiscalizadaNoPeriodo(o, '', '2026-11-10'), false);
});

test('obra sem fiscalização fica de fora; registro antigo (dataFiscalizacao) é aceito', () => {
  assert.equal(F.obraFiscalizadaNoPeriodo({}, '2026-11-01', '2026-11-30'), false);
  assert.equal(F.obraFiscalizadaNoPeriodo({ conclusao: '2026-11-10' }, '2026-11-01', '2026-11-30'), false);
  assert.equal(F.obraFiscalizadaNoPeriodo({ dataFiscalizacao: '2026-11-05' }, '2026-11-01', '2026-11-30'), true);
});

test('atalhos: este mês, mês passado e últimos 30 dias', () => {
  assert.deepEqual({ ...F.periodoFiscalizacao('este_mes', '2026-12-01') }, { ini: '2026-12-01', fim: '2026-12-01' });
  assert.deepEqual({ ...F.periodoFiscalizacao('mes_passado', '2026-12-01') }, { ini: '2026-11-01', fim: '2026-11-30' });
  assert.deepEqual({ ...F.periodoFiscalizacao('ult30', '2026-12-01') }, { ini: '2026-11-02', fim: '2026-12-01' });
});

test('mês passado atravessa a virada do ano e respeita fevereiro', () => {
  assert.deepEqual({ ...F.periodoFiscalizacao('mes_passado', '2027-01-15') }, { ini: '2026-12-01', fim: '2026-12-31' });
  assert.deepEqual({ ...F.periodoFiscalizacao('mes_passado', '2028-03-10') }, { ini: '2028-02-01', fim: '2028-02-29' });
  assert.deepEqual({ ...F.periodoFiscalizacao('ult30', '2027-01-10') }, { ini: '2026-12-12', fim: '2027-01-10' });
});
