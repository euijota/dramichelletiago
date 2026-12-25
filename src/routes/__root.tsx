import * as Sentry from "@sentry/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useLocation,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import displayFont from "@/assets/fonts/CormorantGaramond.woff2?url";
import sansFont from "@/assets/fonts/Jost-Variable.ttf?url";
import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { SchemaOrgJsonLd } from "@/components/SchemaOrg";

/** O painel compartilha os tokens da marca, sem herdar o layout do site público. */
const isAdminPath = (pathname: string) =>
  /^\/(auth|painel|rotinas|convite|relatorio-rdc)(\/|$)/.test(pathname);
const isPanelPath = (pathname: string) => /^\/(painel|rotinas|relatorio-rdc)(\/|$)/.test(pathname);

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-kicker text-primary-soft">Página não encontrada</p>
        <h1 className="mt-5 font-display text-3xl text-foreground">Ops!</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          O endereço que você procura não existe ou foi movido.
        </p>
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-lg bg-primary px-7 py-3 text-kicker text-primary-foreground transition-silk hover:bg-primary-deep"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: "tanstack_root_error_component" },
    });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-kicker text-primary-soft">Ops</p>
        <h1 className="mt-5 font-display text-3xl text-foreground">Esta página não carregou</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Algo deu errado do nosso lado. Tente novamente ou volte ao início.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-lg bg-primary px-7 py-3 text-kicker text-primary-foreground transition-silk hover:bg-primary-deep"
          >
            Tentar de novo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-border px-7 py-3 text-kicker text-foreground transition-silk hover:bg-accent"
          >
            Início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: "Dra. Michelle Barbosa Tiago" },
      { name: "google-site-verification", content: "w_nz5anSp2Wxq1zPKnmNGUe8SJaDDA57RxPcSJ3SZnU" },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "pt_BR" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#772031" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Dra. Michelle" },
      { name: "geo.region", content: "BR-AP" },
      { name: "geo.placename", content: "Macapá" },
      { name: "ICBM", content: "0.0372592, -51.0881191" },
      { title: "Dra. Michelle Barbosa Tiago | Odontologia estética em Macapá" },
      {
        property: "og:title",
        content: "Dra. Michelle Barbosa Tiago | Odontologia estética em Macapá",
      },
      {
        name: "twitter:title",
        content: "Dra. Michelle Barbosa Tiago | Odontologia estética em Macapá",
      },
      {
        name: "description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago. Atendimento odontológico humanizado, incluindo Alinhadores invisíveis, Clareamento, Facetas em Resina, HOF e Laserterapia. Atendimento para adultos e crianças em Macapá, Amapá.",
      },
      {
        property: "og:description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago. Atendimento odontológico humanizado, incluindo Alinhadores invisíveis, Clareamento, Facetas em Resina, HOF e Laserterapia. Atendimento para adultos e crianças em Macapá, Amapá.",
      },
      {
        name: "twitter:description",
        content:
          "Agende sua consulta com a Dra. Michelle Barbosa Tiago. Atendimento odontológico humanizado, incluindo Alinhadores invisíveis, Clareamento, Facetas em Resina, HOF e Laserterapia. Atendimento para adultos e crianças em Macapá, Amapá.",
      },
      {
        property: "og:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle.jpg",
      },
      {
        name: "twitter:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle.jpg",
      },
    ],
    links: [
      // Site e painel usam as mesmas fontes locais; o login mantém a tipografia anterior.
      ...(matches.some(({ pathname }) => isAdminPath(pathname) && !isPanelPath(pathname))
        ? [
            { rel: "preconnect", href: "https://fonts.googleapis.com" },
            {
              rel: "preconnect",
              href: "https://fonts.gstatic.com",
              crossOrigin: "anonymous" as const,
            },
            {
              rel: "stylesheet",
              href: "https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500;600;700;800&family=Playfair+Display:ital,wght@0,500;0,600;1,400&display=swap",
            },
          ]
        : [
            {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              href: displayFont,
              crossOrigin: "anonymous" as const,
            },
            {
              rel: "preload",
              as: "font",
              type: "font/ttf",
              href: sansFont,
              crossOrigin: "anonymous" as const,
            },
          ]),
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png?v=2", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=2" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "sitemap", href: "https://dramichelletiago.com.br/sitemap.xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const themeClass = isPanelPath(pathname)
    ? "clinic-panel"
    : isAdminPath(pathname)
      ? undefined
      : "site";
  return (
    <html lang="pt-BR" className={themeClass}>
      <head>
        <HeadContent />
        <SchemaOrgJsonLd />
      </head>
      <body suppressHydrationWarning={true}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const location = useLocation();
  const isAdminRoute = isAdminPath(location.pathname);

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      // SW mínimo de instalabilidade (pass-through, sem cache) — ver public/sw.js
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Instalabilidade é progressiva: falha no registro não deve impactar o uso.
      });
    }
  }, []);

  // Dois apps instaláveis no mesmo domínio: visitantes instalam pela home
  // ("/manifest.webmanifest", abre o site) e a equipe instala a partir do
  // /painel ("/painel-manifest.webmanifest", abre direto na gestão).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifestLink) {
      manifestLink.href = isAdminRoute ? "/painel-manifest.webmanifest" : "/manifest.webmanifest";
    }
    const appleTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    if (appleTitle) {
      appleTitle.content = isAdminRoute ? "Painel" : "Dra. Michelle";
    }
  }, [isAdminRoute]);

  useEffect(() => {
    if (typeof window !== "undefined" && import.meta.env.VITE_SENTRY_DSN) {
      try {
        const sensitive = /\/(?:confirmar|cancelar|anamnese)(?:\/|%2f)|\/_serverFn(?:\/|%2f)/i;
        const containsSensitiveRoute = (event: unknown) =>
          sensitive.test(window.location.pathname) || sensitive.test(JSON.stringify(event));
        Sentry.init({
          dsn: import.meta.env.VITE_SENTRY_DSN,
          integrations: [Sentry.browserTracingIntegration()],
          beforeSend: (event) => (containsSensitiveRoute(event) ? null : event),
          beforeSendTransaction: (event) => (containsSensitiveRoute(event) ? null : event),
          beforeBreadcrumb: (breadcrumb) =>
            containsSensitiveRoute(breadcrumb) ? null : breadcrumb,
          tracesSampleRate: 1.0,
        });
      } catch (e) {
        console.error("Erro ao iniciar Sentry:", e);
      }
    }

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") {
        return;
      }
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
