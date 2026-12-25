# Identidade visual — plano de implementação

**Objetivo:** aplicar o manual aprovado à prévia, mantendo UX e dados intactos.
**Arquitetura:** ativos oficiais locais, tokens compartilhados, UI pública e marca responsiva. React/TanStack/CSS já existentes.
**Spec:** `docs/superpowers/specs/2026-12-25-identidade-visual-design.md`.

- [x] Criar teste de contraste, tokens e referências oficiais em `src/lib/brand-guidelines.test.ts`; verificar falha antes de editar.
- [x] Copiar variantes de logo/dente/ícones do kit sem alterações e Jost variável com licença OFL; adaptar `src/site.css`, preload em `src/routes/__root.tsx`, componentes de cabeçalho, marca, rodapé e contato; manter controles semânticos.
- [x] Ajustar marca compacta onde não cabem 180 px; substituir expressão de especialização não comprovada; preservar fotos, links, labels e ações.
- [x] Executar testes, typecheck, lint, build e verificação local em larguras 320/390/1440, incluindo calendário e ficha com dados fictícios; conferir contraste, largura de logos, console, sem alteração em produção. Registrar limitações de fontes/fotos.
- [x] Revisar diff e salvar commit local; mostrar a prévia para decisão do responsável.
