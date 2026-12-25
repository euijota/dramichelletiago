import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BookingModal } from "@/components/BookingModal";
import { SubHero } from "@/components/site";

export const Route = createFileRoute("/agendar")({
  head: () => ({
    meta: [
      { title: "Agendar Consulta | Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Agende sua consulta odontológica online com a Dra. Michelle Barbosa Tiago em Macapá, AP. Atendimento para crianças e adultos.",
      },
      { property: "og:title", content: "Agendar Consulta | Dra. Michelle Tiago" },
      {
        property: "og:description",
        content: "Escolha seu horário online. Dra. Michelle Barbosa Tiago · CRO-AP 596.",
      },
      {
        property: "og:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle.jpg",
      },
    ],
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br/agendar" }],
  }),
  component: Agendar,
});

function Agendar() {
  return (
    <>
      <SiteHeader showContact={false} />
      <main>
        <SubHero
          eyebrow="Agendamento"
          title={
            <>
              Escolha seu <em>horário</em>
            </>
          }
        >
          <p className="hero-sub">
            Escolha o horário, informe os dados do paciente e receba a confirmação pelo WhatsApp.
          </p>
        </SubHero>

        <div className="form-wrap">
          <BookingModal inline />
        </div>

        <section className="section pt-0!" aria-labelledby="passos-titulo">
          <div className="wrap">
            <h2 className="kicker mb-8!" id="passos-titulo">
              Como funciona
            </h2>
            <div className="steps">
              <article className="step">
                <span className="num" aria-hidden="true">
                  01
                </span>
                <h3>Escolha o horário</h3>
                <p>
                  Seg, ter e qui das 15h às 18h; qua, sex e sáb das 9h às 12h, sempre com hora
                  marcada.
                </p>
              </article>
              <article className="step">
                <span className="num" aria-hidden="true">
                  02
                </span>
                <h3>Informe os dados do paciente</h3>
                <p>
                  Nome, data de nascimento e contato para o agendamento. A ficha de saúde é uma
                  etapa própria, antes da consulta, se orientado pela equipe.
                </p>
              </article>
              <article className="step">
                <span className="num" aria-hidden="true">
                  03
                </span>
                <h3>Receba a confirmação</h3>
                <p>A confirmação chega pelo WhatsApp, com lembrete antes do seu horário.</p>
              </article>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
