import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BookingModal } from "@/components/BookingModal";
import { CLINIC } from "@/lib/clinic";

export const Route = createFileRoute("/agendar")({
  head: () => ({
    meta: [
      { title: "Agendar Consulta — Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Agende sua consulta odontológica online com a Dra. Michelle Barbosa Tiago em Macapá, AP. Atendimento para crianças e adultos.",
      },
      { property: "og:title", content: "Agendar Consulta — Dra. Michelle Tiago" },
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
    <div className="min-h-screen bg-background">
      <SiteHeader showBookingAction={false} />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:py-16">
        <div className="mx-auto mb-8 max-w-2xl space-y-4">
          <h1 className="font-display text-4xl text-foreground sm:text-5xl">Agende sua consulta</h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            Escolha o dia e o horário e deixe seus dados de contato.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {CLINIC.hours}
            <br />
            {CLINIC.address}
            <br />
            <a
              href={`tel:${CLINIC.whatsapp}`}
              className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 hover:text-primary-deep"
            >
              {CLINIC.phone}
            </a>
          </p>
        </div>

        {/* Embedded Interactive Booking Card */}
        <div className="w-full">
          <BookingModal inline />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
