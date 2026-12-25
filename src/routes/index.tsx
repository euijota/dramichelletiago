import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Reveal } from "@/components/Reveal";
import { ArchPhoto, Arrow, BookLink, WhatsAppLink } from "@/components/site";
import { INSURANCE_PLANS } from "@/lib/clinic";
import { useHomeScrollSpy } from "@/lib/home-navigation";
import {
  ADDRESS_TEXT,
  FAQS,
  GOOGLE_PROFILE_URL,
  GOOGLE_RATING,
  HOURS_LINES,
  TREATMENTS,
} from "@/lib/site-content";
import draMichelleImg from "@/assets/dra-michelle.webp";
import logoWhite from "@/assets/brand/logo-ouro-rose.svg";
import toothRose from "@/assets/brand/dente-ouro-rose.svg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      {
        title: "Dra. Michelle Barbosa Tiago | Odontologia estética em Macapá",
      },
      {
        name: "description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago em Macapá/AP. Odontologia estética, alinhadores, clareamento, facetas, HOF e laserterapia.",
      },
      {
        property: "og:title",
        content: "Dra. Michelle Barbosa Tiago | Odontologia estética em Macapá",
      },
      {
        property: "og:description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago em Macapá/AP. Odontologia estética, alinhadores, clareamento, facetas, HOF e laserterapia.",
      },
      {
        property: "og:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle.jpg",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        property: "og:site_name",
        content: "Dra. Michelle Barbosa Tiago",
      },
      {
        property: "og:locale",
        content: "pt_BR",
      },
    ],
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br" }],
  }),
  component: Home,
});

