// Testes da lógica pura do módulo de Pedidos (trecho entre as constantes do módulo e PURE-LOGIC-END do app.js).
// Rodar na pasta do projeto:  node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const ini = src.indexOf('const MUNICIPIOS_ARLAG');
const fim = src.indexOf('// ── PURE-LOGIC-END');
if (ini < 0 || fim < 0) throw new Error('Marcadores do módulo de Pedidos não encontrados no app.js');

// Funções globais do app.js usadas pela lógica pura (copiadas do topo do app.js)
const globais = `
function parseD(s){ return s? new Date(s+'T00:00:00') : null; }
function diff(a,b){ if(!a||!b) return null; return Math.round((parseD(b)-parseD(a))/86400000); }
function fmtTxt(s){ if(!s) return '—'; const[y,m,d]=s.split('-'); return d+'/'+m+'/'+y; }
`;
const exporta = `;({ TIPOS_SOLICITACAO, TIPOS_OBRA_CELESC, MOTIVO_CANC_SEM_MATRICULA,
  pedidoEhObraCelesc, pedidoExigeMatricula, bloqueioEnvioProjetoMatricula, computeStatusPedido,
  campoVerificacaoBloqueio, campoOQueVerificar, campoPendente, acoesPendentes,
  ACOES_ABERTURA_OBRA, pedidoEhAberturaObra, medida145Pendente, prazoInfo,
  ACAO_DESPACHO_CANC, ACOES_ANALISTA, PEDIDO_STATUS_LISTA, cancelamentoEfetivado, despachoCancelamentoPendente,
  bloqueioAcaoCancelamento, statusEhEncerrado,
  CANAIS_COBRANCA, pdEstrelas, pdUltimaCobranca, cobrancaInvalida, pdCmpEstrelas,
  pedidoTemAnaliseDocumental, analiseDoc1, analisesDocumentais, analiseDocAberta, ultimaAnaliseDocConcluida,
  pendenciasConsolidadas, novaAnaliseDoc, bloqueioAbrirAnaliseDoc, bloqueioConcluirAnaliseDoc, prazoAnaliseDoc,
  feedbackConsolidadoTexto, revisaoEnquadramentoPendente, analiseDocumentalOk, reanaliseAberta, arVazio, arMesclar,
  arGerarFeedback, analiseDocNome })`;
const L = vm.runInContext(globais + src.slice(ini, fim) + exporta, vm.createContext({}));

// ── Etapa 1: matrícula na triagem ─────────────────────
test('obra Celesc: Melhorias, Alimentadores e Equipamentos Especiais', () => {
  for (const t of ['Melhorias', 'Alimentadores', 'Equipamentos Especiais'])
    assert.equal(L.pedidoEhObraCelesc({ tipoSolicitacao: t }), true, t);
});

test('PVNT e demais tipos são obra cliente', () => {
  const cliente = Object.keys(L.TIPOS_SOLICITACAO).filter(t => !L.TIPOS_OBRA_CELESC.includes(t));
  assert.ok(cliente.includes('PVNT'));
  for (const t of cliente) assert.equal(L.pedidoEhObraCelesc({ tipoSolicitacao: t }), false, t);
});

test('todo tipo Celesc existe na lista de tipos de solicitação', () => {
  for (const t of L.TIPOS_OBRA_CELESC) assert.ok(L.TIPOS_SOLICITACAO[t], t);
});

test('matrícula só é exigida em obra cliente', () => {
  assert.equal(L.pedidoExigeMatricula({ tipoSolicitacao: 'Ligação nova Rural' }), true);
  assert.equal(L.pedidoExigeMatricula({ tipoSolicitacao: 'PVNT' }), true);
  assert.equal(L.pedidoExigeMatricula({ tipoSolicitacao: 'Melhorias' }), false);
  assert.equal(L.pedidoExigeMatricula({ tipoSolicitacao: '' }), false);
});

