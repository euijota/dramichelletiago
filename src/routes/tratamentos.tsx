import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Reveal } from "@/components/Reveal";
import { BookLink, SubHero, WhatsAppLink } from "@/components/site";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_SERVICES } from "@/lib/clinic";
import { TREATMENTS, isExtraService } from "@/lib/site-content";

export const Route = createFileRoute("/tratamentos")({
  head: () => ({
    meta: [
      { title: "Tratamentos | Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Alinhadores invisíveis, HOF, clareamento dental, facetas em resina e laserterapia em Macapá/AP. Atendimento para adultos e crianças com a Dra. Michelle Barbosa Tiago.",
      },
      { property: "og:title", content: "Tratamentos | Dra. Michelle Tiago" },
      {
        property: "og:description",
        content:
          "Alinhadores invisíveis, HOF, clareamento, facetas em resina e laserterapia em Macapá.",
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
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br/tratamentos" }],
  }),
  component: Tratamentos,
});

function Tratamentos() {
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
  const extras = services.filter((service) => isExtraService(service.name));

  return (
    <>
      <SiteHeader />
      <main>
        <SubHero
          eyebrow="Tratamentos"
          title={
            <>
              Cuidados para
              <br />o seu <em>sorriso</em>
            </>
          }
        >
          <p className="hero-sub">
            A avaliação ajuda a escolher o tratamento para o seu caso. Conheça os cuidados
            oferecidos no consultório.
          </p>
        </SubHero>

        <section className="section pt-0!" aria-label="Lista de tratamentos">
          <div className="wrap">
            <div className="treat-cards">
              {TREATMENTS.map((item, index) => (
                <Reveal key={item.name} delay={(index % 2) * 90}>
                  <article className="treat-card h-full">
                    <small>{item.tag}</small>
                    <h2>{item.name}</h2>
                    <p>{item.text}</p>
                  </article>
                </Reveal>
              ))}
            </div>

            {extras.length > 0 && (
              <div className="mt-16">
                <h2 className="kicker">Também no consultório</h2>
                <div className="info-rows mt-6">
                  {extras.map((service) => (
                    <div className="info-row extra-row" key={service.id}>
                      <h3>{service.name}</h3>
                      <p>{service.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="hero-ctas mt-12!">
              <BookLink>Agendar avaliação</BookLink>
              <WhatsAppLink />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
