# Spec — Rotinas e Boas Práticas (Fase 1: documentos)

## O quê

Nova aba do painel, **Rotinas e Boas Práticas**. Ela guarda a Série de Documentos de Boas Práticas de Funcionamento (SDBPF), exigida pela RDC Anvisa 1.002/2025 (arts. 110 a 113).

É a pasta que a vigilância sanitária pede para ver. Até agora existia só no app avulso "Kit RDC" (HTML no aparelho). Esta fase leva os documentos para o sistema, com login e dados no Supabase, e o mesmo conteúdo fica disponível no celular e no computador.

## Por quê

- Art. 111 I: a SDBPF tem que estar acessível à equipe e à vigilância sempre que pedirem.
- Art. 111 III: tem que estar aprovada e assinada pelo responsável legal.
- Art. 111 IV: tem que ser revisada no máximo a cada 2 anos.
- Hoje não há onde guardar o texto, o PDF assinado e o histórico de versões.

## Escopo (Fase 1)

- **Catálogo:** os documentos do art. 113 (I a XVI) e o Programa de Proteção Radiológica (art. 146, só para quem tem raio-X). Para "outros documentos" (XVII), o usuário cria documentos com título próprio.
- **Roteiro:** cada documento vem com as seções que a RDC exige, cada uma com o artigo citado. O app não traz texto clínico pronto.
- **Por documento:**
  - texto escrito no app;
  - anexo opcional (PDF ou foto, até 20 MB; no celular, abre a câmera);
  - aprovação com nome do responsável legal e data.
- **Versões:**
  - um rascunho editável por documento;
  - ao aprovar, vira versão numerada e imutável;
  - versões antigas ficam visíveis.
- **Situação de cada documento:** pendente, em rascunho, em dia, revisar em até 60 dias ou revisão vencida (aprovação mais 2 anos).

## Fora do escopo (próximas fases)

- **Fase 2:** registros (cargas da autoclave, livros, validades, log do pen-drive) e importação do backup do Kit RDC v13. Até lá, os registros continuam no v13.
- **Fase 3:** checklist dos 51 itens e relatório para a vigilância.
- **Perfil "equipe":** hoje só o administrador acessa, e a ASB não usa esta área.

## Regras de dados

- Tabela `practice_documents` e bucket privado `practice-documents`. Acesso só de administrador, pelo `has_role`, que também exige a verificação em duas etapas.
- Versão aprovada não pode ser alterada nem apagada. Um trigger no banco garante isso.
- `created_by` e `created_at` são gravados pelo banco.
- O anexo abre por link assinado de 5 minutos.
- LGPD: fichas funcionais e saúde ocupacional (item II) são dados de saúde de funcionários. O acesso fica restrito a administrador, que hoje é o único perfil com acesso.

## Critérios de aceite

- A aba aparece no menu desktop, no menu do celular e no menu lateral.
- Cada documento mostra situação, versão vigente, data de revisão e roteiro.
- É possível salvar o rascunho, anexar um PDF ou foto e aprovar (nome e data obrigatórios).
- Depois de aprovado, o texto não muda. Uma revisão gera a versão 2, e a versão 1 continua no histórico.
- Um usuário que não é administrador não lê nem grava nada (RLS).
- Testes unitários das regras de situação e versão. Tela testada em 375 px, sem erros no console.
