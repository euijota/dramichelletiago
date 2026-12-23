# Hoje no consultório — 22/12/2026

## Objetivo

Diminuir a troca entre módulos para decidir a próxima ação do consultório. Usar a organização da demonstração pública do Altra como referência, mantendo a marca e as funcionalidades da Dra. Michelle.

## Evidência e decisão

O Craft Anything CLI 0.7.0 capturou `https://www.altralabs.com.br/a/hub/dentista-v1.html` em Clean room, nas larguras 1440, 768 e 390 px. A captura foi feita em uma sessão MCP contínua; comandos CLI separados encerram o navegador. Screenshots, tokens visíveis e evidências ficam em `../altra-capture`, `../altra-study.cany` e `../altra-evidence.json` no workspace desta análise. Não são necessários em execução nem contêm dados de pacientes reais.

O código já possui orçamento ligado ao odontograma, ditado clínico, retornos, documentos e caixa. A adaptação implementada concentra o trabalho do dia em uma entrada nova, reutilizando esses recursos. O Craft Anything foi usado para inspeção e captura; a adaptação de código foi feita nesta sessão, sem acionar o construtor autônomo dele.

## Comportamento

- Hoje passa a ser a entrada padrão de `/painel`; Agenda continua acessível.
- Consultas do dia usam consulta própria, independente da semana selecionada na agenda.
- Recebido considera somente receitas pagas, pela data efetiva de baixa no mês até hoje. A receber inclui receitas pendentes. Despesas e cancelados não entram nesses indicadores.
- Propostas abertas excluem status explícito aprovado, executado, recusado e cancelado. Valor desconhecido aparece como “Conferir valor”.
- Retornos incluem vencidos e os próximos 30 dias. O botão Chamar prepara o WhatsApp para revisão e envio manual.
- Registrar abre o plano e ficha do paciente vinculado. Orçamento e pagamento abrem suas respectivas abas do prontuário.
- Os quatro blocos carregam e falham independentemente; um erro financeiro não esconde as consultas nem vira um valor zero.
- Consultas paginadas, sem cortar totais em 100/500 linhas. Dados são atualizados a cada 30 segundos; a data considera Belém e muda durante sessões longas.

## Limites

Sem migrações, alteração de autenticação, envio automático, nova IA clínica ou gravações na tela Hoje. Não houve publicação nem alteração do banco de produção. Os testes de navegador usam o painel real com respostas de API simuladas e pacientes fictícios; não substituem validação com a base real ou aparelho físico.

## Aceite e verificação

- Testes de regras: consultas canceladas/concluídas, prazo de retorno, status de propostas, total explícito e data efetiva de pagamento.
- Integração: filtros, paginação e propagação de falhas das consultas.
- Navegador: entrada padrão, abertura da aba correta, navegação à agenda, login obrigatório, vazio, falha e ausência de overflow em três larguras.
- Comandos: `npm run test:run`, `npx tsc --noEmit`, `npm run build`, `npx playwright test --config playwright.today.config.ts`.
- Screenshots de revisão em `artifacts/hoje-{1440,768,390}.png` (ignorados pelo Git).

### Resultado desta implementação

Base do repositório: `27c043d`. Os 491 testes unitários/de integração passaram, assim como os 10 cenários de navegador, TypeScript, ESLint dos arquivos alterados e o build. As novas regras e consultas tiveram 95,34% de cobertura de instruções e 100% de ramos. Também foram verificadas as larguras 375 e 414 px.

Lighthouse 13.9.1 no painel local com dados fictícios: desempenho 98, acessibilidade 100 e boas práticas 96; LCP de aproximadamente 0,9 s e CLS 0,006. É uma medição local em servidor de desenvolvimento, sem simular a rede de produção. SEO não se aplica ao painel privado, que mantém `noindex`. A conexão Realtime foi recusada no ambiente simulado, cujo mock cobre REST; não se declara o console sem erros de transporte. O build também emite avisos de bundling em dependências existentes. Integração com o banco real e dispositivo físico permanecem fora desta verificação.
