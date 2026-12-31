# Log de decisões

## 2026-11-27 — Assinatura eletrônica do paciente (proposta)

- **O quê:** assinatura eletrônica _avançada_ (Lei 14.063/2020) por link com token e por QR presencial, com OTP e trilha de evidências append-only. Spec em `docs/ASSINATURA_DIGITAL.md`.
- **Por quê:** tem validade jurídica para TCLE/plano/orçamento sem exigir certificado ICP do paciente; reaproveita o padrão de token por hash de `appointment_link_tokens`.
- **Fora de escopo:** assinatura ICP-Brasil da profissional (necessária só pra dispensar o prontuário em papel).
- **Status:** aprovado em 2026-11-27. Respostas da seção 8: código por WhatsApp (e-mail de reserva), v1 = TCLE + plano de tratamento + orçamento, rubrica opcional.
- **Menor de idade (sem resposta, padrão adotado):** o pedido guarda `signer_name` + `signer_role` (`paciente` | `responsavel_legal`), sem mexer no cadastro do paciente. Ainda dá pra adicionar um campo de responsável no cadastro depois, se fizer falta.
- **Task 1 (migration `20261127120000_create_patient_signatures.sql`):** OTP guardado como HMAC (6 dígitos com SHA-256 puro é reversível), máx. 3 envios e 5 tentativas (não zeram no reenvio), FK `RESTRICT` para patients, evidência protegida contra UPDATE/DELETE/TRUNCATE por trigger.

## 2026-11-27 — Auditoria de segurança (security scan)

- **Recessos só para admin** (migration `20261127190000`): a policy antiga liberava `clinic_recesses` para qualquer `authenticated`. Como o cadastro público do Supabase Auth estava aberto, qualquer pessoa podia criar conta e bloquear a agenda. O site público segue lendo por `getRecesses` (service_role).
- **Regra para tabelas futuras:** nunca usar policy `TO authenticated USING (true)`; usar `has_role(auth.uid(), 'admin')`. "Estar logado" não significa ser da clínica.
- **`getMessageTemplate`** deixou de ser `createServerFn` (endpoint público) e virou função interna do servidor.
- **`/assinar` e `/verificar`** passam a ter `no-store`, `no-referrer` e `noindex` no `vercel.json`, como `/confirmar` e `/cancelar`.
- **Pendências do usuário no painel do Supabase:** desligar o cadastro público e ligar a proteção contra senhas vazadas.

## 2026-11-27 — Hardening dos avisos antigos do Security Advisor

- **O quê:** migration `20261127174833_harden_legacy_function_grants.sql`. `rls_auto_enable` (função do event trigger `ensure_rls`) e `get_public_occupied_slots` passam a ser só `service_role`; `cancel/confirm_appointment_by_id` ganham `search_path = public, pg_temp` e grant só `service_role`.
- **Por quê:** a agenda pública chama `get_public_occupied_slots` pela server function `getOccupiedSlots` com `supabaseAdmin`, então `anon` não precisa de EXECUTE. Event triggers não checam EXECUTE de quem roda o DDL. As RPCs legadas não são usadas pelo app; no `db reset` local elas herdavam grant default para `anon` (produção já estava restrita).
- **Intencional:** `has_role` continua executável por `authenticated`, porque as políticas RLS `TO authenticated` dependem dela (ver `20261111200000`, decisões 1 e 5).
- **Fora da migration:** a proteção contra senha vazada (Auth → leaked password protection) precisa ser ligada no painel do Supabase.
- **Teste:** `tests/e2e/agenda-publica.spec.ts` ocupa o horário sugerido e confere que ele fica bloqueado. O teste falha se o `service_role` perder EXECUTE.

## 2026-11-27 — Feed iCal da agenda para o Google Agenda da Dra.

- **O quê:** rota `GET /api/calendar/$token` devolve um `.ics` com as consultas não canceladas de 30 dias atrás até 180 dias à frente. A Dra. assina no Google Agenda ("Outras agendas → Do URL") para ver a agenda e receber lembretes no celular, já que o app ainda não notifica a Dra.
- **Token:** `CALENDAR_FEED_TOKEN` (≥ 32 caracteres) na Vercel, comparação em tempo constante, 404 sem token válido (fail-closed). Trocar o valor invalida o link.
- **LGPD:** só primeiro nome + inicial do sobrenome e o serviço; sem telefone, e-mail ou observações.
- **Limites conhecidos:** o Google atualiza assinaturas por URL a cada ~8–24 h e ignora o `VALARM` do feed; os lembretes vêm da notificação padrão configurada na própria agenda assinada. Horário em UTC fixo (Macapá = UTC-3, sem horário de verão).
- **Alternativa existente:** `google-apps-script/Code.gs` + `GOOGLE_APPS_SCRIPT_URL/SECRET` cria evento na hora, mas só para agendamentos públicos novos (não cobre painel, edição nem cancelamento).

## 2026-12-02 — Telefone da consulta acompanha o cadastro

- **O quê:** `appointments.patient_phone` é uma cópia feita ao agendar. Ao mudar o telefone no cadastro, `syncUpcomingAppointmentPhone` o leva às consultas `pending`/`confirmed` de hoje em diante com aquele `patient_id`. A ficha da consulta na agenda passou a ter o telefone editável.
- **Por quê:** os envios de WhatsApp leem a cópia, então corrigir o cadastro não corrigia o link. Consultas passadas/canceladas ficam como histórico; as sem `patient_id` (agendamento online) são corrigidas na ficha.
- **Sem migration:** o único lugar que edita `patients.phone` é o formulário do cadastro. Se surgir outro, trocar por trigger no banco.

## 2026-12-03 — Faltou e Desmarcou na agenda

- **O quê:** a ficha da consulta tem "Faltou" e "Desmarcou" (antes "Cancelar"). Faltou grava `status = cancelled` com `cancellation_reason = 'Faltou'` (`NO_SHOW_REASON`); a agenda e o prontuário mostram "Faltou" via `appointmentStatusLabel`. "Cancelado" passou a ser exibido como "Desmarcado".
- **Por quê:** controle da agenda da Dra. (paciente que confirma e não vem) sem mexer no enum `appointment_status` em produção.
- **Limite:** relatórios/exportação (`src/lib/export.ts`) ainda contam falta junto com cancelamento. Se precisar de estatística de falta, criar status próprio no banco.

## 2026-12-03 — Ficha de cadastro assinada pelo paciente

- **O quê:** botão "Salvar e assinar" no fim do cadastro do paciente. Salva, gera o PDF da ficha (`buildPatientRecordPdf`, jsPDF) e abre o "Pedir assinatura" já preenchido com o tipo novo `ficha_cadastral`.
- **Banco:** migration `20261203235953_signature_ficha_cadastral.sql` troca a CHECK de `signature_requests.document_type` (nome conferido em produção). Precisa estar aplicada antes do deploy, ou o pedido falha ao gravar.
- **Declaração:** texto padrão de veracidade + autorização LGPD (`PATIENT_RECORD_DECLARATION`); a Dra. pode pedir outro texto.

## 2026-12-03 — Alerta de retorno de 6 meses após limpeza

