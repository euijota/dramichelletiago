# Inventário de dados pessoais (registro das operações — LGPD, art. 37)

> **Rascunho para validação do jurídico.** Montado a partir do que o sistema faz em 13/12/2026.
> Controladora: **Dra. Michelle Barbosa Tiago, pessoa física**, CRO-AP 596. Encarregada: a própria Dra.

## 1. Operações de tratamento

| # | Operação | Titulares | Dados | Finalidade | Base legal | Onde fica | Quem acessa | Guarda |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Agendamento pelo site | Pacientes e responsáveis | Nome, data de nascimento, nome do responsável legal (menores), telefone, e-mail (opcional), convênio, observações (opcional), data/hora, protocolo, ciência do aviso (versão, data/hora) | Marcar a consulta e saber quem responde pelo menor | Art. 7º, V | Supabase (`appointments`) | Equipe autorizada no painel | Sem prontuário e não realizado: **5 anos**, critério do consultório (referência: CDC, art. 27, prazo para reclamações; não é obrigação de guarda). Depois, anonimização automática mensal (`lgpd_anonymize_expired_appointments`), só para quem também foi cadastrado há mais de 5 anos. Limpa nome, data de nascimento, responsável, telefone, e-mail, observações, código da importação, motivo livre e cópias na fila de notificações. Com prontuário: segue o prontuário |
| 2 | Confirmação e lembretes | Pacientes | Nome, telefone, data/hora, serviço, links de confirmar/cancelar | Reduzir faltas | Art. 7º, V | Supabase + WhatsApp do consultório | Equipe | Links expiram sozinhos |
| 3 | Aviso de novo agendamento à Dra. | Pacientes | Só protocolo, data e hora | Avisar a profissional | Art. 7º, IX | Formspree (e-mail) e Resend, se configurado | Dra. | Conforme o fornecedor |
| 4 | Agenda da profissional | Pacientes | Primeiro nome + inicial, serviço, horário, protocolo | Organizar a agenda | Art. 7º, V | Google Agenda | Dra. | Enquanto houver o evento |
| 5 | Cadastro (ficha) | Pacientes e responsáveis legais | Identificação, documentos, endereço, contatos, convênio, dados do responsável | Atendimento | Art. 7º, V e 11, II, "f" | Supabase (`patients`) | Equipe | Junto com o prontuário |
| 6 | Anamnese | Pacientes | Histórico de saúde, alergias, medicamentos e respostas do questionário | Atendimento seguro | Art. 11, II, "f" | Supabase (`clinical_records`) | Equipe | 20 anos (prontuário) |
| 6a | Ficha de pré-atendimento pelo site (fila de conferência) | Pacientes | Nome, telefone, e-mail e respostas de saúde | Receber a ficha e confirmar a identidade antes do prontuário | Art. 11, II, "f" | Supabase (`anamnesis_intakes`) | Contas de administrador. **A leitura na fila não gera registro na trilha de auditoria** | Vinculada: segue o prontuário. Descartada: dados e respostas apagados na hora. **Pendente: sem prazo definido** |
| 7 | Prontuário odontológico | Pacientes | Evoluções, odontograma, procedimentos, fotos clínicas, exames, receitas, atestados, orçamentos e pagamentos | Atendimento e obrigação legal | Art. 11, II, "a" e "f" | Supabase (tabelas e arquivos) | Equipe | **Mínimo de 20 anos** do último registro (Lei 13.787/2018). Arquivar, nunca apagar |
| 8 | Assinatura eletrônica | Pacientes e responsáveis | Nome, papel, contato mascarado, IP, navegador, rubrica, hash e PDF assinado | Provar autoria e integridade | Art. 7º, VI e 11, II, "d" | Supabase (`signature_*`) + WhatsApp/e-mail para o código | Equipe | Junto com o documento/prontuário |
| 9 | Retorno e relacionamento (CRC) | Pacientes | Nome, telefone, data de retorno, aniversário | Lembrar retorno e manter contato sobre o tratamento | Art. 7º, IX | Supabase | Equipe | Enquanto for paciente. Para de receber se pedir |
| 10 | Trilha de auditoria | Equipe e pacientes | Quem, quando, ação, registro (sem conteúdo clínico) | Segurança e prestação de contas | Art. 7º, II e IX | Supabase (`clinical_audit_log`) | Dra. (aba "Histórico de Acesso") | **20 anos**, junto com o prontuário (Lei 13.787/2018). Sem descarte |
| 11 | Registros de acesso ao site | Visitantes | IP, data/hora, página | Segurança e obrigação legal | Art. 7º, II | Vercel / Supabase (logs) | Suporte técnico | Período mantido pelos provedores de hospedagem. A guarda de 6 meses do Marco Civil (art. 15) obriga provedores pessoa jurídica; a controladora é pessoa física |
| 12 | Rotinas e Boas Práticas (SDBPF, RDC 1.002/2025) | Equipe e responsáveis do consultório; terceirizados | Texto dos POPs, protocolos e planos; anexos (PDF assinado, licenças, contratos). No item II podem entrar fichas funcionais, formação e **saúde ocupacional dos funcionários** | Cumprir a RDC e mostrar à vigilância sanitária | Art. 7º, II; dados de saúde: art. 11, II, "a" | Supabase (`practice_documents` e bucket privado `practice-documents`, com link assinado de 5 min) | Só contas de administrador, com verificação em duas etapas quando ativada | Versão aprovada e anexo **não podem ser apagados**: são o histórico que a vigilância pode pedir. **Sem prazo de descarte definido.** Anexar só o necessário de saúde ocupacional |
| 13 | Contas da equipe e registros da RDC | Equipe do consultório | Nome e e-mail da conta; nome de quem lançou ou anulou cada registro (cargas, livros, logs da autoclave) | Dar acesso só ao necessário e provar quem fez cada registro (RDC 1.002/2025) | Art. 7º, II | Supabase Auth, `user_roles`, `practice_records` | Dra. (lista e desativa); a equipe vê os nomes nos registros | Conta: até a desativação (o login é bloqueado, o cadastro fica para manter a autoria). Registros: **mínimo de 5 anos** (art. 92), sem apagar |
| 14 | Identificação do serviço no relatório da RDC | Responsável legal, RT e substituto | Nome, CPF (se pessoa física), CRO, endereço e licença do serviço | Identificar o serviço no relatório para a vigilância sanitária | Art. 7º, II | Supabase (`practice_settings`) | Dra.; a equipe vê no relatório | Enquanto o serviço funcionar; atualizar quando mudar o RT |
| 15 | Leitura do relato do atendimento por IA (**desligada até a Dra. autorizar**) | Pacientes | Texto do atendimento, com dados de saúde. Nome do paciente e do responsável, CPF, telefone e e-mail são retirados antes do envio; **outros nomes ou detalhes ditados podem passar** | Organizar o relato em campos, que a Dra. revisa antes de salvar | Art. 11, II, "f" (validar) | Google (API do Gemini), só para processar; o resultado fica no Supabase | Dra. | No fornecedor: registro temporário para detectar abuso (conferir o prazo nos termos vigentes). **Proibido usar chave sem faturamento com pacientes reais:** no uso gratuito o Google pode usar e revisar o texto. No sistema: segue o prontuário |