test('envio para projeto bloqueado sem resposta sobre a matrícula', () => {
  const msg = L.bloqueioEnvioProjetoMatricula({ tipoSolicitacao: 'Ligação Nova Urbana', matriculaApresentada: '' });
  assert.match(msg, /Informe se a matrícula/);
});

test('matrícula "Não" bloqueia e sugere o motivo de cancelamento', () => {
  const msg = L.bloqueioEnvioProjetoMatricula({ tipoSolicitacao: 'Ligação nova Rural', matriculaApresentada: 'nao' });
  assert.ok(msg.includes(L.MOTIVO_CANC_SEM_MATRICULA));
  assert.equal(L.MOTIVO_CANC_SEM_MATRICULA, 'Falta de documento de posse (matrícula)');
});

test('matrícula "Sim" ou "Não se aplica" libera o envio', () => {
  for (const m of ['sim', 'nao_se_aplica'])
    assert.equal(L.bloqueioEnvioProjetoMatricula({ tipoSolicitacao: 'Ligação nova Rural', matriculaApresentada: m }), null, m);
});

test('obra Celesc nunca é bloqueada pela matrícula', () => {
  assert.equal(L.bloqueioEnvioProjetoMatricula({ tipoSolicitacao: 'Melhorias', matriculaApresentada: null }), null);
});

// ── Etapa 2: verificação em campo ─────────────────────
test('"Sim" na verificação em campo exige descrever o que verificar', () => {
  assert.match(L.campoVerificacaoBloqueio({ verificacaoCampo: 'sim', reprojeto: 'nao', campoOQueVerificar: '' }), /o que deve ser verificado/);
  assert.match(L.campoVerificacaoBloqueio({ verificacaoCampo: 'sim', reprojeto: 'nao', campoOQueVerificar: '   ' }), /o que deve ser verificado/);
});

test('com a descrição preenchida, ou sem verificação, não bloqueia', () => {
  assert.equal(L.campoVerificacaoBloqueio({ verificacaoCampo: 'sim', reprojeto: 'nao', campoOQueVerificar: 'Conferir UC vizinha' }), null);
  assert.equal(L.campoVerificacaoBloqueio({ verificacaoCampo: 'nao', reprojeto: 'nao' }), null);
});

test('com reprojeto a descrição não é exigida (análise não é concluída)', () => {
  assert.equal(L.campoVerificacaoBloqueio({ verificacaoCampo: 'sim', reprojeto: 'sim', campoOQueVerificar: '' }), null);
});

test('a fila mostra o que verificar na tarefa de campo do Gerente', () => {
  const p = { acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-01', dataAberturaPedido: '2026-10-20',
    tipoSolicitacao: 'Ligação Nova Urbana', municipio: 'LAGES', checklistDocumental: [],
    verificacaoCampo: { necessaria: true, oQueVerificar: 'Conferir UC vizinha', realizadaEm: null } };
  assert.equal(L.campoPendente(p), true);
  assert.equal(L.campoOQueVerificar(p), 'Conferir UC vizinha');
  const t = L.acoesPendentes(p).find(a => a.campo);
  assert.ok(t && t.texto.includes('verificar: Conferir UC vizinha'), t && t.texto);
});

test('pedido antigo sem a descrição continua funcionando', () => {
  const p = { verificacaoCampo: { necessaria: true, realizadaEm: null } };
  assert.equal(L.campoOQueVerificar(p), '');
  assert.equal(L.campoPendente(p), true);
});

// ── Etapa 3: Medida 145 (Abertura de Obra Loteamento/IP) ──
const abertura = (acao, extra) => Object.assign({ acaoAnalista: acao, dataAberturaPedido: '2026-11-01',
  tipoSolicitacao: 'Ext. para Ilum. Pública', municipio: 'LAGES' }, extra || {});

