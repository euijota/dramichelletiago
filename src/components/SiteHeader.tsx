import { Link } from "@tanstack/react-router";
import logoWine from "@/assets/brand/logo-vinho.svg";
import { CLINIC } from "@/lib/clinic";

const PAGES = [
  ["/", "Início"],
  ["/sobre", "Sobre"],
  ["/tratamentos", "Tratamentos"],
  ["/contato", "Contato"],
] as const;

export function SiteHeader() {
  return (
    <header className="site-nav">
      <div className="wrap nav-inner">
        <nav className="nav-links" aria-label="Navegação principal">
          {PAGES.map(([to, label]) => (
            <Link key={to} to={to} activeOptions={{ exact: true }}>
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
