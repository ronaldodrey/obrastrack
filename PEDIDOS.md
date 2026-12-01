# Módulo Gerenciamento de Pedidos (SPPC_ARLAG)

Documento de referência para o Claude Code. Reúne as regras do módulo e as melhorias em discussão.
Origem: conversas de desenho com o Ronaldo (nov/2026). O código manda: antes de implementar,
confira no `app.js` o que já existe e diga o que encontrou.

## Regras de trabalho neste módulo
- O sistema de obras existente deve continuar funcionando exatamente como está.
- Implementar por etapas pequenas. Explicar o que entendeu e esperar confirmação antes de cada etapa.
- Localização no código: `app.js`, entre os comentários "MÓDULO: GERENCIAMENTO DE PEDIDOS" e "MAPA DA REDE".
- A lógica pura fica entre `PURE-LOGIC-START` e `PURE-LOGIC-END`, para poder ser testada no Node. Manter esse padrão.
- Mudanças em `firestore.rules` devem ser explicadas antes (segurança por perfil).

## Perfis
- **Analista** (perfil novo): abre o pedido (tipo R1/R2, município, prazo), decide a ação.
- **Estagiário**: checklist documental e pré-análise do projeto devolvido.
- **Gerente**: valida o projeto por grupo de municípios; tem acesso a tudo que os outros perfis fazem.
- **Adm_ODI**: análise documental só de Ligação Nova Rural; classifica em 1º ou 2º Ponto.
- Analista e Gerente podem apagar um pedido.

## Fluxo em 5 etapas
Sub-abas: Minha fila, Todos, Projetos a pagar, Dashboards.
Dashboards: analista, projetistas, estagiário/Adm_ODI, supervisores, documentos faltantes por cidade.

## Ação do Analista
- Prazo máximo de 15 dias corridos da abertura para decidir (encaminhar para projeto ou liberar sem obra).
- Ações terminais: "Enviado para Projeto" (segue o fluxo), "Liberado sem Obra" e "Cancelado" (encerram o pedido),
  "Abertura de Obra (Loteamento/Iluminação Pública)" (vai para o Adm_ODI como obra ODI).
- Ao enviar para projeto, vincular o Equipamento de Referência (mesmo campo das obras). Serve para avisar
  de obras em andamento na mesma chave e estimar a distância do projetista a partir da base de Lages
  (fator de estrada 1,3, a ajustar).
- Pode marcar que o pedido envolve município/órgão público, o que adiciona o item "Ofício" ao checklist.

## Prazos regulatórios (a partir da abertura)
- 30 dias: pedidos de clientes.
- 45 dias: Iluminação Pública e Remoção e Deslocamento.
- 60 dias: Melhorias (obras Celesc).
- **Medida 34**: campo à parte (liga/desliga a qualquer momento) que pausa os prazos, inclusive o de 15 dias do Analista.
  Analista e Gerente têm campo e histórico independentes.

## Checklist documental
- Ligação nova Rural: Declaração de Não APP, Autorização de Passagem do Solicitante,
  Autorização de Passagem de Terceiros, Matrícula Georreferenciada.
- Demais tipos: sem checklist padrão ainda; editável pelo Gerente.
- Checklist concluído com documento pendente: aviso vermelho "Pendência Documental" na lista e dentro do pedido.

## Projeto, pré-análise e pagamento
- Estagiário faz pré-análise do projeto devolvido (materiais orçados corretamente; km de rede MT/BT projetada e retirada).
  Não bloqueia a análise do Gerente e não se repete em reprojeto.
- Analista marca o projeto como pago após a análise do Gerente. Reprojeto pode ou não gerar novo pagamento (caso a caso).
  Projetos não pagos exportam para Excel.
- Verificação em campo: confirmada pelo Gerente com texto de feedback. Matrícula atualizada há mais de 1 ano gera aviso.
  Pode haver várias autorizações de passagem de terceiros, comparadas com os confrontantes.

## Ligação Nova Rural: análise documental (Adm_ODI)
Proposta de estrutura estruturada, a conferir contra o código:
1. **Matrícula**: donos (lista dinâmica), se é georreferenciada (se não: documento de georreferenciamento e ART assinada
   e paga), área em hectares (abaixo de 2 ha, aviso de cadastro no INCRA), CCIR, nº da matrícula, localidade,
   confrontantes (lista dinâmica).
2. **Autorização de Passagem**: do Solicitante (autorização, nº de matrícula, localidade, nome legível e assinado).
   De Terceiros: bloqueada até ser definido que é necessária (essa definição vem da análise de projeto do Gerente).
3. **Ambiental/Construtivo**: Alvará de Construção e Declaração de Não APP citam a matrícula ou a localidade.
4. **Desenho da Matrícula**: é possível constatar o 1º ponto de energia na matrícula? Se não, justificativa de lista
   pré-definida (UC de terceiro dentro da matrícula, ponto fora da matrícula, conferência in-loco) ou "Outro".
