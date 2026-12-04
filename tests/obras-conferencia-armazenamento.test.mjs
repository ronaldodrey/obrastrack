// Testes do registro de conferência dos documentos para o armazenamento (estagiário).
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
const nomes = ['confArmDias', 'confArmFaixa', 'docsFaltandoArmazenamento', 'novaConferenciaArmazenamento'];
const F = vm.runInContext('const CONF_ARM_DIAS_ANTIGA = 15;\n' + nomes.map(extrai).join('\n') + '\n;({ ' + nomes.join(', ') + ' })', vm.createContext({}));

test('sem conferência = "nunca"; até 15 dias = "recente"; mais = "antiga"', () => {
  assert.equal(F.confArmFaixa({}, '2026-12-04'), 'nunca');
  const o = d => ({ conferenciaArmazenamento: { data: d } });
  assert.equal(F.confArmDias(o('2026-11-30'), '2026-12-04'), 4);
  assert.equal(F.confArmFaixa(o('2026-11-19'), '2026-12-04'), 'recente', '15 dias ainda é recente');
  assert.equal(F.confArmFaixa(o('2026-11-18'), '2026-12-04'), 'antiga');
});

test('documentos faltando: R2 não exige contrato; ODI não exige medições', () => {
  const vazio = {};
  assert.deepEqual([...F.docsFaltandoArmazenamento(vazio, false, true)], ['Contratos', 'Medições', 'As-Built', 'Caixa', 'Cadastro Genesis']);
  assert.deepEqual([...F.docsFaltandoArmazenamento(vazio, false, false)], ['Medições', 'As-Built', 'Caixa', 'Cadastro Genesis']);
  assert.deepEqual([...F.docsFaltandoArmazenamento(vazio, true, true)], ['Contratos', 'As-Built', 'Caixa', 'Cadastro Genesis']);
  const ok = { contratosAssinado: true, medicoesAssinadas: true, projetosAsBuilt: true, caixaArmazenada: 'Cx 1', cadastroConfirmado: true };
  assert.equal(F.docsFaltandoArmazenamento(ok, false, true).length, 0);
});

test('nova conferência vira a última e entra no histórico (máx. 30)', () => {
  const r1 = F.novaConferenciaArmazenamento({}, { data: '2026-12-01', por: 'Ana', obs: '  falta contrato ', faltando: ['Contratos'] });
  assert.equal(r1.conferenciaArmazenamento.obs, 'falta contrato');
  assert.equal(r1.conferenciasArmazenamento.length, 1);
  const cheio = { conferenciasArmazenamento: Array.from({ length: 30 }, (_, i) => ({ data: 'x' + i })) };
  const r2 = F.novaConferenciaArmazenamento(cheio, { data: '2026-12-04', por: 'Ana', faltando: [] });
  assert.equal(r2.conferenciasArmazenamento.length, 30);
  assert.equal(r2.conferenciasArmazenamento[29].data, '2026-12-04');
});