test('as duas ações de Abertura de Obra geram o aviso da Medida 145 para o Analista', () => {
  for (const acao of L.ACOES_ABERTURA_OBRA) {
    const p = abertura(acao);
    assert.equal(L.medida145Pendente(p), true, acao);
    const t = L.acoesPendentes(p).find(a => a.medida145);
    assert.ok(t && t.resps.includes('Analista') && /Medida 145/.test(t.texto), acao);
    assert.ok(L.acoesPendentes(p).some(a => a.resps.includes('Adm_ODI')), 'tarefa do Adm_ODI continua');
  }
});

test('depois de lançada, o aviso some e só fica a tarefa do Adm_ODI', () => {
  const p = abertura('Abertura de Obra (Loteamento)', { medida145: { lancadaEm: '2026-11-30', lancadaPor: 'X' } });
  assert.equal(L.medida145Pendente(p), false);
  const acoes = L.acoesPendentes(p);
  assert.equal(acoes.some(a => a.medida145), false);
  assert.equal(acoes.length, 1);
});

test('Iluminação Pública enviada para projeto NÃO gera aviso da Medida 145', () => {
  const p = abertura('Enviado para Projeto', { dataEncaminhamentoProjetista: '2026-11-05', checklistDocumental: [] });
  assert.equal(L.pedidoEhAberturaObra(p), false);
  assert.equal(L.medida145Pendente(p), false);
  assert.equal(L.acoesPendentes(p).some(a => a.medida145), false);
});

test('status e prazo de Abertura de Obra continuam como antes', () => {
  const p = abertura('Abertura de Obra (Iluminação Pública)');
  assert.equal(L.computeStatusPedido(p), 'Encaminhado ODI – Iluminação Pública');
  assert.equal(L.prazoInfo(p).tipo, 'encerrado');
});

// ── Etapa 4: despachar para cancelamento ──────────────
const despachado = extra => Object.assign({ acaoAnalista: 'Despachado para Cancelamento', dataAberturaPedido: '2026-11-01',
  tipoSolicitacao: 'Ligação Nova Urbana', municipio: 'LAGES', motivoCancelamento: 'Ligação clandestina',
  cancelamentoDespacho: { despachadoEm: '2026-11-30', despachadoPor: 'Analista X', efetivadoEm: null } }, extra || {});

test('a nova ação existe e tem status próprio na lista de status', () => {
  assert.ok(L.ACOES_ANALISTA.includes(L.ACAO_DESPACHO_CANC));
  assert.ok(L.PEDIDO_STATUS_LISTA.includes('Aguardando Cancelamento (Gerente)'));
});

test('despachado: aguarda o Gerente da região, sem encerrar o pedido', () => {
  const p = despachado();
  assert.equal(L.computeStatusPedido(p), 'Aguardando Cancelamento (Gerente)');
  assert.equal(L.statusEhEncerrado(L.computeStatusPedido(p)), false);
  assert.equal(L.despachoCancelamentoPendente(p), true);
  const acoes = L.acoesPendentes(p);
  assert.equal(acoes.length, 1);
  assert.deepEqual([...acoes[0].resps], ['Gerente']);
  assert.equal(acoes[0].gerente, 'Jose');            // LAGES → Jose
  assert.ok(acoes[0].texto.includes('Ligação clandestina'));
});

test('efetivado pelo Gerente: pedido encerrado como cancelado e sai da fila', () => {
  const p = despachado({ cancelamentoDespacho: { despachadoEm: '2026-11-30', efetivadoEm: '2026-12-01', efetivadoPor: 'Jose' } });
  assert.equal(L.cancelamentoEfetivado(p), true);
  assert.equal(L.computeStatusPedido(p), 'Encerrado – Cancelado');
  assert.equal(L.acoesPendentes(p).length, 0);
  assert.equal(L.prazoInfo(p).tipo, 'encerrado');
});

test('despacho exige motivo', () => {
  assert.match(L.bloqueioAcaoCancelamento(null, L.ACAO_DESPACHO_CANC, '  '), /motivo/);
  assert.equal(L.bloqueioAcaoCancelamento(null, L.ACAO_DESPACHO_CANC, 'Irregular'), null);
});

