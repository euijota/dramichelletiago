import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import toothWine from "@/assets/tooth-wine.png";
import {
  ADDRESS_TEXT,
  GOOGLE_PROFILE_URL,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  WHATSAPP_QUESTION_URL,
} from "@/lib/site-content";

/** Peças compartilhadas pelas páginas públicas. Os estilos ficam em src/site.css. */

export const Arrow = () => <ArrowRight className="arr" aria-hidden="true" />;

export function BookLink({
  children = "Agendar consulta",
  light = false,
}: {
  children?: ReactNode;
  light?: boolean;
}) {
  return (
    <Link to="/agendar" className={`btn ${light ? "btn-light" : "btn-wine"}`}>
      {children} <Arrow />
    </Link>
  );
}

export function WhatsAppLink({ light = false }: { light?: boolean }) {
  return (
    <a
      className={`btn ${light ? "btn-outline-light" : "btn-ghost"}`}
      href={WHATSAPP_QUESTION_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      Tirar dúvida no WhatsApp
    </a>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function ContactIcons() {
  return (
    <div className="contact-icons" role="group" aria-label="Canais de contato">
      <a
        className="contact-icon contact-icon-handle"
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Instagram ${INSTAGRAM_HANDLE}`}
      >
        <svg {...iconProps}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r=".6" fill="currentColor" stroke="none" />
        </svg>
        <span>{INSTAGRAM_HANDLE}</span>
      </a>
      <a
        className="contact-icon"
        href={WHATSAPP_QUESTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Tirar dúvida no WhatsApp"
      >
        <svg {...iconProps}>
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
          <g transform="translate(6.4 5.8) scale(.5)">
            <path
              strokeWidth="3.6"
              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
            />
          </g>
        </svg>
      </a>
      <a
        className="contact-icon"
        href={GOOGLE_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Ver localização no mapa: ${ADDRESS_TEXT}`}
      >
        <svg {...iconProps}>
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      </a>
    </div>
  );
}

/** Foto em arco com o selo do dente da marca. */
export function ArchPhoto({
  src,
  alt,
  width,
  height,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
}) {
  return (
    <>
      <div className="arch-back" aria-hidden="true" />
      <div className="arch-line" aria-hidden="true" />
      <figure className="photo-frame">
        <img src={src} alt={alt} width={width} height={height} fetchPriority="high" />
      </figure>
      <div className="marca-badge" aria-hidden="true">
        <img src={toothWine} alt="" width={256} height={240} />
      </div>
    </>
  );
}

/** Topo das páginas internas. `title` recebe o trecho em itálico como <em>. */
export function SubHero({
  eyebrow,
  title,
  children,
  aside,
}: {
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const copy = (
    <div className="rise">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      {children}
    </div>
  );
  return (
    <div className="sub-hero">
      <div className="hero-glow" aria-hidden="true" />
      <div className={aside ? "wrap sub-grid" : "wrap"}>
        {copy}
        {aside}
      </div>
    </div>
  );
}
