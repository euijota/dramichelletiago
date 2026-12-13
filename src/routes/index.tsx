import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ToothMark } from "@/components/Logo";
import {
  BOOKING_URL,
  CLINIC,
  DEFAULT_SERVICES,
  INSURANCE_PLANS as CLINIC_INSURANCE_PLANS,
} from "@/lib/clinic";
import { supabase } from "@/integrations/supabase/client";
import { BookingModal } from "@/components/BookingModal";
import { Reveal } from "@/components/Reveal";
import draMichelleImg from "@/assets/dra-michelle.jpg";
import signatureWine from "@/assets/signature-wine.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      {
        title: "Dra. Michelle Barbosa Tiago — Odontologia estética em Macapá",
      },
      {
        name: "description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago em Macapá/AP. Odontologia estética, alinhadores, clareamento, facetas, HOF e laserterapia.",
      },
      {
        property: "og:title",
        content: "Dra. Michelle Barbosa Tiago — Odontologia estética em Macapá",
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

const pillars = [
  {
    title: "Escuta antes do tratamento",
    body: "Cada plano começa com uma conversa sem pressa sobre o que você sente e o que deseja mudar.",
  },
  {
    title: "Estética que parece natural",
    body: "Proporção, cor e textura pensadas para o seu rosto — nunca um sorriso padronizado.",
  },
  {
    title: "Tempo e conforto",
    body: "Agenda com espaçamento generoso, para que ninguém seja atendido com pressa.",
  },
];

const faqs = [
  {
    question: "Como funciona a primeira consulta?",
    answer:
      "A primeira consulta começa com uma conversa tranquila, exame clínico e espaço para entender suas prioridades. Ao final, você recebe uma orientação clara sobre os próximos passos, sem pressa e sem obrigação de iniciar um tratamento.",
  },
  {
    question: "A clínica atende convênios?",
    answer:
      "Sim. Atendemos BB Dental, Bradesco Dental, Amil Dental, Odonto Santander, Odontoprev, HapVida e SulAmérica. Também recebemos pacientes particulares. A cobertura pode variar conforme o plano, então confirme os detalhes antes da consulta.",
  },
  {
    question: "Quais tratamentos estão disponíveis?",
    answer:
      "Oferecemos avaliação odontológica para adultos e crianças, clareamento, facetas em resina, alinhadores estéticos, harmonização orofacial e laserterapia. O tratamento ideal é definido depois de uma avaliação individual.",
  },
  {
    question: "Como posso agendar?",
    answer:
      "Você pode escolher um horário pelo botão Agendar consulta ou falar diretamente pelo WhatsApp. A confirmação é enviada após o preenchimento dos dados necessários.",
  },
];

function Home() {
  const [bookingOpen, setBookingOpen] = useState(false);

  const { data: services } = useQuery({
    queryKey: ["services"],
    initialData: DEFAULT_SERVICES,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select("id, name, description, duration_minutes")
        .eq("is_active", true)
        .order("sort_order");
      if (error || !data || data.length === 0) return DEFAULT_SERVICES;
      return data;
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 py-20 lg:grid-cols-[1.2fr_0.8fr] lg:py-36">
          <div className="animate-rise">
            <p className="text-kicker text-primary-soft">{CLINIC.role} · CRO-AP 596</p>
            <h1 className="text-balance mt-7 font-display text-4xl leading-[1.15] text-foreground sm:text-[2.5rem] xl:text-[2.875rem]">
              Excelência em <span className="font-script text-primary">odontologia estética</span>
            </h1>
            <p className="mt-8 max-w-[46ch] text-base leading-relaxed text-muted-foreground">
              Um cuidado odontológico que combina técnica, escuta e naturalidade para você sorrir
              com mais segurança — no seu tempo, em um consultório pensado para acolher.
            </p>
            <p className="mt-6 text-sm text-foreground">
              Adultos e crianças · Com hora marcada · Macapá, AP
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setBookingOpen(true)}
                className="rounded-lg bg-primary px-9 py-4 text-kicker text-primary-foreground shadow-petal transition-silk hover:bg-primary-deep cursor-pointer"
              >
                Agendar consulta
              </button>
              <a
                href={`https://wa.me/${CLINIC.whatsapp}?text=${encodeURIComponent("Olá, vim pelo site e gostaria de agendar uma consulta")}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-primary/30 px-7 py-4 text-kicker text-primary transition-silk hover:bg-accent"
              >
                Falar no WhatsApp
              </a>
            </div>

            <div className="mt-10">
              <p className="text-kicker text-primary-soft">Planos odontológicos atendidos</p>
              <p className="mt-4 text-sm leading-relaxed text-foreground">
                {CLINIC_INSURANCE_PLANS.join(" · ")}
              </p>
            </div>

            <div className="mt-14 flex items-center gap-4 border-t border-border pt-8">
              <ToothMark className="h-7 text-primary-soft" />
              <p className="text-sm leading-relaxed text-muted-foreground">
                {CLINIC.hours}
                <br />
                {CLINIC.address}
              </p>
            </div>
          </div>

          <Reveal className="animate-veil" delay={120}>
            <div className="interactive-portrait relative overflow-hidden rounded-t-[14rem] rounded-b-3xl shadow-bloom">
              <img
                src={draMichelleImg}
                alt="Dra. Michelle Barbosa Tiago, cirurgiã-dentista em Macapá"
                width={786}
                height={786}
                className="h-full w-full object-cover"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* Trust */}
      <section className="border-y border-border bg-card/45">
        <div className="mx-auto flex max-w-6xl flex-col gap-x-16 gap-y-8 px-6 py-12 sm:flex-row sm:flex-wrap">
          {[
            ["CRO-AP 596", "Responsabilidade e registro profissional"],
            ["Macapá, AP", "Consultório no bairro Alvorada"],
            ["Adultos e crianças", "Atendimento acolhedor para toda a família"],
          ].map(([title, body]) => (
            <div key={title}>
              <p className="font-display text-2xl text-foreground">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars */}
      <section className="bg-gradient-blush">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <h2 className="font-display text-3xl leading-tight text-foreground lg:text-4xl">
            Como atendemos
          </h2>
          <ol className="mt-12 divide-y divide-primary/20 border-y border-primary/20">
            {pillars.map((pillar, index) => (
              <li
                key={pillar.title}
                className="grid grid-cols-[3rem_1fr] gap-x-4 gap-y-3 py-8 md:grid-cols-[5rem_1fr_1.2fr] md:items-baseline"
              >
                <span className="font-display text-2xl text-primary" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="font-display text-2xl text-foreground">{pillar.title}</h3>
                <p className="col-start-2 max-w-[52ch] text-sm leading-relaxed text-muted-foreground md:col-start-3">
                  {pillar.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Treatments */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <h2 className="max-w-[20ch] font-display text-3xl leading-tight text-foreground lg:text-4xl">
          Atendimento para adultos e crianças
        </h2>

        <div className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {services?.map((service) => (
            <article key={service.id} className="space-y-3">
              <h3 className="font-display text-2xl text-foreground">{service.name}</h3>
              <p className="max-w-[36ch] text-sm leading-relaxed text-muted-foreground">
                {service.description}
              </p>
            </article>
          ))}
        </div>

        <Link
          to="/tratamentos"
          className="mt-14 inline-flex rounded-lg border border-border px-9 py-4 text-kicker text-foreground transition-silk hover:bg-accent"
        >
          Ver todos os tratamentos
        </Link>
      </section>

      {/* FAQ */}
      <section className="bg-gradient-blush">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-[0.75fr_1.25fr]">
          <div>
            <h2 className="max-w-[12ch] font-display text-3xl leading-tight text-foreground lg:text-4xl">
              Tudo para você chegar tranquilo
            </h2>
            <p className="mt-6 max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
              Se ainda ficou alguma dúvida, nossa equipe também pode orientar você pelo WhatsApp.
            </p>
          </div>
          <div className="divide-y divide-border rounded-lg border border-border bg-background/60 px-6">
            {faqs.map((faq) => (
              <details key={faq.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-display text-xl text-foreground [&::-webkit-details-marker]:hidden">
                  {faq.question}
                  <span
                    className="text-2xl text-primary transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </summary>
                <p className="max-w-[65ch] pt-4 text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Invitation */}
      <section className="mx-auto max-w-3xl px-6 py-28 text-center">
        <ToothMark className="mx-auto h-6 sm:h-7 text-primary" />
        <img
          src={signatureWine}
          alt="Dra. Michelle Barbosa Tiago"
          className="mx-auto mt-6 h-7 w-auto sm:h-9 object-contain opacity-95"
          loading="lazy"
          decoding="async"
        />
        <p className="mt-4 text-sm text-muted-foreground">
          {CLINIC.name} · {CLINIC.cro}
        </p>

        <button
          type="button"
          onClick={() => setBookingOpen(true)}
          className="mt-12 inline-flex rounded-lg bg-primary px-9 py-4 text-kicker text-primary-foreground shadow-petal transition-silk hover:bg-primary-deep cursor-pointer"
        >
          Reservar meu horário
        </button>
      </section>

      <SiteFooter />

      <BookingModal open={bookingOpen} onOpenChange={setBookingOpen} />
    </div>
  );
}