test('depois de efetivado, o Analista não troca a ação', () => {
  const ex = despachado({ cancelamentoDespacho: { efetivadoEm: '2026-12-01' } });
  assert.match(L.bloqueioAcaoCancelamento(ex, 'Enviado para Projeto', ''), /já efetivado/);
  // enquanto não efetivado, pode retirar o despacho
  assert.equal(L.bloqueioAcaoCancelamento(despachado(), 'Enviado para Projeto', ''), null);
});

test('o "Cancelado" direto continua igual', () => {
  assert.equal(L.computeStatusPedido({ acaoAnalista: 'Cancelado' }), 'Encerrado – Cancelado');
  assert.equal(L.bloqueioAcaoCancelamento(null, 'Cancelado', 'x'), null);
});

// ── Etapa 5: estrela de cobrança ──────────────────────
test('estrelas somam uma por cobrança', () => {
  const p = { cobrancas: [{ em: '2026-11-01', canal: 'Loja' }, { em: '2026-11-20', canal: 'Telefone' }] };
  assert.equal(L.pdEstrelas(p), 2);
  assert.equal(L.pdUltimaCobranca(p).canal, 'Telefone');
  assert.equal(L.pdEstrelas({}), 0);
  assert.equal(L.pdUltimaCobranca({}), null);
});

test('canal obrigatório; "Outro" exige observação', () => {
  assert.deepEqual([...L.CANAIS_COBRANCA], ['Loja', 'Telefone', 'Ouvidoria', 'Outro']);
  assert.match(L.cobrancaInvalida({ canal: '' }), /canal/);
  assert.match(L.cobrancaInvalida({ canal: 'WhatsApp' }), /canal/);
  assert.match(L.cobrancaInvalida({ canal: 'Outro', obs: '' }), /Outro/);
  assert.equal(L.cobrancaInvalida({ canal: 'Outro', obs: 'E-mail para a agência' }), null);
  assert.equal(L.cobrancaInvalida({ canal: 'Ouvidoria', obs: '' }), null);
});

test('mais cobrados sobem na ordenação', () => {
  const a = { nota: 'A' }, b = { nota: 'B', cobrancas: [{}, {}] }, c = { nota: 'C', cobrancas: [{}] };
  assert.deepEqual([a, b, c].sort(L.pdCmpEstrelas).map(x => x.nota), ['B', 'C', 'A']);
});

test('estrela não altera status nem prazo', () => {
  const base = { acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-01', dataAberturaPedido: '2026-10-20',
    tipoSolicitacao: 'Ligação Nova Urbana', municipio: 'LAGES', checklistDocumental: [] };
  const comEstrela = { ...base, cobrancas: [{ em: '2026-11-25', canal: 'Loja' }] };
  assert.equal(L.computeStatusPedido(comEstrela), L.computeStatusPedido(base));
  assert.deepEqual(L.prazoInfo(comEstrela), L.prazoInfo(base));
});

// ── Etapa 6: análises documentais em rodadas ──────────
// Pedido rural enviado a projeto, com 1 documento não entregue (vermelho) e órgão pendente (não é documental).
function rural(extra) {
  const a = L.arVazio();
  Object.assign(a.matricula, { numero: '123', donos: ['Fulano'], localidade: 'Coxilha', dataAtualizacao: '2026-10-01',
    georreferenciada: 'sim', areaHa: '5', ccir: 'nao', confrontantes: ['Beltrano'] });
  Object.assign(a.solicitante, { possui: 'sim', matriculaPreenchida: 'sim', localidadePreenchida: 'sim', nomeLegivel: 'sim' });
  Object.assign(a.ambiental, { alvaraCita: 'sim', alvaraMatricula: '123', appCita: 'sim', appMatricula: '123' });
  Object.assign(a.desenho, { primeiroPonto: 'sim' });
  return Object.assign({ nota: 'N1', tipoSolicitacao: 'Ligação nova Rural', municipio: 'LAGES', acaoAnalista: 'Enviado para Projeto',
    dataAberturaPedido: '2026-11-01', dataEncaminhamentoProjetista: '2026-11-02',
    checklistDocumental: [{ documento: 'Declaração de Não APP', status: 'pendente' }, { documento: 'Matrícula Georreferenciada', status: 'entregue' }],
    orgaosLiberacao: { IMA: { liberadoEm: null } }, analiseRural: a }, extra || {});
}
function comAnalise1(extra) {
  const p = rural(extra);
  p.analiseDocumentalConcluida = true; p.analiseDocumentalEm = '2026-11-10'; p.analiseDocumentalPor = 'Maria';
  p.analisesDoc = [L.analiseDoc1(p, L.arMesclar(p.analiseRural), '2026-11-10', 'Maria')];
  return p;
}

