import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import toothWine from "@/assets/brand/dente-vinho.svg";
import instagramIcon from "@/assets/brand/instagram-vinho.svg";
import whatsappIcon from "@/assets/brand/whatsapp-vinho.svg";
import enderecoIcon from "@/assets/brand/endereco-vinho.svg";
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

export function WhatsAppLink({
  light = false,
  compact = false,
}: {
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <a
      className={`btn ${light ? "btn-outline-light" : "btn-ghost"}`}
      href={WHATSAPP_QUESTION_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Tirar dúvida no WhatsApp"
    >
      {compact ? "Tirar dúvida" : "Tirar dúvida no WhatsApp"}
    </a>
  );
}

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
        <img src={instagramIcon} alt="" aria-hidden="true" width={24} height={24} />
        <span>{INSTAGRAM_HANDLE}</span>
      </a>
      <a
        className="contact-icon"
        href={WHATSAPP_QUESTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Tirar dúvida no WhatsApp"
      >
        <img src={whatsappIcon} alt="" aria-hidden="true" width={24} height={24} />
      </a>
      <a
        className="contact-icon"
        href={GOOGLE_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Ver localização no mapa: ${ADDRESS_TEXT}`}
      >
        <img src={enderecoIcon} alt="" aria-hidden="true" width={24} height={24} />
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
  showBadge = true,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  showBadge?: boolean;
}) {
  return (
    <>
      <div className="arch-back" aria-hidden="true" />
      <div className="arch-line" aria-hidden="true" />
      <figure className="photo-frame">
        <img src={src} alt={alt} width={width} height={height} fetchPriority="high" />
      </figure>
      {showBadge && (
        <div className="marca-badge" aria-hidden="true">
          <img src={toothWine} alt="" width={256} height={240} />
        </div>
      )}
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
