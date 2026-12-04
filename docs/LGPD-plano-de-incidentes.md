# Plano de resposta a incidentes de segurança (LGPD, art. 48 · Resolução ANPD nº 15/2024)

> **Rascunho para validação do jurídico.** Controladora: Dra. Michelle Barbosa Tiago (pessoa física).

## O que é incidente
Qualquer acesso, perda, alteração, vazamento ou divulgação **não autorizada** de dados pessoais. Exemplos:
- celular ou computador da clínica perdido ou roubado com o painel logado;
- senha do painel compartilhada ou descoberta;
- documento de paciente enviado para o contato errado;
- ataque ou falha num fornecedor (Supabase, Vercel, Google, Meta);
- alguém da equipe acessando prontuário sem motivo (a aba "Histórico de Acesso" ajuda a detectar).

## Quem faz o quê

| Papel | Quem | Contato |
| --- | --- | --- |
| Decide e comunica | Dra. Michelle (controladora e encarregada) | (96) 98111-1157 · dramichellebarbosatiago@gmail.com |
| Contém e investiga no sistema | Suporte técnico do sistema | _preencher_ |
| Orienta sobre a comunicação | Jurídico | _preencher_ |

## Passo a passo

### 1. No mesmo dia: conter
- Trocar a senha do painel e encerrar as sessões. Se o dispositivo foi perdido, sair da conta remotamente.
- Avisar o suporte técnico. Ele pode bloquear o acesso, trocar chaves de integração e preservar os registros.
- **Não apagar nada.** A trilha de auditoria e os registros do sistema são a prova do que aconteceu.

### 2. Em até 1 dia útil: avaliar
Registrar numa ficha do incidente:
- o que aconteceu, quando e como foi descoberto;
- quais dados e quantos pacientes foram afetados (dados de saúde? menores?);
- se os dados estavam protegidos (por exemplo, arquivo com senha);
- o risco para os pacientes: discriminação, fraude, constrangimento, dano financeiro.

**Dados de saúde e de menores aumentam o risco.** Na dúvida, trate como relevante.

### 3. Em até 3 dias úteis: comunicar (se houver risco ou dano relevante)
- **ANPD:** pelo formulário de Comunicação de Incidente de Segurança (CIS) no site da ANPD, no prazo de **3 dias úteis** a partir do conhecimento do incidente. Não conte com prazo em dobro.
- **Pacientes afetados:** no mesmo prazo, em linguagem simples e por canal individual (WhatsApp ou e-mail confirmados). Informar o que aconteceu, quais dados, o que a clínica fez e o que o paciente pode fazer, com o contato da Dra.
- Se ainda faltar alguma informação, comunique o que já se sabe e complemente depois.

### 4. Depois: corrigir e registrar
- Corrigir a causa (por exemplo: ativar verificação em duas etapas, revisar quem tem acesso, trocar o fornecedor).
- Guardar a ficha do incidente, mesmo dos que **não** precisaram ser comunicados. A ANPD pode pedir esse registro (Res. 15, art. 10).

## Ficha do incidente (modelo)
- Data/hora da descoberta:
- Como foi descoberto:
- Descrição:
- Dados e titulares afetados (quantidade, categorias, saúde/menores?):
- Medidas de contenção (o quê, quando, quem):
- Avaliação de risco e decisão de comunicar (com justificativa):
- Comunicações feitas (ANPD: data e protocolo; pacientes: data e canal):
- Medidas para não repetir:

## Prevenção já em vigor
Login no painel; regras de acesso no banco; nada é apagado (só arquivado); trilha de auditoria que ninguém altera; avisos externos com dados mínimos; chaves só no servidor.
