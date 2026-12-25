# Identidade visual — alinhamento à diretriz de 25/12/2026

Objetivo: adequar a prévia local aprovada de UI/UX ao manual de 9 páginas enviado pelo responsável, sem regressão nos fluxos, sem banco ou envio de mensagens, sem publicar.

- Priorizar o kit oficial local (logo completo e dente em SVG vinho/marfim/ouro rosé; ícones oficiais de contato), sem redesenhar. Logo completo com largura mínima 180 px, dente nos espaços pequenos. Preservar fotos reais atuais; não inventar imagens nem alterar o enquadramento aprovado.
- Cormorant Garamond nos títulos; Futura é a fonte solicitada pelo manual. Sem licença de incorporação web comprovada para Futura, usar Jost variável local (OFL), alternativa já adotada nos documentos. Não redistribuir Futura nem acrescentar fornecedor.
- Usar paleta oficial (#772031, #F6F1EA, #C08A7A, #4F1F27, #CBB88A, #2B2426; neutros #8E6A6E, #B7A898, #5A3A26, #A65A48, #EDE3D3, #F2EEE7, #DDD5C8). Clay Rose nos CTAs de agendamento; texto branco com contraste >4,5. Vinho/grafite/walnut em textos pequenos, rose e dourado apenas como detalhes em fundo escuro, sem comprometer avisos semânticos de segurança no painel. Preservar o tema de login e o layout funcional.
- Manter o agendamento somente pelo site, WhatsApp para dúvidas, remover alegação de especialização não comprovada dos metadados. Nenhuma mudança em agenda, autenticação, formulários, prontuários, dados, termos ou mensagens automáticas.
- Abordagem: evoluir tokens e componentes de marca existentes em vez de redesenhar o site ou trocar bibliotecas; CSS responsivo mantendo a jornada integrada.
- Critério: tests, typecheck, lint e build, inspeção visual de páginas públicas em 320/390/1440 e teste de interação sintética do calendário/ficha, sem submissão. Preview local; publicação depende de autorização separada. Se recursos oficiais não puderem ser confirmados, registrar a limitação.

## Referência para revisões futuras

Esta diretriz é a fonte para revisões de UI/UX do site e painel, antes de publicar. Os SVGs em `src/assets/brand` são cópias binariamente idênticas do kit do consultório; não alterar traçado, proporção nem cores. Manter o sistema de agenda/anamnese e demais módulos, sem alterar regras operacionais durante ajustes de identidade. A fonte Jost variável é a exceção documentada (SIL OFL, junto de `Jost-OFL.txt`); migrar para Futura somente com licença de uso web comprovada. As fotografias reais já aprovadas foram preservadas, sem correspondência binária verificada com um novo kit fotográfico. Os ícones de operação clínica e avisos funcionais não são ornamentos de marca e mantêm sua semântica.
