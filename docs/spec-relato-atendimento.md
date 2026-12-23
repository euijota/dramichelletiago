# Relato do atendimento

## O quê

Botão **Contar atendimento** no prontuário. A Dra. escreve ou dita como foi a consulta, revisa o que o sistema entendeu e salva tudo de uma vez: odontograma, evolução, orçamento, pagamento do dia, alerta de saúde e retorno. No fim, a mensagem para o paciente fica pronta para abrir no WhatsApp.

## Por quê

Hoje esses registros ficam em abas diferentes. A ideia veio da análise do sistema para dentistas da Altra Labs (dezembro de 2026), feita só pelo que é visível no site. Nenhum código, texto ou imagem deles foi usado.

## Regras

- **Nada é gravado antes da revisão.** O relato é lido no navegador por regras fixas, sem IA e sem enviar o texto a terceiros. O botão Ditar usa o reconhecimento de voz do navegador, como o ditado que já existe.
- **Sempre no prontuário aberto.** O sistema não escolhe o paciente pelo nome. Se o relato citar outra pessoa, aparece um aviso. O rascunho some ao trocar de paciente.
- **Sem passos clínicos inventados.** A evolução leva o texto da Dra. e a lista de procedimentos, sem o texto-modelo da tabela.
- **Sem duplicar o plano.** Procedimento em aberto no mesmo dente é atualizado. O que já está planejado não se repete nem entra em novo orçamento.
- **Alertas de saúde só somam** e são gravados primeiro. Se falharem, nada mais é gravado.
- **Falha no meio:** "Salvar o restante" continua de onde parou. Ids fixos e a chave de idempotência do pagamento evitam duplicidade.
- **Retorno:** a data dita pela Dra. substitui o alerta atual, inclusive o automático de 6 meses após limpeza.

## Critérios de aceite

- [x] O exemplo completo gera os itens, valores, retorno e pagamento corretos (`visit-narrative.test.ts`).
- [x] Idade, prazo, parcela, valor, hora e data não viram dente.
- [x] Negação ("sem cárie", "nega alergia") não gera registro.
- [x] Repetir depois de uma falha não duplica (`visit-narrative-save.test.ts`).
- [x] Uso em 375px e 1280px sem rolagem lateral.
- [ ] Teste no painel real, com login, em um paciente de teste.

## Fora desta versão

- **Parcelas a receber.** O consultório só parcela no cartão, então o valor inteiro entra no Caixa como pago na aprovação. Não há parcela a cobrar do paciente.
- Tela própria de laboratório. Por enquanto, o item fica "Em andamento" com a data de envio na observação.