- **O quê:** trigger `trg_clinical_cleaning_return_alert` em `clinical_records` (AFTER INSERT): evolução com "profilaxia", "limpeza" ou "tartarectomia" no título preenche `patients.return_alert_date` com a data da evolução + 6 meses (dia de Macapá). O CRC já lista esses alertas.
- **Por quê no banco:** a limpeza é concluída por vários caminhos (odontograma, plano, evolução, importação Clinicorp); todos gravam evolução. Um ponto só cobre todos.
- **Regras:** não adia um alerta já marcado para depois do novo prazo; não troca nota manual (só a nota automática "Retorno de 6 meses…").
- **Migration** `20261204000015_cleaning_return_alert.sql`, aplicada em produção em 2026-12-03.
- **Carga inicial** na mesma migration: última limpeza de cada paciente (194 pacientes; 65 já vencidos em 2026-12-03).

## 2026-12-04 — Código da assinatura enviado pela clínica no WhatsApp

- **O quê:** o painel tem "Enviar código pelo WhatsApp" em cada pedido pendente (e na tela do QR). O servidor (`issueSignatureOtpForStaff`, só admin) gera o código, grava o HMAC pela RPC existente e devolve o link `api.whatsapp.com` da conversa com quem assina; a equipe envia pelo WhatsApp da clínica.
- **Por quê:** a decisão de 12/11/2026 foi não contratar provedor de WhatsApp, então o `WHATSAPP_WEBHOOK_URL` não existe e quem não tem e-mail não conseguia assinar.
- **Paciente:** o campo do código aparece direto. "Receber código" só gera código quando há canal automático (`hasAutomaticChannel`); senão avisa para pedir ao consultório, sem gastar envio nem invalidar o código já enviado.
- **Ainda obrigatório:** `SIGNATURE_OTP_SECRET` (≥ 32 caracteres) na Vercel; sem ele nenhum caminho gera código.

## 2026-12-04 — Timbrado único nos PDFs do prontuário

