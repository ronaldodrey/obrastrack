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
  arGerarFeedback, analiseDocNome,
  PD_IMP_COLUNAS, pdImpMapaCab, pdImpData, pdImpSimNao, pdImpValidarLinha, pdImpLinhaVazia,
  TIPOS_OBRA_DESTINO, destinoTipo, destinoLiberado, destinoPendente, tiposObraPermitidos, bloqueioCarteira, bloqueioAbrirObra,
  PD_COLUNAS_QUADRO, pdColunasQuadro, pdDataConclusao,
  arPontosTerceiros, conferenciaTerceirosNova, terceirosNecessarios,
  terceirosConferenciaPendente, terceirosVerificacaoGerentePendente, terceirosAutoConferencia, feedbackClienteTexto, feedbackRepassePendente, prazoLimitePedido,
  documentalIncompleta, enquadradoSemDocumental,
  pdParadoPorPendencia, melhoriaProjetoEmAndamento, bloqueioMelhoriaJuntoCarteira, situacaoVinculo, cfEhMelhoria, cfTabelaMelhoria, SAP_LARGURA_LINHA, textoParaSap, textoParaHtml, pendenciasImpeditivasDestino, pedidoComPendenciaDestino })`;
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
    dataEnquadramento: '2026-11-20', checklistConcluido: true });
  assert.equal(L.computeStatusPedido(p), 'Enquadrado – com pendência', 'a #Analise1 deixou pendências (erros)');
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
  assert.equal(L.computeStatusPedido(p), 'Enquadrado – com pendência');
});

// ── Ajuste: conferência de terceiros definida na validação do projeto ──
function comTerceiros(auts, extra) {
  const p = comAnalise1(Object.assign({ analiseProjeto: { terceiros: 'sim' } }, extra || {}));
  p.analiseRural = L.arMesclar(p.analiseRural);
  p.analiseRural.terceiros = { autorizacoes: auts };
  return p;
}
test('sem autorização de terceiros = pendência; nome fora dos confrontantes = ponto de atenção', () => {
  const sem = L.arPontosTerceiros(comTerceiros([]), comTerceiros([]).analiseRural);
  assert.ok(sem.some(i => i.nivel === 'erro' && /não apresentada/.test(i.texto)));
  const p = comTerceiros([{ nome: 'Ciclano', nomeVisivel: 'sim', matriculaPreenchida: 'sim', matricula: '999', localidade: 'Coxilha' }]);
  const pts = L.arPontosTerceiros(p, p.analiseRural);
  assert.equal(pts.some(i => i.nivel === 'erro'), false);
  assert.ok(pts.some(i => i.nivel === 'obs' && /não corresponde a nenhum dos confrontantes/.test(i.texto)));
});
test('matrícula sem confrontantes: só ponto de atenção', () => {
  const p = comTerceiros([{ nome: 'Ciclano', nomeVisivel: 'sim', matriculaPreenchida: 'sim', matricula: '999' }]);
  p.analiseRural.matricula.confrontantes = [];
  const pts = L.arPontosTerceiros(p, p.analiseRural);
  assert.ok(pts.some(i => i.nivel === 'obs' && /confrontantes da matrícula não informados/.test(i.texto)));
  assert.equal(pts.some(i => i.nivel === 'erro'), false);
});
test('resultado da conferência entra na situação consolidada sem mudar prazo nem abrir análise', () => {
  const p = comTerceiros([]);
  const antesPrazo = L.prazoInfo(p);
  const tt = L.acoesPendentes(p).find(a => a.terceiros);
  assert.ok(tt && /Conferência complementar/.test(tt.texto) && tt.texto.includes(L.prazoLimitePedido(p).split('-').reverse().join('/')), tt && tt.texto);
  p.conferenciaTerceiros = L.conferenciaTerceirosNova(p, p.analiseRural, '2026-12-01', 'Maria');
  p.terceirosConferido = true;
  assert.equal(p.conferenciaTerceiros.v, 1);
  const cons = L.pendenciasConsolidadas(p);
  assert.ok(cons.some(i => i.origem === 'T' && /não apresentada/.test(i.texto)));
  assert.equal(L.analiseDocAberta(p), null, 'não abre #Analise2');
  assert.deepEqual(L.prazoInfo(p), antesPrazo, 'prazo continua o mesmo');
  assert.equal(L.acoesPendentes(p).some(a => a.terceiros), false);
});
test('ponto de terceiros levado para a #Analise2 e resolvido sai da situação', () => {
  const p = comTerceiros([]);
  p.conferenciaTerceiros = L.conferenciaTerceirosNova(p, p.analiseRural, '2026-12-01', 'Maria');
  p.terceirosConferido = true;
  const a2 = L.novaAnaliseDoc(p, 'Chegou a autorização', 'João', '2026-12-05', 20);
  assert.ok(a2.itens.some(i => i.origem === 'T'));
  a2.itens.forEach(i => { i.situacao = 'resolvido'; });
  a2.concluidaEm = '2026-12-06';
  p.analisesDoc.push(a2);
  assert.equal(L.pendenciasConsolidadas(p).some(i => i.origem === 'T'), false);
});

// ── Ajuste: ④ conferência complementar e feedback ao cliente ──
test('autorização de terceiro registrada na #Analise1 (opcional) já é comparada com os confrontantes', () => {
  const p = comAnalise1();   // Gerente ainda não definiu
  p.analiseRural.terceiros = { autorizacoes: [{ nome: 'Ciclano', nomeVisivel: 'sim', matriculaPreenchida: 'sim', matricula: '999' }] };
  assert.equal(L.terceirosNecessarios(p), false);
  assert.ok(L.arGerarFeedback(p, L.arMesclar(p.analiseRural)).some(i => /não corresponde a nenhum dos confrontantes/.test(i.t)));
  // sem autorização e sem exigência: nada de terceiros no feedback
  const q = comAnalise1();
  assert.equal(L.arGerarFeedback(q, L.arMesclar(q.analiseRural)).some(i => /terceiros/i.test(i.t)), false);
});

test('Gerente exige terceiros e a autorização já veio na #Analise1: ④ nasce concluída e o Gerente verifica com o cliente', () => {
  const p = comTerceiros([{ nome: 'Beltrano', nomeVisivel: 'sim', matriculaPreenchida: 'sim', matricula: '999' }]);
  const ch = L.terceirosAutoConferencia(p, p.analiseRural, '2026-12-01', 'Gerente X');
  assert.ok(ch && ch.terceirosConferido === true && ch.conferenciaTerceiros.auto === true);
  Object.assign(p, ch);
  assert.equal(L.terceirosConferenciaPendente(p), false);
  assert.equal(L.terceirosVerificacaoGerentePendente(p), true);
  const t = L.acoesPendentes(p).find(a => a.terceirosVerif);
  assert.ok(t && t.resps.includes('Gerente') && /pessoa correta/.test(t.texto));
  p.conferenciaTerceiros.verificacaoGerente = { pendente: false, feitaEm: '2026-12-02' };
  assert.equal(L.terceirosVerificacaoGerentePendente(p), false);
});

test('sem autorização na #Analise1: ④ fica pendente para Adm_ODI/Estagiário com o prazo do enquadramento', () => {
  const p = comTerceiros([]);
  assert.equal(L.terceirosAutoConferencia(p, p.analiseRural, '2026-12-01', 'X'), null);
  assert.equal(L.terceirosConferenciaPendente(p), true);
  const t = L.acoesPendentes(p).find(a => a.terceiros);
  assert.ok(t.resps.includes('Adm_ODI') && t.resps.includes('Estagiário'));
});

test('a ④ não bloqueia o enquadramento e a tarefa continua depois dele', () => {
  const p = comTerceiros([], { dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true, checklistConcluido: true });
  assert.equal(L.analiseDocumentalOk(p), true);
  assert.equal(L.computeStatusPedido(p), 'Aguardando Enquadramento');
  p.dataEnquadramento = '2026-11-20';
  const t = L.acoesPendentes(p).find(a => a.terceiros);
  assert.ok(t && /já enquadrado/.test(t.texto));
});

test('feedback ao cliente: só documental + órgãos; campo fica de fora', () => {
  const p = comAnalise1({ dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true, dataEnquadramento: '2026-11-20',
    verificacaoCampo: { necessaria: true, oQueVerificar: 'UC vizinha', realizadaEm: null } });
  const txt = L.feedbackClienteTexto(p);
  assert.match(txt, /situação documental/);
  assert.match(txt, /Pendências:[\s\S]*Declaração de Não APP/);
  assert.match(txt, /Observações:/);
  assert.match(txt, /órgão competente: IMA \(aguardando liberação\)/);
  assert.equal(/campo/i.test(txt), false);
});

test('feedback inclui "terceiros em conferência" e o repasse volta a ficar pendente quando o texto muda', () => {
  const p = comTerceiros([], { dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true, dataEnquadramento: '2026-11-20' });
  assert.match(L.feedbackClienteTexto(p), /terceiros: em conferência/);
  assert.equal(L.feedbackRepassePendente(p), true);
  assert.ok(L.acoesPendentes(p).some(a => a.feedback && a.resps.includes('Gerente')));
  p.feedbackCliente = { repassadoEm: '2026-11-20', texto: L.feedbackClienteTexto(p) };
  assert.equal(L.feedbackRepassePendente(p), false);
  // conferência concluída depois → texto muda → repassar de novo
  p.conferenciaTerceiros = L.conferenciaTerceirosNova(p, p.analiseRural, '2026-12-01', 'Maria'); p.terceirosConferido = true;
  assert.equal(L.feedbackRepassePendente(p), true);
  assert.match(L.feedbackClienteTexto(p), /não apresentada/);
});

test('feedback de pedido cancelado é o motivo; antes do enquadramento não há repasse pendente', () => {
  assert.equal(L.feedbackClienteTexto({ nota: 'C1', acaoAnalista: 'Cancelado', motivoCancelamento: 'Desistência' }), 'Pedido C1 — cancelado.\nMotivo: Desistência.');
  assert.equal(L.feedbackRepassePendente(comAnalise1()), false);
  const u = { nota: 'U1', tipoSolicitacao: 'Ligação Nova Urbana', checklistDocumental: [{ documento: 'RG', status: 'pendente' }] };
  assert.match(L.feedbackClienteTexto(u), /Documento não entregue: RG/);
});

// ── Ajuste: enquadrar sem a análise documental completa (registrado e contabilizado) ──
test('lista o que falta da parte documental', () => {
  const r = rural();   // rural enviado, checklist com pendência e sem #Analise1
  assert.deepEqual([...L.documentalIncompleta(r)], ['Checklist documental não concluído', '#Analise1 (análise documental detalhada) não concluída']);
  const u = { tipoSolicitacao: 'Ligação Nova Urbana', checklistDocumental: [] };
  assert.deepEqual([...L.documentalIncompleta(u)], [], 'sem itens no checklist = dispensado');
  const c = comAnalise1({ checklistConcluido: true });
  assert.deepEqual([...L.documentalIncompleta(c)], []);
  c.analisesDoc.push(L.novaAnaliseDoc(c, 'doc novo', 'X', '2026-12-01', 20));
  assert.deepEqual([...L.documentalIncompleta(c)], ['#Analise2 em andamento']);
});

test('enquadrado sem a documental: fica marcado, o trabalho documental segue na fila e no quadro', () => {
  const p = rural({ dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true, dataEnquadramento: '2026-11-20',
    enquadramentoSemDoc: { pendencias: ['#Analise1 (análise documental detalhada) não concluída'], em: '2026-11-20' } });
  assert.equal(L.enquadradoSemDocumental(p), true);
  assert.equal(L.computeStatusPedido(p), 'Aguardando análise documental');
  assert.equal(L.prazoInfo(p).tipo, 'enquadrado', 'o prazo para no enquadramento');
  const t = L.acoesPendentes(p).find(a => a.semDoc);
  assert.ok(t && /já enquadrado sem ela/.test(t.texto) && t.resps.includes('Adm_ODI'));
  assert.ok(L.acoesPendentes(p).some(a => /checklist/.test(a.texto)));
  assert.ok([...L.pdColunasQuadro(p)].includes('documentos'));
});

test('depois de concluir a documental, o registro continua (para a contagem) mas sai da fila', () => {
  const p = comAnalise1({ checklistConcluido: true, dataRetornoProjetista: '2026-11-15', validacaoGerenteOk: true, dataEnquadramento: '2026-11-20',
    enquadramentoSemDoc: { pendencias: ['Checklist documental não concluído'], em: '2026-11-20' } });
  assert.equal(L.enquadradoSemDocumental(p), true);
  assert.deepEqual([...L.documentalIncompleta(p)], []);
  assert.equal(L.acoesPendentes(p).some(a => a.semDoc || /checklist/.test(a.texto)), false);
  assert.notEqual(L.computeStatusPedido(p), 'Aguardando análise documental');
});

// ── Etapa 7: importação por planilha ──────────────────
const ctxImp = (notasSistema = []) => ({ notasSistema: new Set(notasSistema), notasArquivo: new Set(), hoje: '2026-12-01' });
const linhaOk = extra => Object.assign({ nota: '400820313', tipo: 'ligacao nova rural', abertura: '05/11/2026', municipio: 'Lages',
  orgaoPublico: 'Não', matricula: 'Sim', acao: 'Enviado para Projeto', dataAcao: '', projetista: 'tonimar',
  encaminhamento: '10/11/2026', equipRef: '123456', escopo: 'Extensão MT', retorno: '', motivoCanc: '', m34: '', obs: '' }, extra || {});

test('cabeçalho do modelo é reconhecido mesmo sem acento, "*" e parênteses', () => {
  const m = L.pdImpMapaCab(L.PD_IMP_COLUNAS.map(c => c[1]));
  assert.equal(Object.keys(m).length, L.PD_IMP_COLUNAS.length);
  const m2 = L.pdImpMapaCab(['NOTA', 'tipo de solicitacao', 'Data de abertura', 'MUNICIPIO', 'Coluna qualquer']);
  assert.deepEqual(Object.values(m2), ['nota', 'tipo', 'abertura', 'municipio']);
});

test('datas: dd/mm/aaaa, aaaa-mm-dd e número do Excel; data inválida dá erro', () => {
  assert.equal(L.pdImpData('05/11/2026').v, '2026-11-05');
  assert.equal(L.pdImpData('2026-11-05').v, '2026-11-05');
  assert.equal(L.pdImpData(46331).v, '2026-11-05');   // 05/11/2026 no Excel
  assert.equal(L.pdImpData('').v, null);
  assert.equal(L.pdImpData('31/02/2026').erro, true);
  assert.equal(L.pdImpData('ontem').erro, true);
});

test('Sim/Não/Não se aplica', () => {
  assert.equal(L.pdImpSimNao('sim'), 'sim');
  assert.equal(L.pdImpSimNao('NÃO'), 'nao');
  assert.equal(L.pdImpSimNao('não se aplica'), 'nao_se_aplica');
  assert.equal(L.pdImpSimNao(''), '');
  assert.equal(L.pdImpSimNao('talvez'), null);
});

test('linha completa entra já na etapa certa, com nomes padronizados', () => {
  const v = L.pdImpValidarLinha(linhaOk(), ctxImp());
  assert.deepEqual([...v.erros], []);
  assert.equal(v.dados.tipoSolicitacao, 'Ligação nova Rural');
  assert.equal(v.dados.municipio, 'LAGES');
  assert.equal(v.dados.projetista, 'Tonimar');
  assert.equal(v.dados.dataAcaoAnalista, '2026-11-10');
  assert.equal(v.dados.equipamentoRef, 123456);
  assert.equal(L.computeStatusPedido({ ...v.dados, checklistDocumental: [] }), 'Aguardando Projeto sem análise documental');
  const r = L.pdImpValidarLinha(linhaOk({ retorno: '20/11/2026' }), ctxImp());
  assert.equal(L.computeStatusPedido({ ...r.dados, checklistDocumental: [] }), 'Aguardando análise documental');
});

test('nota repetida no sistema ou na planilha é recusada', () => {
  assert.match(L.pdImpValidarLinha(linhaOk(), ctxImp(['400820313'])).erros.join(), /já existe no sistema/);
  const ctx = ctxImp(); ctx.notasArquivo.add('400820313');
  assert.match(L.pdImpValidarLinha(linhaOk(), ctx).erros.join(), /repetida na planilha/);
});

test('erros: obrigatórios, valores fora da lista, datas fora de ordem ou no futuro', () => {
  const e = L.pdImpValidarLinha({ nota: '', tipo: 'Xyz', abertura: '', municipio: 'Florianópolis' }, ctxImp()).erros.join(' | ');
  assert.match(e, /Nota não informada/); assert.match(e, /não reconhecido/); assert.match(e, /abertura não informada/); assert.match(e, /não é da ARLAG/);
  assert.match(L.pdImpValidarLinha(linhaOk({ projetista: '' }), ctxImp()).erros.join(), /sem projetista/);
  assert.match(L.pdImpValidarLinha(linhaOk({ encaminhamento: '01/11/2026' }), ctxImp()).erros.join(), /antes da abertura/);
  assert.match(L.pdImpValidarLinha(linhaOk({ abertura: '05/01/2027' }), ctxImp()).erros.join(), /no futuro/);
  assert.match(L.pdImpValidarLinha(linhaOk({ matricula: 'Não' }), ctxImp()).erros.join(), /matrícula "Não"/);
  assert.match(L.pdImpValidarLinha(linhaOk({ acao: 'Cancelado', motivoCanc: '' }), ctxImp()).erros.join(), /sem o motivo/);
});

test('avisos não impedem a importação', () => {
  const v = L.pdImpValidarLinha(linhaOk({ equipRef: '', escopo: '', projetista: 'Fulano' }), ctxImp());
  assert.equal(v.erros.length, 0);
  assert.ok(v.avisos.some(a => /equipamento/.test(a)) && v.avisos.some(a => /escopo/.test(a)) && v.avisos.some(a => /não está na lista/.test(a)));
});

test('sem ação do analista, cancelado, despacho e Medida 34', () => {
  const sem = L.pdImpValidarLinha(linhaOk({ acao: '', projetista: '', encaminhamento: '', equipRef: '', escopo: '' }), ctxImp());
  assert.equal(sem.erros.length, 0);
  assert.equal(L.computeStatusPedido(sem.dados), 'Analista Verificando');
  const canc = L.pdImpValidarLinha(linhaOk({ acao: 'cancelado', motivoCanc: 'Desistência', projetista: '', encaminhamento: '', equipRef: '', escopo: '' }), ctxImp());
  assert.equal(L.computeStatusPedido(canc.dados), 'Encerrado – Cancelado');
  assert.equal(canc.dados.dataAcaoAnalista, '2026-11-05');   // sem data da ação: usa a abertura
  const desp = L.pdImpValidarLinha(linhaOk({ acao: 'Despachado para Cancelamento', motivoCanc: 'Irregular', projetista: '', encaminhamento: '', equipRef: '', escopo: '' }), ctxImp());
  assert.equal(L.computeStatusPedido(desp.dados), 'Aguardando Cancelamento (Gerente)');
  const m = L.pdImpValidarLinha(linhaOk({ m34: '15/11/2026' }), ctxImp());
  assert.equal(m.dados.medida34Analista[0].inicio, '2026-11-15');
  assert.equal(m.dados.medida34Analista[0].fim, null);
});

test('obra Celesc ignora a coluna de matrícula; linha vazia é pulada', () => {
  const v = L.pdImpValidarLinha(linhaOk({ tipo: 'Melhorias', matricula: 'Não' }), ctxImp());
  assert.equal(v.erros.length, 0);
  assert.equal(v.dados.matriculaApresentada, null);
  assert.equal(L.pdImpLinhaVazia({ nota: '', tipo: '  ' }), true);
  assert.equal(L.pdImpLinhaVazia({ nota: '1' }), false);
});

// ── Etapa 8: destino do pedido ────────────────────────
const enquadrado = extra => Object.assign({ nota: 'E1', tipoSolicitacao: 'Ligação Nova Urbana', municipio: 'LAGES',
  acaoAnalista: 'Enviado para Projeto', dataAberturaPedido: '2026-10-01', dataEncaminhamentoProjetista: '2026-10-02',
  checklistDocumental: [], dataRetornoProjetista: '2026-10-10', validacaoGerenteOk: true, dataEnquadramento: '2026-10-20', equipamentoRef: 18758 }, extra || {});

test('destino só depois do enquadramento; vira tarefa do Gerente da região', () => {
  assert.equal(L.destinoLiberado(enquadrado({ dataEnquadramento: null })), false);
  const p = enquadrado();
  assert.equal(L.destinoLiberado(p), true);
  assert.equal(L.destinoPendente(p), true);
  const t = L.acoesPendentes(p).find(a => a.destino);
  assert.ok(t && t.resps.includes('Gerente') && t.gerente === 'Jose');
  assert.equal(L.computeStatusPedido(p), 'Pedido atendido – Orçamento encaminhado');
});

test('com análise documental aberta ou revisão pendente o destino espera', () => {
  const p = enquadrado({ tipoSolicitacao: 'Ligação nova Rural', analiseDocumentalConcluida: true, terceirosConferido: true,
    analisesDoc: [{ n: 1, concluidaEm: '2026-10-05', itens: [], novas: [] }, { n: 2, abertaEm: '2026-10-25', itens: [], novas: [], concluidaEm: null }] });
  assert.equal(L.destinoLiberado(p), false);
  const r = enquadrado({ revisaoEnquadramento: { pendente: true } });
  assert.equal(L.destinoLiberado(r), false);
});

test('Carteira de Obras Futuras exige USC inteiro e muda o status', () => {
  const p = enquadrado();
  assert.match(L.bloqueioCarteira(p, ''), /USC/);
  assert.match(L.bloqueioCarteira(p, '0'), /USC/);
  assert.match(L.bloqueioCarteira(p, '2,5'), /USC/);
  assert.equal(L.bloqueioCarteira(p, '3'), null);
  const c = { ...p, destino: { tipo: 'carteira', usc: 3 } };
  assert.equal(L.computeStatusPedido(c), 'Carteira de Obras Futuras');
  assert.equal(L.destinoPendente(c), false);
  assert.equal(L.destinoLiberado(c), true, 'da carteira ainda pode virar obra');
  assert.equal(L.prazoInfo(c).tipo, 'enquadrado');
});

test('Carteira Futura exige equipamento de referência e não entra duas vezes', () => {
  assert.match(L.bloqueioCarteira(enquadrado({ equipamentoRef: null }), '3'), /Equipamento de Referência/);
  assert.match(L.bloqueioCarteira(enquadrado({ destino: { tipo: 'carteira', usc: 3 } }), '3'), /já está na Carteira/);
  assert.equal(L.bloqueioCarteira(enquadrado(), '3'), null);
});

test('tipos de obra: cliente RD R1/R2 ou ODI; Celesc sempre RD R2; Loteamento/IP ODI', () => {
  assert.deepEqual([...L.tiposObraPermitidos(enquadrado())], ['R1', 'R2', 'ODI']);
  assert.deepEqual([...L.tiposObraPermitidos(enquadrado({ tipoSolicitacao: 'PVNT' }))], ['R1', 'R2', 'ODI']);
  assert.deepEqual([...L.tiposObraPermitidos(enquadrado({ tipoSolicitacao: 'Melhorias' }))], ['R2']);
  assert.deepEqual([...L.tiposObraPermitidos({ acaoAnalista: 'Abertura de Obra (Loteamento)' })], ['ODI']);
  assert.match(L.bloqueioAbrirObra(enquadrado({ tipoSolicitacao: 'Melhorias' }), 'ODI'), /sempre RD — R2/);
  assert.equal(L.bloqueioAbrirObra(enquadrado({ tipoSolicitacao: 'Melhorias' }), 'R2'), null);
  assert.equal(L.TIPOS_OBRA_DESTINO.R2, 'RD — R2');
});

test('obra aberta: status "Obra aberta", sem tarefas e não abre outra', () => {
  const p = enquadrado({ destino: { tipo: 'obra', obraId: 'x', obraNumero: '2026-010', tipoObra: 'R1', em: '2026-11-01' } });
  assert.equal(L.computeStatusPedido(p), 'Obra aberta');
  assert.equal(L.acoesPendentes(p).some(a => a.destino), false);
  assert.match(L.bloqueioAbrirObra(p, 'R1'), /já tem obra/);
  assert.equal(L.prazoInfo(p).tipo, 'enquadrado');
});

test('Abertura de Obra (Loteamento/IP): ODI direto; ao abrir a obra a tarefa do Adm_ODI some', () => {
  const p = { acaoAnalista: 'Abertura de Obra (Iluminação Pública)', dataAberturaPedido: '2026-11-01', tipoSolicitacao: 'Ext. para Ilum. Pública',
    municipio: 'URUBICI', medida145: { lancadaEm: '2026-11-02' } };
  assert.equal(L.destinoLiberado(p), true);
  assert.equal(L.destinoPendente(p), false, 'não pede carteira');
  assert.match(L.bloqueioCarteira(p, '3'), /direto para obra ODI/);
  assert.ok(L.acoesPendentes(p).some(a => a.resps.includes('Adm_ODI')));
  const o = { ...p, destino: { tipo: 'obra', tipoObra: 'ODI', em: '2026-11-05' } };
  assert.equal(L.computeStatusPedido(o), 'Obra aberta');
  assert.equal(L.acoesPendentes(o).length, 0);
  assert.equal(L.prazoInfo(o).tipo, 'encerrado');
});

// ── Etapa 9: Quadro (Kanban) ──────────────────────────
test('colunas do quadro acompanham as ações registradas', () => {
  const col = p => [...L.pdColunasQuadro(p)];
  assert.deepEqual(col({ dataAberturaPedido: '2026-11-01' }), ['triagem']);
  const env = { acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-02', dataAberturaPedido: '2026-11-01',
    tipoSolicitacao: 'Ligação Nova Urbana', municipio: 'LAGES', checklistDocumental: [{ documento: 'X', status: 'pendente' }] };
  assert.deepEqual(col(env), ['checklist', 'projetista'], 'pode estar em mais de uma coluna');
  const ret = { ...env, checklistDocumental: [], dataRetornoProjetista: '2026-11-10' };
  assert.deepEqual(col(ret), ['analiseProjeto']);
  const val = { ...ret, validacaoGerenteOk: true, orgaosLiberacao: { IMA: { liberadoEm: null } } };
  assert.deepEqual(col(val), ['orgaosCampo', 'enquadramento']);
  const enq0 = { ...ret, validacaoGerenteOk: true, dataEnquadramento: '2026-11-20' };
  assert.deepEqual(col(enq0), ['enquadramento', 'destino'], 'feedback ainda não repassado');
  const enq = { ...enq0, feedbackCliente: { repassadoEm: '2026-11-20', texto: L.feedbackClienteTexto(enq0) } };
  assert.deepEqual(col(enq), ['destino']);
  assert.deepEqual(col({ ...enq, destino: { tipo: 'carteira', usc: 2 } }), ['destino']);
  assert.deepEqual(col({ ...enq, destino: { tipo: 'obra', em: '2026-11-25' } }), ['concluidos']);
  assert.deepEqual(col({ acaoAnalista: 'Cancelado' }), ['concluidos']);
  assert.deepEqual(col({ acaoAnalista: 'Despachado para Cancelamento', cancelamentoDespacho: {} }), ['triagem']);
  assert.deepEqual(col({ acaoAnalista: 'Abertura de Obra (Loteamento)' }), ['destino']);
  assert.deepEqual(col({ ...enq, revisaoEnquadramento: { pendente: true } }), ['enquadramento']);
  assert.deepEqual(col({ ...enq, tipoSolicitacao: 'Ligação nova Rural', analiseDocumentalConcluida: true, analiseProjeto: { terceiros: 'sim' } }), ['documentos', 'enquadramento'], 'terceiros pendente (impede o destino) depois do enquadramento: Documentos + feedback mudou (repassar de novo)');
});

test('todas as colunas existem e a data de conclusão é a do fato que encerrou', () => {
  assert.deepEqual([...L.PD_COLUNAS_QUADRO.map(c => c[0])], ['triagem', 'checklist', 'documentos', 'projetista', 'analiseProjeto', 'orgaosCampo', 'enquadramento', 'pendencia', 'destino', 'concluidos']);
  assert.equal(L.pdDataConclusao({ destino: { tipo: 'obra', em: '2026-11-25' } }), '2026-11-25');
  assert.equal(L.pdDataConclusao({ cancelamentoDespacho: { efetivadoEm: '2026-11-03' }, dataAcaoAnalista: '2026-11-01' }), '2026-11-03');
  assert.equal(L.pdDataConclusao({ acaoAnalista: 'Cancelado', dataAcaoAnalista: '2026-11-01' }), '2026-11-01');
});

// ── Regressão: status existente não muda ──────────────
test('status do pedido continua igual (sem ação / cancelado / enviado)', () => {
  assert.equal(L.computeStatusPedido({}), 'Analista Verificando');
  assert.equal(L.computeStatusPedido({ acaoAnalista: 'Cancelado' }), 'Encerrado – Cancelado');
  assert.equal(L.computeStatusPedido({ acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-01',
    tipoSolicitacao: 'Ligação Nova Urbana', checklistDocumental: [] }), 'Aguardando Projeto com análise documental');
});

// ── Cópia do feedback: SAP (72 colunas) e Word ───────
test('SAP: nenhuma linha passa de 72 colunas, palavras não são cortadas e itens começam em linha nova', () => {
  const txt = 'Pedido teste final — situação documental\nPendências:\n• Matrícula citada em Alvará de construção (12312314) difere da matrícula apresentada (1234).\n• Documento não entregue: Documentos do solicitante.';
  const out = L.textoParaSap(txt);
  const linhas = out.split('\r\n');
  for (const l of linhas) assert.equal(l.length, L.SAP_LARGURA_LINHA, JSON.stringify(l));
  const t = linhas.map(l => l.trimEnd());
  assert.equal(t[0], 'Pedido teste final - situação documental');
  assert.equal(t[1], 'Pendências:');
  assert.ok(t[2].startsWith('- Matrícula citada'));
  assert.ok(t[3].startsWith('  '), 'continuação do item recuada');
  assert.ok(t[4].startsWith('- Documento não entregue'));
  // nenhuma palavra perdida
  assert.equal(t.join(' ').replace(/\s+/g, ' '), txt.replace(/—/g, '-').replace(/•/g, '-').replace(/\s+/g, ' '));
  assert.ok(!/[—•]/.test(out));
});

test('SAP: palavra maior que a linha é quebrada sem perder caracteres', () => {
  const w = 'x'.repeat(100);
  const t = L.textoParaSap(w).split('\r\n').map(l => l.trimEnd());
  assert.equal(t.join(''), w);
  assert.ok(t.every(l => l.length <= 72));
});

test('Word: título e "Pendências:" em negrito, itens viram lista', () => {
  const h = L.textoParaHtml('Pedido 1 — situação documental\nPendências:\n• A <b>\n• B');
  assert.ok(h.includes('<p><b>Pedido 1 — situação documental</b></p>'));
  assert.ok(h.includes('<p><b>Pendências:</b></p><ul><li>A &lt;b&gt;</li><li>B</li></ul>'));
});

// ── Destino só sem pendência ──────────────────────────
test('pendência documental impede o destino e o pedido vai para "Com pendência"', () => {
  const p = enquadrado({ checklistConcluido: true, checklistDocumental: [{ documento: 'RG', status: 'pendente' }] });
  assert.deepEqual([...L.pendenciasImpeditivasDestino(p)], ['Documento não entregue: RG']);
  assert.equal(L.computeStatusPedido(p), 'Enquadrado – com pendência');
  assert.equal(L.destinoPendente(p), false, 'não vira tarefa de destino');
  assert.equal(L.pedidoComPendenciaDestino(p), true);
  assert.match(L.bloqueioCarteira(p, 3), /pendência/);
  assert.match(L.bloqueioAbrirObra(p, 'R1'), /pendência/);
  assert.ok(L.PEDIDO_STATUS_LISTA.includes('Enquadrado – com pendência'));
  // entregue o documento: libera
  const ok = enquadrado({ checklistConcluido: true, checklistDocumental: [{ documento: 'RG', status: 'entregue' }] });
  assert.equal(L.pendenciasImpeditivasDestino(ok).length, 0);
  assert.equal(L.bloqueioCarteira(ok, 3), null);
  assert.equal(L.pedidoComPendenciaDestino(ok), false);
});

test('rural: só os erros da última análise impedem; observações não', () => {
  const base = { tipoSolicitacao: 'Ligação nova Rural', checklistConcluido: true, analiseDocumentalConcluida: true };
  const comErro = enquadrado({ ...base, analisesDoc: [{ n: 1, concluidaEm: '2026-10-05', itens: [], novas: [
    { id: 'a', texto: 'Matrícula difere', nivel: 'erro' }, { id: 'b', texto: 'Matrícula antiga', nivel: 'aviso' }] }] });
  assert.deepEqual([...L.pendenciasImpeditivasDestino(comErro)], ['Matrícula difere']);
  const soObs = enquadrado({ ...base, analisesDoc: [{ n: 1, concluidaEm: '2026-10-05', itens: [], novas: [
    { id: 'b', texto: 'Matrícula antiga', nivel: 'aviso' }] }] });
  assert.equal(L.pendenciasImpeditivasDestino(soObs).length, 0);
  assert.equal(L.bloqueioCarteira(soObs, 2), null);
});

test('Abertura de Obra (Loteamento/IP) não passa pela regra de pendência', () => {
  assert.equal(L.pendenciasImpeditivasDestino({ acaoAnalista: 'Abertura de Obra (Loteamento)' }).length, 0);
});

// ── Autorização do solicitante assinada por quem não é dono ──
test('autorização do solicitante assinada por quem não é proprietário vira pendência', () => {
  const a = L.arVazio();
  a.matricula.donos = ['João da Silva']; a.matricula.numero = '1234';
  a.solicitante.possui = 'sim'; a.solicitante.assinantes = ['Pedro Souza'];
  const f = L.arGerarFeedback({ tipoSolicitacao: 'Ligação nova Rural' }, a);
  assert.ok(f.some(i => i.n === 'erro' && /assinada por Pedro Souza, que não consta como proprietário/.test(i.t)));
  a.solicitante.assinantes = ['JOAO DA SILVA'];
  assert.equal(L.arGerarFeedback({ tipoSolicitacao: 'Ligação nova Rural' }, a).some(i => /não consta/.test(i.t)), false);
  a.solicitante.assinantes = [];
  assert.ok(L.arGerarFeedback({ tipoSolicitacao: 'Ligação nova Rural' }, a).some(i => /Informe quem assinou/.test(i.t)));
});

// ── Quadro: Conferência do checklist × Análise documental × Pedidos com pendência ──
test('checklist e análise documental em colunas separadas; enquadrado com pendência vai para "Pedidos com pendência"', () => {
  const col = p => [...L.pdColunasQuadro(p)];
  const rural = { acaoAnalista: 'Enviado para Projeto', dataEncaminhamentoProjetista: '2026-11-02', dataAberturaPedido: '2026-11-01',
    tipoSolicitacao: 'Ligação nova Rural', municipio: 'LAGES', checklistDocumental: [{ documento: 'X', status: 'pendente' }], dataRetornoProjetista: '2026-11-10', validacaoGerenteOk: true };
  assert.deepEqual(col(rural), ['checklist', 'documentos']);
  assert.deepEqual(col({ ...rural, checklistConcluido: true }), ['documentos']);
  // enquadrado com pendência do cliente, feedback ainda não repassado: só "Pedidos com pendência"
  const pend = { ...rural, checklistConcluido: true, analiseDocumentalConcluida: true, dataEnquadramento: '2026-11-20',
    analisesDoc: [{ n: 1, concluidaEm: '2026-11-12', itens: [], novas: [{ id: '1.1', texto: 'Matrícula difere', nivel: 'erro' }] }] };
  assert.equal(L.pdParadoPorPendencia(pend), true);
  assert.deepEqual(col(pend), ['pendencia']);
  // abriu a #Analise2: volta para "Análise documental"
  const a2 = { ...pend, analisesDoc: [...pend.analisesDoc, { n: 2, abertaEm: '2026-11-25', itens: [], novas: [], concluidaEm: null }] };
  assert.equal(L.pdParadoPorPendencia(a2), false);
  assert.ok(col(a2).includes('documentos'));
  assert.equal(col(a2).includes('pendencia'), false);
  // pendência resolvida: vai para Destino
  const ok = { ...pend, analisesDoc: [{ n: 1, concluidaEm: '2026-11-12', itens: [], novas: [] }], feedbackCliente: null };
  assert.ok(col(ok).includes('destino'));
  assert.equal(col(ok).includes('pendencia'), false);
});

// ── Pedido cliente × melhoria vinculada ───────────────
test('melhoria com projeto em andamento pode ir para a Carteira junto com o cliente', () => {
  const pm = { nota: 'M-1', tipoSolicitacao: 'Melhorias', acaoAnalista: 'Enviado para Projeto', dataAberturaPedido: '2026-11-01',
    dataEncaminhamentoProjetista: '2026-11-02', checklistDocumental: [], pedidoOrigem: { id: 'c1', nota: '1' } };
  assert.equal(L.melhoriaProjetoEmAndamento(pm), true, 'sem enquadramento = projeto em andamento');
  assert.equal(L.bloqueioMelhoriaJuntoCarteira(pm), null, 'não segura: entra com a observação');
  const pronta = { ...pm, dataRetornoProjetista: '2026-11-10', validacaoGerenteOk: true, dataEnquadramento: '2026-11-20' };
  assert.equal(L.melhoriaProjetoEmAndamento(pronta), false);
  assert.match(L.bloqueioMelhoriaJuntoCarteira({ ...pm, destino: { tipo: 'carteira' } }), /já está na Carteira/);
  assert.match(L.bloqueioMelhoriaJuntoCarteira({ ...pm, destino: { tipo: 'obra', obraNumero: '9' } }), /já tem obra/);
  assert.match(L.bloqueioMelhoriaJuntoCarteira({ ...pm, acaoAnalista: 'Cancelado' }), /encerrado/);
  assert.match(L.situacaoVinculo({ ...pm, destino: { tipo: 'carteira' } }), /Carteira Futura \(projeto em andamento\)/);
  assert.equal(L.situacaoVinculo({ ...pm, destino: { tipo: 'obra', obraNumero: '77' } }), 'obra aberta nº 77');
});

test('Carteira Futura: melhoria fica na tabela do cliente até o cliente virar obra', () => {
  assert.equal(L.cfEhMelhoria({ categoria: 'melhoria' }), true);
  assert.equal(L.cfEhMelhoria({ nota: '1' }), false, 'itens antigos são da fila de clientes');
  assert.equal(L.cfTabelaMelhoria({ categoria: 'melhoria' }), 'cliente');
  assert.equal(L.cfTabelaMelhoria({ categoria: 'melhoria', clienteObraNumero: '123' }), 'execucao');
});
