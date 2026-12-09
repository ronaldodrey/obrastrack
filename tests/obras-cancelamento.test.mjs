// Testes da sinalização "Em processo de cancelamento" das obras.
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
const F = vm.runInContext(extrai('obraEmProcessoCancelamento') + '\n;({ obraEmProcessoCancelamento })', vm.createContext({}));

test('processo de cancelamento vale qualquer que seja o andamento (medidas, conclusão…)', () => {
  assert.equal(F.obraEmProcessoCancelamento({ processoCancelamento: true }), true);
  assert.equal(F.obraEmProcessoCancelamento({ processoCancelamento: true, conclusao: '2026-10-01', medida70: '2026-11-01', medida230: '2026-11-20' }), true);
});

test('sem a marcação, ou já cancelada, não sinaliza', () => {
  assert.equal(F.obraEmProcessoCancelamento({}), false);
  assert.equal(F.obraEmProcessoCancelamento({ processoCancelamento: true, cancelado: true }), false);
  assert.equal(F.obraEmProcessoCancelamento(null), false);
});
