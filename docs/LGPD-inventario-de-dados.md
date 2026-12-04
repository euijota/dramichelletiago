# Inventário de dados pessoais (registro das operações — LGPD, art. 37)

> **Rascunho para validação do jurídico.** Montado a partir do que o sistema faz em 04/12/2026.
> Controladora: **Dra. Michelle Barbosa Tiago, pessoa física**, CRO-AP 596. Encarregada: a própria Dra.

## 1. Operações de tratamento

| # | Operação | Titulares | Dados | Finalidade | Base legal | Onde fica | Quem acessa | Guarda |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Agendamento pelo site | Pacientes e responsáveis | Nome, telefone, e-mail (opcional), convênio, observações (opcional), data/hora, protocolo, ciência do aviso (versão, data/hora) | Marcar a consulta | Art. 7º, V | Supabase (`appointments`) | Equipe autorizada no painel | **A definir** para agendamentos que não viraram atendimento. Hoje: arquivados, sem descarte |
| 2 | Confirmação e lembretes | Pacientes | Nome, telefone, data/hora, serviço, links de confirmar/cancelar | Reduzir faltas | Art. 7º, V | Supabase + WhatsApp do consultório | Equipe | Links expiram sozinhos |
| 3 | Aviso de novo agendamento à Dra. | Pacientes | Só protocolo, data e hora | Avisar a profissional | Art. 7º, IX | Formspree (e-mail) e Resend, se configurado | Dra. | Conforme o fornecedor |
| 4 | Agenda da profissional | Pacientes | Primeiro nome + inicial, serviço, horário, protocolo | Organizar a agenda | Art. 7º, V | Google Agenda | Dra. | Enquanto houver o evento |
| 5 | Cadastro (ficha) | Pacientes e responsáveis legais | Identificação, documentos, endereço, contatos, convênio, dados do responsável | Atendimento | Art. 7º, V e 11, II, "f" | Supabase (`patients`) | Equipe | Junto com o prontuário |
| 6 | Anamnese | Pacientes | Histórico de saúde, alergias, medicamentos e respostas do questionário | Atendimento seguro | Art. 11, II, "f" | Supabase (`clinical_records`) | Equipe | 20 anos (prontuário) |
| 7 | Prontuário odontológico | Pacientes | Evoluções, odontograma, procedimentos, fotos clínicas, exames, receitas, atestados, orçamentos e pagamentos | Atendimento e obrigação legal | Art. 11, II, "a" e "f" | Supabase (tabelas e arquivos) | Equipe | **Mínimo de 20 anos** do último registro (Lei 13.787/2018). Arquivar, nunca apagar |
| 8 | Assinatura eletrônica | Pacientes e responsáveis | Nome, papel, contato mascarado, IP, navegador, rubrica, hash e PDF assinado | Provar autoria e integridade | Art. 7º, VI e 11, II, "d" | Supabase (`signature_*`) + WhatsApp/e-mail para o código | Equipe | Junto com o documento/prontuário |
| 9 | Retorno e relacionamento (CRC) | Pacientes | Nome, telefone, data de retorno, aniversário | Lembrar retorno e manter contato sobre o tratamento | Art. 7º, IX | Supabase | Equipe | Enquanto for paciente. Para de receber se pedir |
| 10 | Trilha de auditoria | Equipe e pacientes | Quem, quando, ação, registro (sem conteúdo clínico) | Segurança e prestação de contas | Art. 7º, II e IX | Supabase (`clinical_audit_log`) | Dra. (aba "Histórico de Acesso") | **A definir** (sugestão: igual ao prontuário) |
| 11 | Registros de acesso ao site | Visitantes | IP, data/hora, página | Segurança e obrigação legal | Art. 7º, II | Vercel / Supabase (logs) | Suporte técnico | Prazo legal aplicável (Marco Civil, art. 15) |

## 2. Fornecedores (operadores)

| Fornecedor | Função | Dados que recebe | Fora do Brasil? | Contrato/DPA conferido? |
| --- | --- | --- | --- | --- |
| Supabase | Banco de dados, arquivos e login | Todos os dados do sistema | Verificar a região do projeto | ☐ |
| Vercel | Hospedagem do site e do sistema | Tráfego e registros de acesso | Sim (EUA e outras regiões) | ☐ |
| Google (Agenda e Apps Script) | Agenda da Dra. | Primeiro nome + inicial, serviço, horário | Sim | ☐ |
| Formspree | E-mail de aviso de agendamento | Protocolo, data e hora | Sim (EUA) | ☐ |
| Resend (se configurado) | E-mails (código de assinatura) | E-mail do paciente e o código | Sim (EUA) | ☐ |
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
1. Prazo de guarda dos agendamentos que não viraram atendimento e da trilha de auditoria.
2. Conferir os contratos/DPAs e as transferências internacionais da tabela 2.
3. Decidir e registrar se é necessário um Relatório de Impacto (RIPD), dado o tratamento de dados de saúde.
4. Revisar este inventário pelo menos uma vez por ano e a cada fornecedor ou funcionalidade nova.
