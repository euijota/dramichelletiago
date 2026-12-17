# Spec — Rotinas e Boas Práticas (Fase 1: documentos)

## O quê

Nova aba do painel, **Rotinas e Boas Práticas**. Ela guarda a Série de Documentos de Boas Práticas de Funcionamento (SDBPF), exigida pela RDC Anvisa 1.002/2025 (arts. 110 a 113).

É a pasta que a vigilância sanitária pede para ver, com login e dados no Supabase, disponível no celular e no computador. Rotinas e Boas Práticas é a única ferramenta do consultório para isso: o app avulso anterior foi descontinuado.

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

- **Fase 2:** registros (cargas da autoclave, livros, validades, log do pen-drive).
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

---

# Fase 2: registros e perfil "equipe"

## O quê

- **Registros:** os registros do dia a dia da RDC.
  - Cargas da autoclave (arts. 88 a 92), com indicador biológico, Bowie & Dick (quando a autoclave tem bomba de vácuo), parâmetros, relação dos pacotes, operador e arquivo do ciclo.
  - 11 livros de registro. Imersão e tecido só aparecem conforme as rotinas do consultório.
  - Log do pen-drive da autoclave, com a comparação entre ciclos e cargas.
  - Validades. O teste semanal é calculado das cargas (art. 89).
- **Avisos no topo:** teste semanal, notificação de eventos adversos do mês anterior (art. 120) e validades vencendo em 30 dias.
- **Sem importação de dados antigos:** o consultório começa do zero no sistema (decisão de 17/12/2026).

## Perfil "equipe" (`staff`), decidido com o responsável do projeto

- **O que vê:** só Rotinas e Boas Práticas (`/rotinas`). Não vê pacientes, agenda nem financeiro.
- **O que faz:** lança registros e lê os documentos aprovados, menos Recursos Humanos.
- **O que fica com a Dra.:** anular, aprovar, configurar e importar.
- **Contas:** a Dra. convida pelo e-mail. A pessoa cria a senha em `/convite`, com no mínimo 10 caracteres, letras e números. "Desativar acesso" bloqueia o login e tira o perfil, e os registros continuam com o nome da pessoa.

## Regras de dados (migrations `20261217171342` e `20261217171422`)

- **`practice_records`:**
  - Não pode ser apagado nem editado. Só a Dra. anula, uma vez, com motivo. Um trigger e a RLS garantem isso.
  - Quem lançou, quem anulou e as datas são gravados pelo banco, a partir da sessão.
  - O lote é único, inclusive com carga anulada (art. 91 §2º).
- **`practice_settings`** (rotinas do consultório) e **`practice_deadlines`** (validades): a equipe lê, e só a Dra. altera.
- **Arquivos:** os do ciclo e do log ficam em `registros/` no bucket privado. A equipe envia e lê essa pasta e lê os anexos dos documentos aprovados que pode ver.

## Fora do escopo

- **Fase 3:** checklist dos 51 itens, relatório para a vigilância e CSV por período.
- **Histórico carregado na tela:** os últimos 400 dias. O resto continua no banco e entra no relatório da Fase 3.

---

# Fase 3: checklist e relatório para a vigilância

## O quê

- **Perfil do consultório** (em Equipe e configurações):
  - rotinas e estrutura: vácuo, imersão, tecido, raio-X, processamento, espaço compartilhado, número de consultórios e de dentistas, e se o consultório já funcionava em 16/12/2025;
  - identificação para o relatório: nome, CNPJ ou CPF, endereço, licença, responsável legal, RT e substituto, com CRO.
- **Checklist de adequação:** 51 itens da RDC, com artigo e evidência esperada, agrupados por bloco.
  - Só a Dra. marca (conforme, não conforme ou N/A), e a equipe vê.
  - Itens que não valem pelo perfil viram N/A sozinhos: raio-X, NSP, RT substituto e terceirização.
  - Liminar de 13/12/2026: os 8 itens do Capítulo III ficam fora da porcentagem para quem já funcionava em 16/12/2025.
  - A lista de prioridades mostra os itens não conformes.
- **Relatório para a vigilância** (`/relatorio-rdc?de=&ate=`): uma página para imprimir ou salvar em PDF. Traz:
  - identificação e checklist (porcentagem, não conformes, pendentes e suspensos);
  - situação dos documentos da SDBPF e validades;
  - cargas, livros e log da autoclave no período, com os anulados e o motivo;
  - declaração e linhas para assinatura.

  O relatório consulta o banco pelo período escolhido, sem o limite de 400 dias da tela. Para a equipe, o documento de RH fica de fora.

## Regras de dados (migration `20261217183702`)

- **`practice_checklist`:** uma linha por item marcado. Desmarcar apaga a linha.
- **Acesso:** só admin grava, e a equipe lê. Quem marcou e quando vêm da sessão.
- **Perfil e identificação:** ficam em `practice_settings.profile`, sem tabela nova.