test('só a Ligação nova Rural tem análise documental; nos demais a #Analise1 não se aplica', () => {
  assert.equal(L.pedidoTemAnaliseDocumental({ tipoSolicitacao: 'Ligação nova Rural' }), true);
  assert.equal(L.pedidoTemAnaliseDocumental({ tipoSolicitacao: 'Ligação Nova Urbana' }), false);
  assert.equal(L.analisesDocumentais({ tipoSolicitacao: 'Ligação Nova Urbana', analiseDocumentalConcluida: true }).length, 0);
});

test('#Analise1: vermelhos viram pendência, amarelos viram observação; órgão e campo ficam de fora', () => {
  const p = comAnalise1();
  const a1 = p.analisesDoc[0];
  assert.equal(L.analiseDocNome(a1), '#Analise1');
  assert.ok(a1.novas.some(i => i.nivel === 'erro' && /Declaração de Não APP/.test(i.texto)));
  assert.ok(a1.novas.some(i => i.nivel === 'obs' && /CCIR/.test(i.texto)));
  assert.equal(a1.novas.some(i => /órgão competente/.test(i.texto)), false);
  assert.ok(a1.novas.every(i => i.id && i.origem === 1));
  // o feedback completo (tela) continua mostrando o órgão
  assert.ok(L.arGerarFeedback(p, p.analiseRural).some(i => /órgão competente IMA/.test(i.t)));
});

test('pedido antigo com análise concluída vira #Analise1 sem precisar gravar', () => {
  const p = rural({ analiseDocumentalConcluida: true, analiseDocumentalEm: '2026-11-10', analiseDocumentalPor: 'Maria' });
  const l = L.analisesDocumentais(p);
  assert.equal(l.length, 1);
  assert.equal(l[0].n, 1);
  assert.equal(l[0].legado, true);
  assert.equal(l[0].concluidaPor, 'Maria');
});

test('#Analise2 traz só o que ficou em aberto, com prazo de 20 dias (parâmetro)', () => {
  const p = comAnalise1();
  assert.equal(L.bloqueioAbrirAnaliseDoc(p, ''), 'Informe o motivo da nova análise (qual documento chegou ou o que precisa ser reconferido).');
  assert.equal(L.bloqueioAbrirAnaliseDoc(p, 'Chegou a Declaração'), null);
  const a2 = L.novaAnaliseDoc(p, 'Chegou a Declaração', 'João', '2026-11-28', 20);
  assert.equal(a2.n, 2);
  assert.equal(a2.itens.length, p.analisesDoc[0].novas.length);
  assert.ok(a2.itens.every(i => i.situacao === ''));
  assert.equal(L.prazoAnaliseDoc(a2), '2026-12-18');
  assert.equal(L.prazoAnaliseDoc(p.analisesDoc[0]), null, '#Analise1 não tem esse prazo');
});

