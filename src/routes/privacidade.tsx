import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Política de privacidade e tratamento de dados pessoais do consultório da Dra. Michelle Barbosa Tiago.",
      },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br/privacidade" }],
  }),
  component: Privacidade,
});

function Privacidade() {
  const lastUpdated = "14 de dezembro de 2026";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 bg-background/85 backdrop-blur-xl sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-6">
          <Link
            to="/"
            aria-label="Voltar para a página inicial"
            className="inline-flex min-h-11 shrink-0 items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          >
            <Logo showName={false} className="sm:hidden h-9" />
            <Logo className="hidden sm:inline-block sm:w-[180px]" />
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          >
            <span aria-hidden="true">←</span>
            Voltar ao site
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-16">
        <article className="prose prose-neutral dark:prose-invert max-w-none">
          <h1 className="font-display text-4xl text-foreground mb-2">Política de Privacidade</h1>
          <p className="text-muted-foreground mb-8">Última atualização: {lastUpdated}</p>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">1. Controladora</h2>
            <p>
              <strong>Dra. Michelle Barbosa Tiago</strong>, Cirurgiã-Dentista inscrita sob o
              registro profissional <strong>CRO-AP 596</strong>, com consultório na Travessa Joaquim
              Pinheiro Borges, 964 — Alvorada, Macapá/AP, e-mail:{" "}
              <a href="mailto:dramichellebarbosatiago@gmail.com" className="underline">
                dramichellebarbosatiago@gmail.com
              </a>
              .
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">2. Dados tratados</h2>
            <p>
              <strong>No agendamento pelo site:</strong> nome completo e data de nascimento do
              paciente, nome do responsável legal (quando o paciente tem menos de 18 anos),
              telefone/WhatsApp, e-mail (opcional), tipo de atendimento (particular ou convênio e
              qual plano), observações (opcional), data e horário escolhidos e o protocolo gerado.
            </p>
            <p className="mt-2">
              <strong>Na ficha de pré-atendimento pelo site (dados de saúde):</strong> nome,
              telefone, e-mail (se informado no agendamento) e as respostas sobre motivo da
              consulta, alergias, medicamentos, gravidez, condições de saúde, hábitos e histórico
              odontológico. A ficha enviada passa por conferência: a equipe confirma quem é o
              paciente e só então a inclui no prontuário.
            </p>
            <p className="mt-2">
              <strong>No atendimento (dados de saúde):</strong> ficha de cadastro (documentos,
              endereço, convênio e, para menores, dados do responsável legal), questionário de
              anamnese, prontuário odontológico (evoluções, odontograma, procedimentos, receitas,
              atestados, orçamentos e pagamentos) e documentos assinados.
            </p>
            <p className="mt-2">
              <strong>Na assinatura eletrônica de documentos:</strong> nome e papel de quem assina
              (paciente ou responsável), contato usado para o código de verificação (guardado
              mascarado), data e hora, endereço IP, navegador utilizado, rubrica e a impressão
              digital (hash) do documento, para comprovar a autenticidade.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              3. Finalidade e base legal (LGPD)
            </h2>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-2 font-semibold">Finalidade</th>
                  <th className="text-left p-2 font-semibold">Base legal</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border">
                  <td className="p-2">Agendar, confirmar e lembrar consultas</td>
                  <td className="p-2">
                    Procedimentos preliminares e execução de contrato (Art. 7º, V)
                  </td>
                </tr>
                <tr className="border-b border-border">
                  <td className="p-2">
                    Atendimento odontológico, anamnese e prontuário (dados de saúde)
                  </td>
                  <td className="p-2">
                    Tutela da saúde, por profissional de saúde (Art. 11, II, &quot;f&quot;)
                  </td>
                </tr>
                <tr className="border-b border-border">
                  <td className="p-2">Guarda do prontuário pelo prazo legal</td>
                  <td className="p-2">
                    Cumprimento de obrigação legal (Art. 7º, II e 11, II, &quot;a&quot;)
                  </td>
                </tr>
                <tr className="border-b border-border">
                  <td className="p-2">Assinatura eletrônica e prova de documentos</td>
                  <td className="p-2">
                    Exercício regular de direitos (Art. 7º, VI e 11, II, &quot;d&quot;)
                  </td>
                </tr>
                <tr className="border-b border-border">
                  <td className="p-2">Lembrete de retorno e contato sobre o tratamento</td>
                  <td className="p-2">Legítimo interesse (Art. 7º, IX)</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">4. Compartilhamento</h2>
            <p>
              Os dados{" "}
              <strong>
                não são vendidos, alugados ou compartilhados com terceiros para fins comerciais
              </strong>
              . Usamos apenas os fornecedores necessários para o funcionamento do sistema, que
              tratam os dados em nome da clínica:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                <strong>Supabase</strong> — banco de dados, arquivos e login do painel, onde ficam
                cadastro, fichas de pré-atendimento, prontuário e documentos assinados
              </li>
              <li>
                <strong>Vercel</strong> — hospedagem do site e do sistema
              </li>
              <li>
                <strong>Google (Google Agenda)</strong> — agenda da profissional, com o primeiro
                nome, a inicial do sobrenome, o serviço e o horário
              </li>
              <li>
                <strong>Formspree</strong> — aviso por e-mail à profissional sobre novo agendamento,
                apenas com protocolo, data e horário
              </li>
              <li>
                <strong>Resend</strong> — envio de e-mails (por exemplo, código de verificação da
                assinatura), quando o paciente escolhe o e-mail
              </li>
              <li>
                <strong>Google Fonts</strong> — fontes do painel da equipe. O site público usa
                fontes próprias, então a visita de pacientes não envia dados a esse serviço
              </li>
              <li>
                <strong>WhatsApp (Meta)</strong> — mensagens de confirmação, lembretes e códigos
                trocados entre a clínica e o paciente
              </li>
            </ul>
            <p className="mt-2">
              Alguns desses fornecedores podem armazenar dados fora do Brasil, sempre com
              compromissos contratuais de proteção de dados.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">5. Retenção</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li>
                Prontuário, anamnese incluída no prontuário, documentos assinados e o histórico de
                acesso ao prontuário: no mínimo <strong>20 anos</strong> a partir do último registro
                (Lei 13.787/2018). Esses registros não são apagados pelo sistema; ficam arquivados
                até o fim do prazo.
              </li>
              <li>
                Ficha de pré-atendimento enviada pelo site e ainda não incluída no prontuário: fica
                em conferência até a equipe confirmar quem é o paciente. Se for descartada (por
                exemplo, teste, envio repetido ou pessoa não identificada), o nome, os contatos e as
                respostas são apagados, e fica apenas o registro de que houve um envio.
              </li>
              <li>
                Solicitações de agendamento que não viraram atendimento: <strong>5 anos</strong>{" "}
                (critério do consultório, tendo como referência o prazo para reclamações do
                consumidor no Código de Defesa do Consumidor, art. 27). Depois disso, nome,
                telefone, e-mail e observações são anonimizados automaticamente.
              </li>
              <li>
                Registros técnicos de acesso ao site: pelo período mantido pelos provedores de
                hospedagem, usados apenas para segurança.
              </li>
              <li>
                Links de confirmação, cancelamento e assinatura expiram e são descartados
                automaticamente.
              </li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              6. Seus direitos (Art. 18 LGPD)
            </h2>
            <p>Você pode, a qualquer momento, solicitar:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Confirmação de tratamento e acesso aos dados, inclusive cópia do prontuário</li>
              <li>Correção de dados incompletos, inexatos ou desatualizados</li>
              <li>Anonimização, bloqueio ou eliminação de dados desnecessários/excessivos</li>
              <li>Portabilidade dos dados</li>
              <li>Informação sobre os fornecedores com quem compartilhamos</li>
              <li>Revogação do consentimento, quando ele for a base do tratamento</li>
            </ul>
            <p className="mt-2">
              <strong>Correção de informação de saúde:</strong> se algo na sua ficha ou no
              prontuário estiver errado, avise a clínica. No prontuário, a correção é registrada
              como um complemento com data, sem apagar o registro original.
            </p>
            <p className="mt-2">
              O prontuário não pode ser eliminado antes do prazo legal de guarda, mesmo a pedido.
            </p>
            <p className="mt-2">
              Para exercer seus direitos, envie e-mail para{" "}
              <a href="mailto:dramichellebarbosatiago@gmail.com" className="underline">
                dramichellebarbosatiago@gmail.com
              </a>{" "}
              com o assunto &quot;LGPD - Direitos do Titular&quot;. Você também pode pedir pelo
              WhatsApp{" "}
              <a href="https://wa.me/5596981111157" className="underline">
                (96) 98111-1157
              </a>{" "}
              ou no consultório. A declaração completa sobre os seus dados é entregue em até{" "}
              <strong>15 dias</strong>. Para proteger seus dados, podemos pedir a confirmação da sua
              identidade antes de responder.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">7. Segurança</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li>Conexão criptografada (HTTPS) em todo o site</li>
              <li>
                Painel restrito à equipe autorizada, com login e regras de acesso no banco de dados.
                Só contas autorizadas da clínica leem fichas e prontuários
              </li>
              <li>
                Histórico de acesso ao prontuário, com registro de quem abriu, alterou ou exportou
              </li>
              <li>Chaves de integração apenas no servidor, nunca no navegador</li>
              <li>Documentos assinados com código de verificação e hash para conferência</li>
              <li>Limite de tentativas no agendamento e na assinatura para impedir abusos</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              8. Cookies e tecnologias similares
            </h2>
            <p>O site usa apenas cookies estritamente necessários:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Sessão de autenticação (Supabase) — apenas para usuários logados no painel</li>
              <li>Preferências de tema/idioma (localStorage)</li>
            </ul>
            <p className="mt-2">
              Não usamos cookies de analytics, marketing ou rastreamento de terceiros.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              9. Crianças e adolescentes
            </h2>
            <p>
              Dados de menores de 18 anos são tratados no melhor interesse da criança ou do
              adolescente. O agendamento, o cadastro e a assinatura de documentos são feitos pelo
              responsável legal, que fornece seus próprios dados de contato.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              10. Alterações nesta política
            </h2>
            <p>
              Esta política pode ser atualizada. A versão mais recente sempre estará disponível
              nesta URL. Mudanças materiais serão comunicadas via e-mail (se tivermos seu
              consentimento) ou aviso no site.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="font-display text-2xl text-foreground mb-4">
              11. Contato do Encarregado (DPO)
            </h2>
            <p>
              <strong>Dra. Michelle Barbosa Tiago</strong>
              <br />
              E-mail:{" "}
              <a href="mailto:dramichellebarbosatiago@gmail.com" className="underline">
                dramichellebarbosatiago@gmail.com
              </a>
              <br />
              Telefone/WhatsApp:{" "}
              <a href="tel:+5596981111157" className="underline">
                (96) 98111-1157
              </a>
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t border-border/60 bg-background/50 py-8">
        <div className="mx-auto max-w-4xl px-6 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} Dra. Michelle Barbosa Tiago — CRO-AP 596. Todos os direitos
          reservados.
        </div>
      </footer>
    </div>
  );
}
