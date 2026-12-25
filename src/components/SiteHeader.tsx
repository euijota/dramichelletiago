import { Link } from "@tanstack/react-router";
import logoWine from "@/assets/brand/logo-vinho.svg";
import { CLINIC } from "@/lib/clinic";
import { WHATSAPP_QUESTION_URL } from "@/lib/site-content";
import type { HomeSection } from "@/lib/home-navigation";
import whatsappIcon from "@/assets/brand/whatsapp-vinho.svg";

const PAGES = [
  ["/", "Início"],
  ["/sobre", "Sobre"],
  ["/tratamentos", "Tratamentos"],
  ["/contato", "Contato"],
] as const;

export function SiteHeader({
  showContact = true,
  homeSection,
}: {
  showContact?: boolean;
  homeSection?: HomeSection;
}) {
  return (
    <header className={`site-nav${showContact ? " has-contact" : ""}`}>
      <div className="wrap nav-inner">
        <nav className="nav-links" aria-label="Navegação principal">
          {PAGES.map(([to, label]) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              data-section-current={homeSection === undefined ? undefined : homeSection === to}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Link className="brand" to="/" aria-label={`${CLINIC.name}, início`}>
          <img src={logoWine} alt={`Marca ${CLINIC.name}`} width={19552} height={5873} />
        </Link>
        {showContact && (
          <a
            className="nav-whatsapp"
            href={WHATSAPP_QUESTION_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Tirar dúvida no WhatsApp"
          >
            <img src={whatsappIcon} alt="" aria-hidden="true" width={24} height={24} />
            <span>WhatsApp</span>
          </a>
        )}
      </div>
    </header>
  );
}
