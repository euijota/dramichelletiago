import { Link } from "@tanstack/react-router";
import logoWine from "@/assets/brand/logo-vinho.svg";
import { CLINIC } from "@/lib/clinic";
import type { HomeSection } from "@/lib/home-navigation";

const PAGES = [
  ["/", "Início"],
  ["/sobre", "Sobre"],
  ["/tratamentos", "Tratamentos"],
  ["/contato", "Contato"],
] as const;

export function SiteHeader({ homeSection }: { homeSection?: HomeSection }) {
  return (
    <header className="site-nav">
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
      </div>
    </header>
  );
}
