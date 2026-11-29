# SPPC_ARLAG (obrastrack)

Sistema web de acompanhamento de obras de rede elétrica da CELESC / ARLAG.
HTML + JavaScript puro, Firebase (Auth + Firestore), hospedado na Vercel.
Não há build nem framework: o app roda direto do navegador.

## Estrutura
- index.html: página única, telas e bibliotecas externas
- app.js: toda a lógica (~15 mil linhas). Mexer apenas no trecho pedido
- style.css: estilos
- firebase-config.js, emailjs-config.js: configurações de conexão
- firestore.rules: regras de segurança do Firestore
- api/parse-simo.js: função da Vercel que lê o PDF do cronograma de desligamento via API do Claude
- vercel.json: roteamento e cache

## Perfis de usuário
gerente, fiscal, empreiteira, Genesis, estagiário e ADM ODI.
Cada perfil vê um painel diferente. Qualquer mudança de tela ou de dados
deve respeitar o que cada perfil pode ver, criar, editar e apagar.

## Regras de negócio que não podem quebrar
- Prazos de obras e medidas (70, 230 e 280 dias) e o cálculo de status
- Avisos por e-mail (antecedência: 15 dias para obra, 5 para medida, 1 para crítico)
- Importação e exportação de planilhas
- Se uma alteração tocar nessas regras, avisar antes de fazer

## Segurança (obrigatório)
- Nunca escrever senhas, chaves de API ou tokens no código nem em commits
- A chave da API do Claude fica em variável de ambiente da Vercel, nunca no repositório
- Não enfraquecer o firestore.rules. Mudanças nele devem ser explicadas ao Ronaldo antes
- Não alterar firebase-config.js nem emailjs-config.js sem pedido explícito

## Como trabalhar
- Sempre na branch de trabalho, nunca direto na main (a main publica na Vercel)
- Alterações pequenas e pontuais, uma funcionalidade por vez
- Responder em português
- Explicar em linguagem simples o que mudou, quais arquivos e como testar
- Não fazer commit nem push sem o Ronaldo pedir
- Alterar a versão do app.js (hoje v2620) só quando pedido
- Para trabalho no módulo de Pedidos, leia PEDIDOS.md primeiro e espere minha confirmação entre as etapas