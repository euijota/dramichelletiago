import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BookLink, ContactIcons, SubHero, WhatsAppLink } from "@/components/site";
import { INSURANCE_PLANS } from "@/lib/clinic";
import { ADDRESS_TEXT, HOURS_LINES } from "@/lib/site-content";
import enderecoIcon from "@/assets/brand/endereco-vinho.svg";
import horarioIcon from "@/assets/brand/horario-vinho.svg";

export const Route = createFileRoute("/contato")({
  head: () => ({
    meta: [
      { title: "Contato | Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "WhatsApp, Instagram, endereço e horários de atendimento do consultório da Dra. Michelle Barbosa Tiago, em Macapá, Amapá.",
      },
      { property: "og:title", content: "Contato | Dra. Michelle Tiago" },
      {
        property: "og:description",
        content: "WhatsApp, Instagram, endereço e horários do consultório em Macapá, Amapá.",
      },
      {
        property: "og:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle.jpg",
      },
    ],
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br/contato" }],
  }),
  component: Contato,
});

function Contato() {
  return (
    <>
      <SiteHeader />
      <main>
        <SubHero
          eyebrow="Contato"
          title={
            <>
              Em Macapá,
              <br />
              no bairro <em>Alvorada.</em>
            </>
          }
        >
          <p className="hero-sub">
            Escolha um horário no agendamento do site. Se tiver alguma dúvida antes, fale pelo
            WhatsApp.
          </p>
        </SubHero>

        <section className="section pt-0!" aria-label="Endereço, horários e canais">
          <div className="wrap">
            <div className="info-rows">
              <div className="info-row">
                <small className="flex items-center gap-2">
                  <img src={enderecoIcon} alt="" aria-hidden="true" width={24} height={24} />
                  Endereço
                </small>
                <div>{ADDRESS_TEXT}</div>
              </div>
              <div className="info-row">
                <small className="flex items-center gap-2">
                  <img src={horarioIcon} alt="" aria-hidden="true" width={24} height={24} />
                  Horários
                </small>
                <div>
                  {HOURS_LINES[0]}
                  <br />
                  {HOURS_LINES[1]}
                </div>
              </div>
              <div className="info-row">
                <small>Canais</small>
                <ContactIcons />
              </div>
            </div>
            <h2 className="kicker mt-14!">Planos odontológicos atendidos</h2>
            <ul className="plan-chips">
              {INSURANCE_PLANS.map((plan) => (
                <li key={plan}>{plan}</li>
              ))}
            </ul>
            <div className="hero-ctas mt-12!">
              <BookLink />
              <WhatsAppLink />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