- **O quê:** `drawLetterhead` (`src/lib/pdf-letterhead.ts`) desenha o timbrado do modelo de receita da Dra.: logo oficial no canto superior esquerdo, dados profissionais à direita e filete vinho. Usado pela ficha de cadastro e por receita, atestado, orçamento e orientações (`DocumentGenerator`).
- **Logo:** `src/assets/letterhead-logo.png`, extraído do `logo.svg` enviado pela Dra. (o SVG embute PNG 2480 px; recortado e reduzido para 956 px ≈ 400 dpi a 6 cm). Cor vinho do logo: `LETTERHEAD_COLOR` (#761F30).
- **Tamanho:** o logo entra com compressão "FAST"; sem ela cada PDF passava de 800 KB (agora ~75 KB).
- **Ficha:** sexo e estado civil antigos da importação ("M", "Married") saem em português; a declaração cabe na 1ª página.

## 2026-12-04 — Timbrado dos PDFs segue o modelo do Canva

- Cabeçalho (logo centralizado) e rodapé (endereço, logo pequeno, CRO, telefone) recortados do PDF oficial do Canva (fonte Channel + Futura LT Pro) como PNG transparente em `src/assets/letterhead-{header,footer}.png`.
- `drawLetterhead` passou a ser chamado no fim e carimba todas as páginas; o conteúdo fica entre `LETTERHEAD_TOP` (44 mm) e `LETTERHEAD_BOTTOM` (240 mm). Data e assinatura subiram para 205–234 mm.
- Por quê: a Dra. usa esse papel timbrado; imagem garante a fonte exata sem embutir fontes com licença restrita.
- Textos dos PDFs em **Jost** (OFL, `src/assets/fonts`, recorte latino ~37 KB por peso), alternativa livre à Futura LT Pro do timbrado, para padronizar; `setupPdfFont` cai para Helvetica se a fonte não carregar.

## 2026-12-04 — Lista de medicamentos na receita

- `src/lib/medicines.ts` (`MEDICINE_CATALOG`): 21 medicamentos com posologia padrão, lista proposta e aprovada pela Dra. Michelle. Escolher o nome (busca nativa via `<datalist>`) preenche a posologia; ambos seguem editáveis. Os 4 modelos rápidos continuam.
- Título da receita sem "(USO INTERNO)": a receita pode ter itens de uso externo (clorexidina, pomadas), decisão da Dra.
- Para mudar a lista ou uma posologia: editar `MEDICINE_CATALOG` (nomes precisam ser únicos, há teste).

## 2026-12-04 — LGPD: aviso de agendamento mínimo e prontuário arquivado

- **E-mail de novo agendamento:** só protocolo, data/hora e link do painel, apenas via Formspree (FormSubmit removido; não constava na política). Nome, contato, serviço, observações e links de confirmar/cancelar ficam só no sistema. Resend/webhook opcionais seguem o mesmo conteúdo mínimo.
- **Prontuário não é mais apagado pelo painel** (Lei 13.787/2018, guarda mínima de 20 anos): paciente, evolução/orçamento/pagamento e procedimento do odontograma são arquivados (`archived_at`, `archived_by`) via RPC `clinical_archive`. RLS restritiva esconde arquivados (e evoluções de paciente arquivado); `DELETE` revogado de `authenticated` em patients, clinical_records, odontograms e odontogram_procedures. Restaurar: só paciente, pelo botão "Arquivados" (`clinical_restore_patient`). Registros/procedimentos arquivados voltam só por SQL.
- Pendências fora deste PR: exclusão de agendamentos segue física; Google Agenda ainda recebe telefone/serviço/observações; política de privacidade a revisar com a Dra. e o jurídico.

## 2026-12-04 — LGPD: Google Agenda mínimo e política alinhada ao sistema

- Evento do Google Agenda (Apps Script) igual ao feed iCal: "Primeiro nome + inicial — serviço", descrição só com protocolo e link do painel. Telefone e observações saíram.
- `/privacidade` reescrita para o que o sistema faz: dados de agendamento, saúde (cadastro, anamnese, prontuário) e assinatura; bases legais por finalidade (Art. 7º e 11); fornecedores reais (Supabase, Vercel, Google, Formspree, Resend, WhatsApp); guarda do prontuário de 20 anos com arquivamento; prazo de logs como "prazo legal aplicável" (o "30 dias" não era verificável). **Texto precisa de validação da Dra. e do jurídico.**

## 2026-12-05 — LGPD 2ª etapa: auditoria, agendamento arquivado, ciência do aviso

- **Trilha de auditoria** (`clinical_audit_log`): gatilhos em patients, clinical_records e odontogram_procedures registram criação/alteração/arquivamento/restauração (quem, quando, qual registro, paciente), sem conteúdo clínico. Abertura de prontuário e exportações (documentos, PDF assinado, exportação da agenda) chegam pela RPC `clinical_log_access`. Tabela só leitura para admin; ninguém altera ou apaga (revoke + gatilho). Limite: a abertura é informada pelo painel. Uma chamada direta à API por um admin não é registrada como "view".
- **Agendamento:** o painel não apaga mais. "Remover da agenda" chama `clinical_archive('appointment')`, que cancela (libera o horário e para os lembretes) e arquiva (some da agenda e dos índices). Sem descarte automático.
- **Ciência do aviso:** o checkbox do agendamento passou a ser "li e estou ciente" (não é "consentimento para tudo"). O servidor exige `PRIVACY_NOTICE_VERSION` e grava `privacy_notice_version` e `privacy_notice_ack_at` no agendamento. Ao mudar a política, atualizar a constante em `src/lib/booking.ts`.
- **Observações do site:** o campo continua, com o aviso para não informar dados de saúde. Saiu do modelo de WhatsApp.
- Roteiro de pedidos do titular: `docs/LGPD-pedidos-do-titular.md` (a validar com o jurídico).

## 2026-12-05 — Histórico de acesso no prontuário e documentos LGPD

- Nova aba **Histórico de Acesso** no prontuário (`AccessHistory.tsx`), lendo a trilha pela RPC `clinical_patient_audit` (admin, SECURITY DEFINER, até 300 registros, com nome/e-mail de quem fez a ação; null = "Sistema").
- Controladora definida: **Dra. Michelle, pessoa física**.
- Rascunhos para o jurídico: `docs/LGPD-inventario-de-dados.md` (registro das operações, fornecedores, pendências) e `docs/LGPD-plano-de-incidentes.md` (conter, avaliar, comunicar em 3 dias úteis, ficha do incidente).

## 2026-12-04 — Prazos de guarda (LGPD) conforme a lei

- Decisão do usuário: "o tempo deve ser o solicitado pelos órgãos responsáveis".
- Prontuário, anamnese, documentos assinados e trilha de auditoria: no mínimo 20 anos do último registro (Lei 13.787/2018, art. 6º), sem descarte automático.
- Agendamento sem prontuário e não realizado: 5 anos (CDC, art. 27). Depois, `lgpd_anonymize_expired_appointments()` (pg_cron `lgpd-anonymize-appointments`, todo dia 1º) anonimiza nome, telefone, e-mail e observações. A linha fica para os índices.
- Registros técnicos do site: pelo período dos provedores. A guarda de 6 meses do Marco Civil (art. 15) é para provedor pessoa jurídica, e a controladora é pessoa física.

## 2026-12-05 — Relatório da Agenda (índices) e Faltou separado na exportação

- Nova aba **Relatórios** no painel (`AgendaReport.tsx`, cálculo em `src/lib/agenda-report.ts`), com o mês escolhido comparado ao anterior. Mostra: faltas (e quantas tinham confirmado), desmarcações, confirmações, ocupação (cada hora do `OPENING_HOURS` conta uma vez, sem feriados e bloqueios; consultas fora do expediente aparecem à parte), primeiras consultas (só pacientes com prontuário) e consultas realizadas.
- Percentuais sobre as consultas marcadas, sem "Bloqueio de Agenda". Agendamentos arquivados não entram (RLS).
- Exportação da agenda (PDF/Excel/CSV): status pelo `appointmentStatusLabel` ("Faltou" e "Desmarcado") e resumo com "Desmarcados" e "Faltas" separados.
- Calculado no navegador a partir de `appointments`. Se o volume crescer muito, mover para uma RPC agregada.

## 2026-12-05 — Follow-up ativo no CRC

- Nova aba **Follow-up** no CRC (`FollowUpQueue.tsx`; regra em `src/lib/followups.ts`; busca em `src/lib/followups-data.ts`). Mostra uma linha por paciente, pelo motivo mais urgente: faltou > desmarcou (últimos 60 dias) > tratamento parado (procedimento planejado e consulta concluída nos últimos 12 meses) > orçamento em aberto (últimos 120 dias) > retorno vencido.
- Quem já tem consulta futura sai da fila (pelo prontuário ou pelo telefone). Agendamento sem prontuário entra pelo telefone.
- Cada contato é registrado em `crm_followups` (só inserção; não se edita nem apaga; fica no nome de quem fez). A pessoa some da fila por: agendou 30 dias, pediu para retornar 15, sem resposta 3, sem interesse 90.
- WhatsApp com mensagem pronta por motivo. Envio manual, sem robô nem API paga.

## 2026-12-04 — Ajustes na anonimização (revisão)

- O prazo de 5 anos é **critério do consultório**, com referência no CDC art. 27 (prazo para reclamações, não obrigação de guarda). Precisa de validação jurídica. A política e o inventário dizem isso.
- A rotina só anonimiza agendamento **cadastrado** há mais de 5 anos, além da data da consulta. O único elegível era de 1965, mas foi cadastrado em 14/11/2026: erro de digitação, provavelmente a data de nascimento. Precisa ser corrigido no painel.
- A anonimização também limpa `legacy_patient_id`, o motivo livre do cancelamento ("Faltou" fica, para os índices), nome, telefone e `frozen_payload` em `clinical_notification_events`, e o telefone de `crm_followups` sem prontuário com mais de 5 anos.
- Status: controles técnicos implementados. Validação jurídica e primeira execução (01/01/2027) pendentes. Não é conformidade concluída.

## 2026-12-09 — Financeiro unificado com caixa real (paid_on), Raio-X do Dia, exportação LGPD e .ics com UID determinístico

- **Migration `supabase/migrations/20261209140000_create_financial_transactions.sql`:** cria `public.financial_transactions` (valores em centavos `INTEGER > 0`, entrada/despesa, meio de pagamento `pix`/`cash`/`debit`/`credit`/`transfer`/`other`, `occurred_on` como data de competência e `paid_on` como data real de entrada/saída no caixa, `cash_received_cents` para troco e RLS estrito com `has_role(auth.uid(), 'admin')`, sem `DELETE` físico para `authenticated`).
- **Preservação do fluxo em produção:** mantidos intactos o arquivamento/restauração (`20261204210711_clinical_archive.sql`, `ArchivedPatients.tsx`, `AccessHistory.tsx`) e `src/routes/privacidade.tsx` da `main`.
- **Unificação com o prontuário:** lançamentos manuais de pagamento e aprovações de orçamento em `PatientsManager.tsx` gravam em `clinical_records` e espelham na hora em `financial_transactions` via `clinical_record_id` (e arquivar um registro clínico cancela logicamente a transação vinculada). Marcar um pendente antigo como pago hoje preenche `paid_on = hoje` (`America/Belem`), entrando no Caixa de Hoje sem perder `occurred_on`.
- **Exportação LGPD e alerta inteligente:** botão **Exportar Dados (LGPD)** em `PatientsManager.tsx` (`src/lib/lgpd.ts`, com `logClinicalAccess("export", ...)` e sem `token_hash`/`otp_hash`) e filtro de falsos positivos (`shouldShowClinicalAlert`).
- **Convite `.ics` com UID único:** `src/lib/patient-ics.ts` gera `UID:consulta-YYYYMMDD-HHMM@dramichelletiago.com.br` idêntico entre `BookingModal.tsx` (`SEQUENCE:0`, `TENTATIVE`) e `confirmar/$token.tsx` (`SEQUENCE:1`, `CONFIRMED`), evitando eventos duplicados no calendário do paciente.
- **Operação:** testar tudo localmente com dados fictícios / PGlite antes de aplicar `20261209140000_create_financial_transactions.sql` no Supabase de produção (`supabase db push`).

## 2026-12-09 — Atomicidade de pagamentos (RPCs) e UID fixo (.ics) para remarcações

- **Atomicidade prontuário + Caixa:** criadas as RPCs `clinical_record_patient_payment` e `clinical_approve_budget_with_payment`, índice único parcial em `financial_transactions(clinical_record_id)` e a trigger `trg_sync_archived_clinical_record_finance` na mesma migration `20261209140000_create_financial_transactions.sql`. Falhas no Caixa fazem rollback automático do prontuário/aprovação, permitindo nova tentativa limpa sem duplicidade.
- **UID fixo do agendamento no `.ics`:** adicionados `calendar_uid` (UUID fixo por consulta) e `calendar_revision` (incrementado por trigger ao alterar data/hora/status) em `public.appointments`, expostos por `saveAppointmentAndNotify` e `clinical_preview_appointment` (sem expor `id`). `buildPatientAppointmentIcsUid` usa `appt-<calendar_uid>@dramichelletiago.com.br` com `SEQUENCE` crescente, atualizando o evento mesmo após remarcações no Google Agenda e Apple Calendar.

## 2026-12-09 — Idempotência pós-commit em pagamentos e comportamento pontual do .ics

- **Idempotência pós-commit (`idempotency_key`):** adicionada `idempotency_key` com índice único parcial em `financial_transactions` e suporte em `clinical_record_patient_payment`, `clinical_approve_budget_with_payment` (`pg_advisory_xact_lock`) e no modal de `FinanceManager.tsx` (`23505` tratado como sucesso idempotente). `PatientsManager.tsx` e `FinanceManager.tsx` mantêm a chave intacta em falhas/quedas de rede e só renovam quando os campos mudam ou após sucesso.
- **Comportamento do `.ics`:** a importação de `.ics` no Google Agenda e Apple Calendar é pontual (não cria assinatura/sincronização automática); o `UID` fixo (`calendar_uid`) + `SEQUENCE` crescente garantem que, ao importar um novo convite após remarcação, o calendário atualize o evento existente em vez de duplicar.

## 2026-12-09 — Bloqueio centralizado de envios externos no ambiente Preview

- **O quê:** criado `src/lib/outbound-guard.ts` (`areExternalNotificationsBlocked`) retornando `true` quando `VERCEL_ENV === "preview"` (ou `DISABLE_EXTERNAL_NOTIFICATIONS=true|1`).
- **Canais protegidos:** despacho externo de `notify-server.ts` (`dispatchAppointmentExternalNotifications`, bloqueando também o Formspree hardcoded `https://formspree.io/f/xbjnqpyz`, além de Resend, webhook WhatsApp, Google Apps Script e `wa.me`), `email.server.ts`, `clinical-notifications.server.ts`, `notification-monitor.server.ts` (Sentry check-in), `cron-reminders.ts` (`executeConfirmationReminders` e `testReminder`) e `signature.server.ts` (`hasAutomaticChannel` e `deliverToSigner`).
- **Por quê:** apenas remover chaves no escopo `Preview` da Vercel não impede chamadas para endpoints fixos no código (como Formspree) nem previne envios caso alguma chave permaneça configurada. Em `VERCEL_ENV === "production"` (ou sem a trava ativa), todos os envios seguem exatamente como antes.

## 2026-12-10 — Ditado por Voz para Dentística no Odontograma

- **O quê:** adicionados o parser pt-BR (`src/lib/odontogram-voice.ts`), o hook Web Speech API SSR-safe (`src/hooks/useOdontogramVoice.ts`), a barra de ditado (`src/components/clinical/OdontogramVoiceBar.tsx`) e a integração no `OdontogramView.tsx`, além da liberação da permissão `"media"` apenas para a origem interna no wrapper desktop (`desktop/main.js`) e `Permissions-Policy: microphone=(self)` no `vercel.json` para suportar o PWA no celular.
- **Por quê:** permitir o registro de procedimentos de Dentística (cáries, restaurações em resina por quantidade de faces — 1, 2 ou 3+ faces —, facetas, selantes, curativos, extrações, canal e ausências) sem tirar as luvas durante o atendimento, usando integralmente a tabela de preços existente (`src/lib/procedures.ts`) e a tabela `odontogram_procedures` no Supabase (sem migrations).
- **Decisões de segurança e UX:**
  - **LGPD:** o nome do paciente nunca é ditado (o prontuário já está aberto na ficha).
  - **Anti-falso-positivo pt-BR:** preposições como `"do dente 16"` são ignoradas antes do dente, enquanto `"dente 16 2 faces DO"` / `"de o"` / `"distal e oclusal"` mapeiam para `["D", "O"]` e selecionam `Restauração em Resina Composta (2 Faces)` com preço Particular ou Convênio sugerido pela tabela.
  - **Conferência visual antes de gravar:** por padrão os itens ditados entram em fila de rascunho destacando dentes e faces na arcada (com opção "Salvar automático" quando sem avisos) e fallback por campo de comando rápido para navegadores sem suporte a Web Speech API.

## 2026-12-10 — Links WhatsApp no app macOS (v1.0.3) e higienização de `(Plano: )` vazio

- **Wrapper desktop macOS (`desktop/main.js`, `v1.0.3`):** no macOS (`darwin`), `openExternal` redireciona links `wa.me`, `api.whatsapp.com` e `web.whatsapp.com` diretamente para `https://web.whatsapp.com/send?...`, mantendo o WhatsApp Business do consultório isolado no navegador enquanto o app nativo do Mac permanece no número pessoal (evitando o popup "Abrir WhatsApp?" da página intermediária da Meta no Chrome e preservando emojis UTF-8); no Windows (`win32`), segue abrindo via `whatsapp://` com fallback para o navegador.
- **Higienização de `(Plano: )` vazio:**
  - `NewAppointmentModal.tsx` e `BookingModal.tsx` agora fazem `.trim()` do convênio e só anexam `(Plano: ...)` quando houver nome de plano válido, gravando `"Particular"` como fallback no cadastro de paciente; `NewAppointmentModal.tsx` passa a usar `buildWhatsAppUniversalUrl`.
  - `formatServiceNameForMessage` em `src/lib/reminders.ts` remove `(Plano: )` vazio de registros já salvos ao montar mensagens de lembrete (WhatsApp/e-mail) e na função `buildWhatsAppLink` de `painel.tsx`.

## 2026-12-10 — Turnos livres e intervalos de 15 em 15 min exclusivamente no painel

- **O quê:** adicionados `PANEL_SHIFTS`, `defaultPanelShiftForWeekday` e `buildPanelTimeSlots` em `src/lib/clinic.ts` (faixas Manhã 07h–11h45, Tarde 12h–17h45 e Noite 18h–21h em passos de 15 min). Aplicados no `NewAppointmentModal` (com seletor rápido de turno + grade de 15 min + campo de horário manual) e no `AppointmentModal` de `painel.tsx` (grupos por turno de 15 min no `<select>` e marcação de horários ocupados no dia).
- **Por quê:** permitir à Dra. Michelle inverter turnos pontualmente ou encaixar pacientes no painel administrativo sem alterar `buildTimeSlots` nem a agenda online pública (`BookingModal`). `blockAllShift` continua usando `buildTimeSlots` para não gerar dezenas de registros de bloqueio.

## 2026-12-10 — Paginação das consultas grandes e CI

- A API do Supabase corta cada resposta (padrão: 1000 linhas). `fetchAll` (`src/lib/fetch-all.ts`) pagina com ordem estável e para na página vazia, então funciona com qualquer limite.
- Exportação da agenda: a consulta "todos os agendamentos" (3297 linhas) trazia no máximo 1000 e rodava a cada 30 s com o painel aberto. Agora só busca ao abrir a exportação, paginada.
- Follow-up: as consultas concluídas em 12 meses (752 hoje) também passam a paginar, antes de chegar a 1000.
- CI no GitHub Actions (`.github/workflows/ci.yml`): lint, tipos, testes e build em todo PR e push na main. Os e2e (Playwright) ainda não entram, porque precisam do app rodando.

## 2026-12-10 — Financeiro sem exclusão e com auditoria

- Em produção, os privilégios padrão do Supabase tinham dado DELETE/TRUNCATE e UPDATE em todas as colunas de `financial_transactions` ao `authenticated`, apesar da migração original. Agora: sem DELETE/TRUNCATE; o painel só faz UPDATE de `status`, `paid_on`, `paid_at` e `updated_at` (baixar/cancelar). Valor, descrição e vínculos só mudam pelas RPCs, que apenas inserem.
- Gatilho `financial_audit_row` grava em `clinical_audit_log` a criação ("entrada/despesa (status)") e as mudanças de status ("status: pending → paid"), sem valores. Atualizações só de data não entram. Aparece na aba Histórico de Acesso como "lançamento financeiro".
- Avisos do Supabase resolvidos junto: `sync_archived_clinical_record_finance` sem EXECUTE para anon/authenticated (é gatilho) e `clinical_audit_immutable` com `search_path` fixo.

## 2026-12-10 — Fila de entrada da anamnese web

- O formulário público (`submitPatientAnamnesis`) não cria mais paciente nem registro clínico: grava em `anamnesis_intakes` (só o servidor insere). Antes, cada envio virava um cadastro "Anamnese Web". Eram 16, 9 com o telefone de um paciente real.
- Botão **Anamneses a revisar** na lista de pacientes (`AnamnesisInbox.tsx`). Sugere o paciente do agendamento e os de mesmo telefone, e tem busca por nome. Ações por RPC:
  - `anamnesis_intake_link(intake, paciente?)`: grava a anamnese no prontuário com `is_verified`, `verified_by` e `intake_id`. Sem paciente, cria o cadastro.
  - `anamnesis_intake_discard`: apaga dados pessoais e respostas e mantém só o registro do descarte.
- Os 16 cadastros antigos da anamnese web continuam no cadastro. Arquivar ou mesclar é tarefa manual da equipe.

## 2026-12-10 — Ajustes de segurança e limpeza da raiz

- `dompurify` atualizado de 3.4.17 para 3.5.1 (dependência do jsPDF; alerta alto do `npm audit`). `npm audit` sem vulnerabilidades.
- Regras de acesso das 14 políticas admin reescritas com `(SELECT has_role((SELECT auth.uid()), ...))`. Mesma regra, avaliada uma vez por consulta e não por linha (aviso `auth_rls_initplan` do Supabase).
- Relatórios da revisão do sistema de notificações saíram da raiz para `docs/reviews/notificacoes-clinicas/`, e a imagem original do Canva foi para `docs/assets/`. Links ajustados.
- Ficaram como estão: `bun.lock` e `bunfig.toml`, porque a decisão registrada no design de notificações é usar npm e preservar o `bun.lock`. Pendente: confirmar no log da Vercel se o deploy instala com npm ou bun.
- CSP não mudou. `unsafe-eval` e `https:` amplos exigem testar todas as telas, PDFs incluídos, antes de restringir.

## 2026-12-10 — Verificação em duas etapas (app autenticador)

- A proteção contra senhas vazadas do Supabase exige o plano Pro. No lugar dela: TOTP (Supabase MFA, plano gratuito).
- **Ativação por conta:** ícone de escudo no cabeçalho do painel (`TwoFactorSettings.tsx`). Mostra QR code e chave manual, confirma com o código e permite desativar. O ponto amarelo indica que a conta ainda não ativou.
- **Login:** depois da senha, se a conta tem fator verificado, pede o código (`/auth`, passo "code"). A guarda de `/_authenticated` manda de volta ao código se a sessão estiver só com senha (aal1).
- **Banco e servidor:** `has_role` só confirma admin na sessão aal2 para quem tem fator verificado, e só quando `_user_id` é o próprio usuário. Assim todas as regras de acesso e RPCs exigem o código, e a senha vazada não abre a API. `requireAdmin` passou a usar `rpc("has_role")` com o token da sessão; o caminho alternativo com service role foi removido.
- **Recuperação (sem códigos reserva):** se perder o celular, o suporte remove o fator em Supabase Dashboard → Authentication → Users → usuário → MFA. Recomendação: cadastrar o mesmo QR em dois aparelhos.
- Por enquanto é opcional por conta. Tornar obrigatório para todos fica para depois, quando as 2 contas já tiverem ativado.

## 2026-12-11 — Confirmação em 3 toques (protocolo SouEla 48h)

- A aba Confirmações do CRC virou `ConfirmationTouches.tsx`, com as mensagens em `src/lib/confirmation-protocol.ts`:
  - **Toque 1, 48h antes:** pergunta "Posso confirmar sua presença?", com link de confirmação.
  - **Toque 2, véspera:** quem confirmou recebe os detalhes (duração, exames, "horário reservado só para você", prazo para avisar mudança). Quem não respondeu: Ligar, "Não atendeu" (mensagem pós-ligação) ou "Só mensagem".
  - **Toque 3, no dia:** "Bom dia/Boa tarde… estamos te esperando", com o link do mapa.
- Registro dos toques: `touch_48h_at`, `reminder_sent_at` (véspera, coluna que já existia) e `touch_day_at`. Abrir o WhatsApp já registra o toque, e há botão "Toque feito" para ligações.
- Desmarcar pelo CRC oferece na hora o próximo horário livre (`nextAvailableSlot`: horários do expediente, sem feriados, recessos e ocupados). No follow-up, falta vira "Sentimos sua falta ontem…" e desmarcação já traz o próximo horário.
- Assinatura "equipe da Dra. Michelle Barbosa Tiago" (decisão do usuário). Sem estacionamento na mensagem do dia.
- O lembrete do painel e da rotina automática (`buildWhatsAppReminderMessage`) também saiu do "Passando para lembrar" e passou a perguntar se confirma.
- Os modelos antigos do consultorio.me no banco (`message_templates`) não mudaram. Só são usados pela rotina automática, que está desligada sem webhook.

## 2026-12-11 — Padrão acolhedor anti-falta nos Templates de Mensagens, Mensagens Rápidas e primeiro nome

- **O quê:** reformulados `DEFAULT_TEMPLATES`, `QUICK_WHATSAPP_TEMPLATES` e `renderTemplate` em `src/lib/message-templates.ts`, além das mensagens de `src/lib/reminders.ts`, `src/lib/followups.ts`, `src/lib/confirmation-protocol.ts`, `src/lib/notify-server.ts`, `src/lib/cron-reminders.ts`, `src/lib/signature.server.ts`, `src/routes/_authenticated/painel.tsx`, `src/components/clinical/CRCManager.tsx`, `src/components/clinical/NewAppointmentModal.tsx`, `src/components/clinical/DailyXRayCard.tsx` e `supabase/functions/send-reminders/index.ts`.
- **Estratégia:** substituídos os avisos legados do Consultório.me ("passando para lembrar", "não se esqueça", cancelamento seco, cobrança pós-falta) pelos pilares de redução de no-show: horário reservado com exclusividade + pergunta fechada de confirmação ("Posso confirmar sua presença?"), acolhimento no dia ("Estamos te aguardando hoje às..."), 2ª tentativa humanizada quando sem resposta, desmarcação acolhedora conduzindo a novo dia/turno, pós-falta empático ("Sentimos a sua falta... Está tudo bem com você?") e duas opções de remarcação por iniciativa da Dra. Michelle (com novo horário sugerido ou deixando o paciente escolher o melhor dia), mantendo os tipos `TemplateType`, canais e links assinados existentes.
- **Primeiro nome em todas as comunicações com o paciente:** `firstNameOf` extrai o primeiro nome e normaliza cadastros em caixa alta/baixa (ex.: `"MARIA EDUARDA SILVA"` → `"Maria"`). Em `renderTemplate`, tanto `{{patient_name}}` e `{{patient_first_name}}` quanto `[paciente-nome]` e `[paciente-completo]` enviam apenas o primeiro nome (`{{patient_full_name}}` fica disponível caso algum modelo específico exija o nome completo).
- **Correções técnicas e banco Supabase:**
  - `renderTemplate` unifica `confirmation_link` e `confirm_url`, direciona `[form::ckrmwdthrkctpid::]` / `[form::ckrmwdtcssmtpid::]` para `/anamnese` e avalia `{{#if ...}}` antes das variáveis eliminando quebras triplas quando links opcionais estão vazios.
  - `initializeDefaultTemplates` ("Restaurar padrões" no painel) passa a atualizar registros `is_default = true` já existentes no banco, e os 9 templates legados do Consultório.me em `public.message_templates` no Supabase foram atualizados e complementados com os demais tipos padrão + pós-falta + remarcação pela Dra. Michelle (14 templates no total).

## 2026-12-11 — Ditado por Voz para toda a Tabela de Procedimentos e no Plano de Tratamento

- **O quê:** expandido `src/lib/odontogram-voice.ts`, atualizado `OdontogramVoiceBar.tsx` e `OdontogramView.tsx`, e integrado o ditado por voz diretamente na aba **Plano de Tratamento Ativo** (`PatientsManager.tsx`).
- **Por quê:** a versão inicial do ditado cobria apenas Dentística/Endo/Exo/Coroa/Faceta/Selante/Curativo e exigia número de dente FDI, impedindo ditar procedimentos como raspagem supragengival/subgengival, profilaxia, clareamento, próteses, alinhadores, HOF, laserterapia ou itens customizados da tabela — especialmente no Plano de Tratamento.
- **Como funciona:**
  - `parseOdontogramVoiceInput` agora reconhece todos os 30 procedimentos padrão e qualquer item customizado da tabela (por nome, código ou tokens clínicos), aceita procedimentos de região geral (`Boca Toda`, `Arcadas`, `Face / HOF`, `Sextantes`) sem número de dente, segmenta misturas de região + dente na mesma fala e ignora quantidades clínicas (ex.: `"botox 50 unidades"`).
  - `OdontogramVoiceBar` passou a permitir editar o dente/região diretamente no rascunho e ocultar o seletor de faces quando o procedimento não exige faces.
  - No Plano de Tratamento Ativo (`PatientsManager.tsx`), o botão `Ditar (Voz)` grava diretamente em `odontogram_procedures` com `defaultStatusOverride: "planned"` (e gera evolução em `clinical_records` caso o item seja ditado como concluído).

## 2026-12-12 — Passe visual "anti-IA" na home

- **O quê:** cabeçalho opaco, raio de 12px (`rounded-lg`) em botões e FAQ, convênios em texto corrido, "Como atendemos" em lista 01/02/03, título do hero em uma linha, sem mancha difusa, ícones repetidos, bloco "Avaliações" vazio ou frase de efeito.
- **Título do hero:** caiu de 72px para 46px no desktop, para o script caber na mesma linha de "Excelência em". Os h2 da home desceram um degrau e a coluna de texto do hero ficou mais larga (1.2fr/0.8fr).
- **CTAs:** na home, agendar aparece só no cabeçalho, no hero e no fechamento. A barra fixa do celular e o botão flutuante do WhatsApp (`__root.tsx`) continuam nas demais páginas.
- **Pendente:** novo subtítulo do hero e troca dos adjetivos vagos dependem de redação confirmada com a Dra. Michelle.

## 2026-12-12 — Checklist "anti-IA" no /agendar e nas páginas públicas

- **Agendamento (`BookingModal.tsx`, usado no /agendar e no modal da home):** saíram a faixa de três blocos, os ícones de brilho, os selos, o degradê e as sombras. Cores fixas (`#90464f` e similares) viraram os tokens `primary`/`primary-deep`, e os cantos ficaram em 12px. O banner com logo aparece só no modal. A lógica de horários e o envio não mudaram.
- **Demais páginas:** botões com 12px; /tratamentos em lista, sem o "Conheça este cuidado", que não levava a lugar nenhum; botão do WhatsApp sem pulsação; /agendar no sitemap.
- **Texto:** a ficha não promete mais atendimento "sem riscos".
- **Pendente:** visual da ficha de anamnese, página de Termos.
- **Foto do /sobre:** a imagem do consultório parecia gerada por IA e foi trocada por uma foto da Dra. Michelle enviada pela clínica, só recortada (974×1218), sem upscale por IA para não alterar o rosto.

## 2026-12-12 — Tipografia: Jost nos textos do site

- **O quê:** `--font-sans` passou de Montserrat para Jost (pesos 300 a 800), com peso base 400. Vale para o site e o painel e é a mesma fonte dos PDFs.
- **Por quê:** a marca usa Channel e Futura. A Channel recebida é só para uso pessoal, e os arquivos da Futura vieram sem licença, então nenhuma das duas pode ser publicada. A Jost é a equivalente livre da Futura (OFL).
- **Parisienne removida:** os destaques manuscritos dos títulos (home, /sobre e /anamnese) saíram. A logo e a assinatura são as únicas peças manuscritas.
- **Não fazer:** colocar os arquivos da Channel ou da Futura no repositório sem licença comercial que cubra uso na web.

## 2026-12-12 — Logo refeita a partir do original em alta resolução

- **O quê:** `logo-wine`, `logo-white`, `signature-wine`, `tooth` e `tooth-wine` (em `src/assets` e `public`) foram geradas de novo a partir dos PNGs de 6000px enviados pela clínica. As versões anteriores tinham perdido os traços finos ("Barbosa" lia-se "Barbesa").
- **Cor:** mantido o bordô que o site já usava (`#90464f`). O original colorido usa um tom mais fechado (`#772031`).
- **Formato:** o `logo.svg` enviado só embute uma imagem, então não serve como vetor.

## 2026-12-12 — Visual da ficha de pré-atendimento

- **O quê:** `PatientAnamnesisForm.tsx` e `/anamnese` seguem o padrão das outras páginas: seções separadas por linha fina, cantos de 12px, texto maior e alvos de toque de 44px. O alerta vermelho de alergias foi mantido.
- **Acessibilidade:** perguntas ligadas aos campos e botões com `aria-pressed`.
- **Sem mudança:** as 20 perguntas, as opções e o envio são os mesmos.
- **CTAs:** a barra de agendar e o botão do WhatsApp não aparecem na ficha, porque cobriam as perguntas no celular.
- **Pendente:** as respostas já vêm marcadas (`DEFAULT_ANAMNESIS_ANSWERS`), inclusive "Não" para alergia. Decidir com a Dra. Michelle se o paciente deve responder uma a uma.

## 2026-12-12 — Política de privacidade alinhada ao fluxo real da ficha

- **O quê:** `/privacidade` passou a descrever a conferência da ficha antes do prontuário, o descarte, a correção por complemento, os canais e o prazo de 15 dias. O Google Fonts aparece como fornecedor só do painel, porque o site público hospeda as próprias fontes. `PRIVACY_NOTICE_VERSION` foi para `2026-12-13`.
- **Por quê:** a fila `anamnesis_intakes` é de 10/12 e o texto era de 04/12.
- **Ok da Dra. Michelle:** recebido em 13/12/2026, informado pelo responsável do projeto.
- **Pendente:** validação do jurídico, prazo da fila e registro de leitura na fila.

## 2026-12-13 — Nova direção visual das páginas públicas

- **O quê:** protótipo aprovado aplicado em home, /sobre, /tratamentos, /contato, /agendar e /anamnese. Estilos em `src/site.css`, dentro da classe `site` que o `__root` põe no `<html>` fora de /auth e /painel. Peças comuns em `src/components/site.tsx`, textos e links em `src/lib/site-content.ts`.
- **Marca:** bordô oficial `#772031` na logo, no dente e no favicon (substitui o `#90464f` da entrada de 12/12). Os timbrados em PDF não mudaram.
- **Fontes:** Cormorant Garamond e Manrope (OFL) hospedadas no site. O painel segue com Jost e Playfair pelo Google Fonts.
- **Agendamento:** todo botão Agendar leva a /agendar, sem botão no cabeçalho ou rodapé. Saíram o botão flutuante do WhatsApp e a barra fixa do celular. WhatsApp é só para dúvidas.
- **Avaliações:** o link do protótipo abria outra empresa. O site usa o perfil "Dra. Michelle Barbosa Tiago" (cid 14596747757615837169). Nota, quantidade e data ficam em `GOOGLE_RATING`.
- **Tratamentos:** os seis do protótipo têm texto próprio; os demais serviços ativos no banco aparecem em "Também no consultório".
- **SEO:** removido o canônico da home que o `__root` repetia em todas as páginas; criado `llms.txt`; corrigidos CEP e coordenadas nos dados estruturados.
- **Diferenças do protótipo:** cabeçalho opaco (vidro só sobre a foto), sem inclinação 3D da foto, cartão fora do rosto no celular e rótulos mais escuros para contraste AA.

## 2026-12-13 — Ficha do site: tudo obrigatório e nada respondido de antemão

- **O quê:** as 20 perguntas, o nome e o telefone são obrigatórios, e a ficha abre em branco. "Sim" exige o detalhe. A gravidez ganhou "Não se aplica" e a pergunta 20, "Nenhuma dessas condições". Só as observações são opcionais.
- **Por quê:** a ficha abria com "Não" marcado em alergia, anestesia, gravidez e outras, e quem enviava sem responder registrava isso. Aprovado pela Dra. Michelle, informado pelo responsável do projeto.
- **Como:** `ANAMNESIS_QUESTIONS` e `missingAnamnesisAnswers` (`src/lib/anamnesis.ts`) são a fonte única da tela e do servidor, que recusa ficha incompleta. Pergunta sem resposta sai como "Não respondida", nunca "Não".
- **Também corrigido:** "Há retenção de alimentos?" era gravada como "Não" sem ser perguntada, e o motivo da consulta vinha preenchido com o nome do serviço.
- **Painel:** a mesma regra passou a valer na ficha da equipe (entrada abaixo).

## 2026-12-13 — Anamnese do painel: mesma regra, e respostas presas ao paciente

- **O quê:** a ficha da equipe usa as mesmas perguntas e a mesma validação do site (`AnamnesisQuestions.tsx`), mais "retenção de alimentos" (`STAFF_ANAMNESIS_QUESTIONS`). Abre em branco e só salva completa.
- **Erro grave corrigido:** as respostas ficavam num estado único, que não era limpo ao trocar de paciente nem ao salvar. A ficha de uma pessoa podia abrir com as respostas de outra. Agora o rascunho é guardado por paciente (`anamnesisDrafts`).
- **Alertas:** vêm de `extractClinicalWarnings`, como no site, e passam a incluir pressão alterada. Se o alerta não salvar, a ficha não é gravada e o rascunho fica.
- **Alertas anteriores:** deixaram de ser substituídos (entrada abaixo).

## 2026-12-13 — Alertas clínicos só acumulam

- **O quê:** salvar a anamnese no painel acrescenta alertas aos do paciente (`mergeClinicalWarnings`), sem repetir e sem apagar. Antes, substituía tudo, inclusive o que foi anotado à mão.
- **Remover um alerta** é decisão da Dra. Michelle, em Editar Cadastro. Vale para "Gestante" depois do parto, por exemplo.
- **Também corrigido:** a tela passou a mostrar o alerta novo na hora. Antes, editar o cadastro logo depois regravava o antigo.
- **Busca em produção (só leitura, autorizada):** 18 fichas do painel, 13 pacientes, sem sinal de respostas misturadas entre pacientes.
- **Ficha do site:** ao ser vinculada em "Anamneses a revisar", também acrescenta os alertas ao cadastro (`addClinicalWarnings`). Antes, uma alergia informada pelo site não aparecia no topo do prontuário. Se a gravação falhar, o aviso com o alerta fica na tela até ser fechado.
- **A avaliar:** alergia a alimento não gera alerta em nenhuma das fichas. Fichas do site já vinculadas antes disto seguem sem alerta.

## 2026-12-13 — Agendamento pede nascimento e, para menor, o responsável legal

- **O quê:** `/agendar` exige a data de nascimento do paciente. Com menos de 18 anos, exige também o nome do responsável, e os contatos passam a ser os dele. A regra vale na tela e no servidor (`bookingSchema`).
- **Banco:** `appointments.patient_birth_date` e `guardian_name` (migration `20261214012732`, aplicada em produção em 13/12/2026, antes da publicação). A anonimização da LGPD limpa os dois campos.
- **Painel:** mostra nascimento, idade e responsável no agendamento, e leva esses dados ao criar o prontuário.
- **Erro corrigido:** "Acessar Prontuário" ligava o agendamento a qualquer paciente com o mesmo telefone, sem perguntar. Um filho agendado com o celular da mãe caía no prontuário dela. Agora exige o nome (`findPatientForAppointment`) e recusa nascimentos diferentes.
- **Não mudou:** o agendamento criado pela equipe no painel não pede esses dados.

## 2026-12-17 — Rotinas e Boas Práticas (SDBPF da RDC 1.002/2025), Fase 1

- **O quê:** nova aba do painel com a Série de Documentos de Boas Práticas de Funcionamento (arts. 110–113). Cada documento tem roteiro de seções com o artigo citado, texto, anexo (PDF ou foto), aprovação pelo responsável legal e prazo de revisão de 2 anos. Spec: `docs/spec-rotinas-boas-praticas.md`.
- **Por quê:** o Kit RDC (HTML avulso, dados só no aparelho) não servia no celular nem guardava o PDF assinado. A Dra. Michelle quer usar no celular e no computador, então o módulo entrou no sistema da clínica, com o mesmo login, MFA e Supabase, e não virou um app separado.
- **Decidido com o responsável do projeto:** texto e anexo, ambos; roteiro de seções, sem texto clínico pronto; dados na nuvem; nome "Rotinas e Boas Práticas".
- **Banco:** `practice_documents` (uma linha por versão) e bucket privado `practice-documents`, migration `20261217154544`, aplicada em produção em 17/12/2026, antes do merge (PR #68). Os alertas do Supabase não apontaram nada na tabela nova.
  - Versão aprovada é imutável: trigger, testado no PGlite.
  - Autor e datas vêm do banco.
  - Só admin acessa, por RLS.
  - O anexo não pode ser apagado.
- **Próximas fases:**
  - Fase 2: registros (cargas, livros, validades, log da autoclave) e importação do backup do Kit RDC v13.
  - Fase 3: checklist e relatório para a vigilância.
  - Perfil "equipe" para a ASB.

## 2026-12-17 — Rotinas e Boas Práticas, Fase 2: registros e perfil "equipe"

- **O quê:** cargas, os 11 livros, o log da autoclave, as validades e a importação do backup do Kit RDC v13 passam para o sistema. Spec: `docs/spec-rotinas-boas-praticas.md`, Fase 2.
- **Equipe:** perfil `staff` novo, decidido com o responsável do projeto.
  - Vê só `/rotinas`, lança e lê.
  - Anular, aprovar, configurar e importar ficam com a Dra.
  - A conta é criada por convite pelo painel e desativada com bloqueio do login.
- **Banco:** `practice_records` não pode ser apagado nem editado, só anulado uma vez pela Dra. Autor e datas vêm da sessão, e o lote é único mesmo anulado. Também entram `practice_settings` e `practice_deadlines`.
- **Lógica do v13:** portada para `src/lib/practice-records.ts` e testada com o ACT_LOG real (1.261 ciclos, 19 alarmes, 11 irregularidades).
- **Pendente para produção:**
  - incluir `https://dramichelletiago.com.br/convite` nas Redirect URLs do Supabase Auth;
  - conferir o e-mail de convite, que tem limite de envio no SMTP padrão e vem em inglês.

## 2026-12-17 — Só Rotinas e Boas Práticas: o Kit RDC deixa de existir

- **O quê:** sai a importação do backup do app avulso (tela, lógica, testes e a coluna `imported_from`, migration `20261217180757`). O artifact "Kit RDC" do claude.ai foi apagado.
- **Por quê:** o responsável do projeto decidiu que só Rotinas e Boas Práticas existe. Não havia registros reais no app avulso, então o consultório começa do zero no sistema.
- **Efeito no banco:** todo registro passa a ter autor da sessão. Não há mais anulação nem autor pré-preenchidos.

## 2026-12-17 — Rotinas e Boas Práticas, Fase 3: checklist e relatório

- **O quê:** checklist dos 51 itens da RDC e relatório para a vigilância. Spec: `docs/spec-rotinas-boas-praticas.md`, Fase 3.
- **Decidido com o responsável do projeto:**
  - só a Dra. marca o checklist;
  - o relatório é uma página para imprimir ou salvar em PDF pelo navegador;
  - identificação e perfil ficam em Equipe e configurações.
- **Checklist:** marca N/A sozinho conforme o perfil. A liminar de 13/12/2026 tira 8 itens do Capítulo III da porcentagem.
- **Banco:** `practice_checklist`, migration `20261217183702`.
- **Interface:** a seção se chama "Relatório RDC" para não confundir com a aba "Relatórios" da agenda.

## 2026-12-22 — Relato do atendimento

- **O quê:** "Contar atendimento" no prontuário transforma o relato da Dra. em odontograma, evolução, orçamento, pagamento, alerta e retorno, sempre depois da revisão dela. Spec: `docs/spec-relato-atendimento.md`.
- **Leitura por regras** (`src/lib/visit-narrative.ts`), sem IA: não há custo nem envio do prontuário a terceiros. A escolha do item da tabela reaproveita o ditado (`parseOdontogramVoiceInput`).
- **Sem migration:** a gravação é em etapas (`src/lib/visit-narrative-save.ts`), com ids gerados na tela, e pode ser repetida sem duplicar.
- **Uma evolução por relato**, com o nome do que foi feito no título. É o que mantém o retorno de 6 meses após limpeza.
- **Parcelamento só no cartão:** a aprovação de orçamento segue lançando o valor inteiro como pago. Não existe parcela a receber do paciente, então não há controle de parcelas.

## 2026-12-22 — Tela Hoje como entrada do painel

- **O quê:** `/painel` abre em Hoje (consultas, recebimentos, orçamentos em aberto e retornos). A Agenda continua no menu. Spec: `docs/designs/hoje-consultorio.md`.
- **Só leitura:** a tela não grava nada. "Registrar" abre a ficha, onde fica o "Contar atendimento".
- **Datas:** `clinical_records.record_date` tem hora e vem em UTC. O dia mostrado é sempre o de Belém.
- **Retorno de menor:** a mensagem é para o responsável, quando ele está no cadastro.
- **Ajustes de 22/12:** "Pagamentos em atraso" só aparece quando há atraso ou falha ao carregar; quem já foi atendido mostra "Ver prontuário"; "Novo agendamento" fica só no celular, porque o cabeçalho já tem o botão por extenso.
- **IA descartada por ora:** a leitura do relato por IA (PR #76) foi fechada sem merge. O "Contar atendimento" segue só com as regras locais.

## 2026-12-30 — Restaurações em ionômero de vidro na tabela

- **O quê:** três itens novos (1, 2 e 3+ faces), com o mesmo comportamento das restaurações em resina na tabela, no odontograma, no ditado, no "Contar atendimento" e no atalho de evolução.
- **Por quê:** a Dra. procurou o procedimento e só havia "Curativo / Forramento (CIV/Dycal)", que continua existindo para o provisório.
- **Tabela já personalizada:** ela fica no navegador e escondia itens novos. A chave passou para `v2`; a leitura da `v1` só acrescenta os três itens e mantém preços e exclusões.
- **Preços:** iguais aos da resina, por decisão do responsável do projeto.
- **A revisar com a Dra.:** textos de evolução e códigos. Os códigos `CLIN-CIV-*` são internos, não TUSS.