5. **Feedback automático**: texto padronizado apontando inconsistências cruzando os blocos 1 a 4.
6. **Análise de projeto (Gerente)**: libera só depois que o projetista devolve o projeto. Pergunta se precisa de
   aprovação de órgão (IMA, DNIT, DINFRA ou nenhum) e se precisa de autorização de terceiros.
   (Este item foi lido só em parte; conferir os demais campos com o Ronaldo, como reprojeto.)

## Melhorias propostas (desenho aprovado em linhas gerais)
Apresentadas ao Ronaldo em 20/11 com maquete HTML. As decisões de 29/11 estão na seção "Decisões" no final;
onde houver diferença entre o texto da proposta e as decisões, valem as decisões.
Ainda não implementadas, salvo o que o código mostrar o contrário.
1. **Matrícula na triagem**: Analista confirma que a matrícula foi apresentada. Se não, bloqueia "Enviar para projeto"
   e sugere cancelar com motivo "Falta de documento de posse (matrícula)".
2. **Despachar para cancelamento (irregularidade)**: nova ação do Analista, motivo obrigatório, vai para a fila de quem
   efetiva o cancelamento.
3. **Verificação em campo**: ao marcar "Sim", o Gerente deve descrever o que verificar; quem vai a campo registra o achado.
4. **Análises em rodadas**: fim do "reabrir". A Análise #1 concluída fica congelada. Documento novo abre a #2, que mostra
   só as pendências da anterior (Resolvido / Continua pendente), com prazo próprio. Há uma situação consolidada que
   alimenta o feedback ao cliente e o enquadramento.
5. **Quadro Kanban + Tabela** (mesmos filtros): colunas Triagem, Documentos, Projetista, Análise do projeto,
   Órgãos/Campo, Enquadramento, Destino, Concluídos (recolhida, 30 dias). Um cartão pode aparecer em mais de uma coluna.
   Não se arrasta cartão: ele muda de coluna sozinho ao registrar a ação. Clicar abre o pedido na etapa da coluna.
   Tabela ordenável com exportação para Excel.
6. **Estrela de cobrança**: botão "Registrar cobrança" grava data, quem registrou, canal (Loja, Telefone, Ouvidoria, Outro)
   e observação. As estrelas somam, os mais cobrados sobem nas colunas, e há filtro "Só com estrela".
7. **Destino do pedido**: Projeto, Carteira de Obras Futuras ou Abrir obra, com vínculo nos dois sentidos.

## Decisões do Ronaldo (29/11/2026)
1. **Cancelamento despachado**: quem efetiva o cancelamento final é o **Gerente da região**.
2. **Estrela de cobrança**: vale **somente para pedidos**. O objetivo é direcionar o esforço para onde o cliente está
   mais ansioso e cobrando o andamento. **Todos os perfis envolvidos podem dar estrela**, do Gerente ao Estagiário.
3. **Carteira Futura**: quem coloca é o **próprio Gerente**, que decide se o pedido vai para a Carteira Futura ou
   para obra. A **quantidade de USC é informada pelo Gerente nesse momento**.
4. **Abrir obra a partir do pedido**: **Gerente ou Adm_ODI** podem abrir. A obra é aberta depois de todo o processo
   ter rodado e, a princípio, com as pendências documentais resolvidas. Pode ser aberta como **RD ou ODI**, exceto
   quando não for obra de cliente: obra Celesc (ex.: obra de melhoria) é **sempre RD, tipo R2**.
   - RD é a modalidade; R1 e R2 são tipos dentro dela. Obra RD pode ser R1 ou R2.
   - Obra de cliente: pode ser aberta como RD (R1 ou R2) ou ODI.
   - Obra Celesc (melhoria): sempre RD + R2, sem opção de ODI.
5. **Análises documentais**: ao ser concluída, a análise fica **fechada**. Qualquer pessoa envolvida no processo pode
   **abrir uma nova análise**, que cai para o responsável pela análise realizar, e **o prazo dele (20 dias) começa
   a contar** nesse momento. (A maquete mostrava prazo de poucos dias; vale o prazo de 20 dias.)

6. **Numeração das análises**: cada análise recebe o nome **#Analise1**, **#Analise2** e assim por diante, com as
   datas registradas (abertura, conclusão, quem abriu, quem realizou). Pedidos antigos com análise já concluída
   passam a ter essa análise como **#Analise1**; a próxima aberta será a #Analise2.
7. **Origem do pedido (proposta do Ronaldo)**: na abertura do pedido, registrar se é **obra cliente** ou **obra Celesc**.
   Uso: quando o pedido virar obra, se for obra Celesc, o sistema já define RD + R2 e não oferece ODI.
   Antes de implementar, conferir no `app.js` se o tipo do pedido (ex.: Melhorias) já indica isso, para não criar
   um campo duplicado, e explicar ao Ronaldo o que encontrou.