const PILLARS = [
  ["Desde 2004", "Trajetória em Odontologia"],
  ["Alvorada, Macapá", "Travessa Joaquim Pinheiro Borges, 964"],
  ["Avaliação cuidadosa", "Tempo para tirar suas dúvidas"],
  ["Hora marcada", "Não é por ordem de chegada"],
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** Faixa deslizante. A lista repetida só serve à animação e fica fora do leitor de tela. */
function InsuranceMarquee() {
  return (
    <>
      <h2 className="marquee-label">Planos odontológicos atendidos</h2>
      <div className="marquee">
        <div className="marquee-track">
          {[false, true].map((copy) => (
            <ul className="marquee-set" key={String(copy)} aria-hidden={copy || undefined}>
              {INSURANCE_PLANS.map((plan) => (
                <li key={plan}>{plan}</li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </>
  );
}

function TreatmentExplorer() {
  const [active, setActive] = useState(0);
  const current = TREATMENTS[active];
  return (
    <div className="treat-grid">
      <div className="treat-list" role="group" aria-label="Escolha um tratamento para saber mais">
        {TREATMENTS.map((item, index) => (
          <button
            key={item.name}
            type="button"
            className={`treat-item ${index === active ? "active" : ""}`}
            aria-pressed={index === active}
            aria-controls="tratamento-detalhe"
            onClick={() => setActive(index)}
          >
            <span className="t-num" aria-hidden="true">
              {pad(index + 1)}
            </span>
            <span className="t-name">{item.name}</span>
            <span className="t-arrow" aria-hidden="true">
              <Arrow />
            </span>
          </button>
        ))}
      </div>
      <div className="treat-panel" id="tratamento-detalhe" aria-live="polite">
        <span className="big-num" aria-hidden="true">
          {pad(active + 1)}
        </span>
        <div className="panel-swap" key={current.name}>
          <p className="p-kicker">{current.tag}</p>
          <h3>{current.name}</h3>
          <p>{current.text}</p>
          <BookLink light>Agendar avaliação</BookLink>
        </div>
      </div>
    </div>
  );
}

function Home() {
  const homeSection = useHomeScrollSpy();
  return (
    <>
      <SiteHeader homeSection={homeSection} />
      <main>
        <div className="hero" data-home-section="/">
          <div className="hero-glow px-down" aria-hidden="true" />
          <div className="wrap hero-grid">
            <div className="rise">
              <p className="eyebrow mt-0!">
                Cirurgiã-dentista · <span className="whitespace-nowrap">CRO-AP&nbsp;596</span>
              </p>
              <h1>
                Seu sorriso,
                <br />
                <em>do seu jeito.</em>
              </h1>
              <p className="hero-sub">
                O cuidado começa com uma conversa. Planejamos cada tratamento respeitando o seu
                tempo e o que faz seu sorriso ser seu.
              </p>
              <div className="hero-ctas hero-actions">
                <BookLink />
                <WhatsAppLink compact />
              </div>
              <div className="hero-meta">
                <p className="eyebrow">Odontologia Humanizada</p>
                <a
                  className="google-seal"
                  href={GOOGLE_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="stars" aria-hidden="true">
                    ★★★★★
                  </span>
                  <span>
                    <strong>{GOOGLE_RATING.score} no Google</strong> · {GOOGLE_RATING.count}{" "}
                    avaliações
                  </span>
                </a>
              </div>
            </div>

            <div className="stage">
              <div className="stage-inner">
                <ArchPhoto
                  src={draMichelleImg}
                  alt="Dra. Michelle Barbosa Tiago sorrindo, de blazer azul-marinho"
                  width={788}
                  height={788}
                  showBadge={false}
                />
                <div className="glass-pos glass-a px-up">
                  <div className="glass float-a">
                    <small>Na primeira consulta</small>
                    <strong>Explicação de cada etapa</strong>
                  </div>
                </div>
                <div className="glass-pos glass-b px-down">
                  <div className="glass float-b">
                    <small>Atendimento</small>
                    <strong>Com hora marcada</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <InsuranceMarquee />
        </div>

        {/* Chamada curta: "Como atendemos" completo fica só em /sobre. */}
        <section className="section py-22!" data-home-section="/sobre">
          <Reveal className="wrap sec-head mb-0!">
            <div>
              <p className="kicker">Como atendemos</p>
              <h2>
                Um cuidado
                <br />
                <em>sem pressa</em>
              </h2>
            </div>
            <div className="sec-aside">
              <p>
                Na primeira consulta, uma avaliação cuidadosa e tempo para tirar suas dúvidas antes
                de decidir qualquer tratamento.
              </p>
              <Link to="/sobre" className="btn btn-ghost">
                Conhecer a Dra. Michelle <Arrow />
              </Link>
            </div>
          </Reveal>
        </section>

        <section className="section treat" data-home-section="/tratamentos">
          <div className="wrap">
            <Reveal className="sec-head">
              <div>
                <p className="kicker">Tratamentos</p>
                <h2>
                  O que podemos
                  <br />
                  <em>cuidar</em>
                </h2>
              </div>
              <p>
                A avaliação ajuda a escolher o tratamento para o seu caso.{" "}
                <span className="treat-instruction-desktop">
                  Escolha um tratamento para saber mais.
                </span>
                <span className="treat-instruction-touch">Toque em um item para saber mais.</span>
              </p>
            </Reveal>
            <TreatmentExplorer />
            <div className="treat-more">
              <Link to="/tratamentos" className="btn btn-ghost">
                Ver todos os tratamentos <Arrow />
              </Link>
            </div>
          </div>
        </section>

        <section className="wine-band relative" data-home-section="/sobre">
          <span className="ghost-word" aria-hidden="true">
            sorrir · sorrir · sorrir
          </span>
          <div className="wrap">
            <Reveal className="inner">
              <p className="kicker">O consultório</p>
              <h2>
                Um consultório no bairro <em>Alvorada</em>, em Macapá
              </h2>
              <p>
                Atendemos com hora marcada. Na recepção, é só informar seu nome e confirmar o
                horário.
              </p>
            </Reveal>
            <Reveal className="pillars">
              {PILLARS.map(([title, text]) => (
                <div className="pillar" key={title}>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </div>
              ))}
            </Reveal>
          </div>
        </section>

        <section className="reviews" aria-labelledby="avaliacoes-titulo" data-home-section="/sobre">
          <Reveal className="wrap">
            <div className="reviews-inner">
              <div className="reviews-score" aria-hidden="true">
                {GOOGLE_RATING.score}
              </div>
              <div className="reviews-copy">
                <p className="kicker">Avaliações no Google</p>
                <p className="reviews-stars" aria-hidden="true">
                  ★★★★★
                </p>
                <h2 id="avaliacoes-titulo">
                  Nota máxima de quem já <em>foi atendido</em>
                </h2>
                <p>
                  A Dra. Michelle tem nota {GOOGLE_RATING.score} no Google, a partir de{" "}
                  {GOOGLE_RATING.count} avaliações de pacientes.
                </p>
                <p className="reviews-date">Nota consultada em {GOOGLE_RATING.checkedAt}.</p>
              </div>
              <a
                className="btn btn-ghost"
                href={GOOGLE_PROFILE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver avaliações no Google <Arrow />
              </a>
            </div>
          </Reveal>
        </section>

        <section className="section" data-home-section="/contato">
          <div className="wrap faq-grid">
            <div className="faq-side">
              <p className="kicker">Antes de vir</p>
              <h2>
                Dúvidas <em>comuns</em>
              </h2>
              <p>Se a sua dúvida não estiver aqui, fale com a gente pelo WhatsApp.</p>
              <WhatsAppLink />
            </div>
            <Reveal>
              {FAQS.map((faq, index) => (
                <details className="faq-item" name="duvidas" key={faq.question} open={index === 0}>
                  <summary>
                    {faq.question}
                    <span className="plus" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </Reveal>
          </div>
        </section>

        <div className="wrap">
          <Reveal>
            <section
              className="contact"
              aria-labelledby="conversar-titulo"
              data-home-section="/contato"
            >
              <div className="contact-grid">
                <div>
                  <img
                    className="marca-branca"
                    src={logoWhite}
                    alt="Marca Dra. Michelle Barbosa Tiago"
                    width={19552}
                    height={5873}
                    loading="lazy"
                  />
                  <img
                    className="marca-compacta"
                    src={toothRose}
                    alt="Marca Dra. Michelle Barbosa Tiago"
                    width={1857}
                    height={1752}
                    loading="lazy"
                  />
                  <h2 id="conversar-titulo">
                    Vamos <em>conversar?</em>
                  </h2>
                  <div className="hero-ctas contact-actions">
                    <BookLink light />
                    <WhatsAppLink light />
                  </div>
                </div>
                <div className="contact-info">
                  <div>
                    <small>Endereço</small>
                    {ADDRESS_TEXT}
                  </div>
                  <div>
                    <small>Horários</small>
                    {HOURS_LINES[0]}
                    <br />
                    {HOURS_LINES[1]}
                  </div>
                  <div>
                    <small>Atendimento</small>
                    Com hora marcada
                  </div>
                </div>
              </div>
            </section>
          </Reveal>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