test('com #Analise2 aberta: não abre outra, entra na fila e bloqueia o enquadramento', () => {
  const p = comAnalise1({ terceirosConferido: true });
  assert.equal(L.analiseDocumentalOk(p), true);
  p.analisesDoc.push(L.novaAnaliseDoc(p, 'Doc novo', 'João', '2026-11-28', 20));
  assert.equal(L.analiseDocAberta(p).n, 2);
  assert.equal(L.reanaliseAberta(p).n, 2);
  assert.match(L.bloqueioAbrirAnaliseDoc(p, 'x'), /em andamento/);
  assert.equal(L.analiseDocumentalOk(p), false);
  const t = L.acoesPendentes(p).find(a => a.reanalise);
  assert.ok(t && /#Analise2/.test(t.texto) && t.resps.includes('Adm_ODI'));
});

test('concluir exige marcar cada pendência; resolvidas saem da situação consolidada', () => {
  const p = comAnalise1();
  const a2 = L.novaAnaliseDoc(p, 'Doc novo', 'João', '2026-11-28', 20);
  assert.match(L.bloqueioConcluirAnaliseDoc(a2), /Resolvido/);
  a2.itens.forEach(i => { i.situacao = /Declaração de Não APP/.test(i.texto) ? 'resolvido' : 'pendente'; });
  a2.novas.push({ id: '2.x', texto: 'Assinatura divergente', nivel: 'erro', origem: 2 });
  assert.equal(L.bloqueioConcluirAnaliseDoc(a2), null);
  a2.concluidaEm = '2026-12-01';
  p.analisesDoc.push(a2);
  const cons = L.pendenciasConsolidadas(p);
  assert.equal(cons.some(i => /Declaração de Não APP/.test(i.texto)), false);
  assert.ok(cons.some(i => i.texto === 'Assinatura divergente' && i.origem === 2));
  assert.equal(L.ultimaAnaliseDocConcluida(p).n, 2);
  const txt = L.feedbackConsolidadoTexto(p);
  assert.match(txt, /após a #Analise2/);
  assert.match(txt, /Pendências:[\s\S]*Assinatura divergente/);
  assert.match(txt, /Observações:/);
  // #Analise3 traz só o que continua em aberto
  const a3 = L.novaAnaliseDoc(p, 'Outro doc', 'Ana', '2026-12-05', 20);
  assert.equal(a3.n, 3);
  assert.equal(a3.itens.length, cons.length);
});

test('nova análise concluída após o enquadramento pede revisão do Gerente', () => {
  const p = comAnalise1({ terceirosConferido: true, dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true,
    dataEnquadramento: '2026-11-20' });
  assert.equal(L.computeStatusPedido(p), 'Pedido atendido – Orçamento encaminhado');
  p.analisesDoc.push(L.novaAnaliseDoc(p, 'Doc novo', 'João', '2026-11-28', 20));
  assert.equal(L.computeStatusPedido(p), 'Aguardando análise documental');
  p.analisesDoc[1].concluidaEm = '2026-12-01';
  p.revisaoEnquadramento = { pendente: true, motivo: '#Analise2 concluída em 01/12/2026' };
  assert.equal(L.revisaoEnquadramentoPendente(p), true);
  assert.equal(L.computeStatusPedido(p), 'Aguardando revisão do Enquadramento');
  const t = L.acoesPendentes(p).find(a => a.revisaoEnq);
  assert.ok(t && t.resps.includes('Gerente') && t.gerente === 'Jose');
  // prazo continua encerrado pelo enquadramento
  assert.equal(L.prazoInfo(p).tipo, 'enquadrado');
  p.revisaoEnquadramento = { ...p.revisaoEnquadramento, pendente: false, revisadoEm: '2026-12-02' };
  assert.equal(L.computeStatusPedido(p), 'Pedido atendido – Orçamento encaminhado');
});

// ── Regressão: status existente não muda ──────────────
test('status do pedido continua igual (sem ação / cancelado / enviado)', () => {
  assert.equal(L.computeStatusPedido({}), 'Analista Verificando');
  assert.equal(L.computeStatusPedido({ acaoAnalista: 'Cancelado' }), 'Encerrado – Cancelado');
  assert.equal(L.computeStatusPedido({ acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-01',
    tipoSolicitacao: 'Ligação Nova Urbana', checklistDocumental: [] }), 'Aguardando Projeto com análise documental');
});