## 2. Fornecedores (operadores)

| Fornecedor | Função | Dados que recebe | Fora do Brasil? | Contrato/DPA conferido? |
| --- | --- | --- | --- | --- |
| Supabase | Banco de dados, arquivos e login | Todos os dados do sistema | Verificar a região do projeto | ☐ |
| Vercel | Hospedagem do site e do sistema | Tráfego e registros de acesso | Sim (EUA e outras regiões) | ☐ |
| Google (Agenda e Apps Script) | Agenda da Dra. | Primeiro nome + inicial, serviço, horário | Sim | ☐ |
| Google Fonts | Fontes do painel (o site público usa fontes próprias) | IP de quem usa o painel | Sim | ☐ |
| Formspree | E-mail de aviso de agendamento | Protocolo, data e hora | Sim (EUA) | ☐ |
| Resend (se configurado) | E-mails (código de assinatura) | E-mail do paciente e o código | Sim (EUA) | ☐ |
| Google, API do Gemini (se a leitura por IA for ligada) | Organizar o relato do atendimento | Texto do atendimento sem os dados de identificação da operação 15 | Sim (EUA) | ☐ |
| Meta (WhatsApp) | Mensagens com pacientes | Telefone e o conteúdo das mensagens enviadas | Sim | ☐ |

## 3. Medidas de segurança já implementadas
- Painel só para a equipe autorizada (login e regras de acesso no banco).
- Prontuário e agendamentos não podem ser apagados pelo painel: são arquivados.
- Trilha de auditoria que ninguém consegue alterar.
- Conexão criptografada (HTTPS). Chaves de integração apenas no servidor.
- Documentos assinados com código de verificação, hash e QR code.
- Avisos externos com dados mínimos (e-mail e Google Agenda sem telefone nem observações).
- Limite de tentativas no agendamento e na assinatura.

## 4. Pendências para o jurídico
1. Prazos aplicados (validar): agendamento sem atendimento 5 anos e depois anonimizado (critério do consultório com referência no CDC, art. 27, que trata de prazo para reclamações, não de guarda obrigatória); prontuário e trilha de auditoria no mínimo 20 anos (Lei 13.787/2018); registros técnicos do site pelo período dos provedores.
2. Conferir os contratos/DPAs e as transferências internacionais da tabela 2.
3. Decidir e registrar se é necessário um Relatório de Impacto (RIPD), dado o tratamento de dados de saúde.
4. Definir o prazo para apagar fichas de pré-atendimento não vinculadas (sugestão técnica: 90 dias, com aviso no painel) e registrar na trilha quem lê fichas na fila.
5. Conferir quem tem conta de administrador e se todos precisam ler dados de saúde.
6. Validar o texto da política de privacidade de 13/12/2026.
7. Revisar este inventário pelo menos uma vez por ano e a cada fornecedor ou funcionalidade nova.
