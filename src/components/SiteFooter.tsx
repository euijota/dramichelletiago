import logoWine from "@/assets/brand/logo-vinho.svg";
import { CLINIC } from "@/lib/clinic";
import { HOURS_LINES } from "@/lib/site-content";
import { ContactIcons, WhatsAppLink } from "@/components/site";

/** Sem menu: a navegação fica só no cabeçalho. */
export function SiteFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer className={`site-footer${compact ? " is-compact" : ""}`}>
      <div className="wrap foot-main">
        <div className="foot-brand">
          <img
            src={logoWine}
            alt={`Marca ${CLINIC.name}`}
            width={19552}
            height={5873}
            loading="lazy"
          />
          <p>
            <strong>
              {CLINIC.role} · {CLINIC.cro}
            </strong>
            {!compact && (
              <>
                <br />
                Odontologia humanizada em Macapá.
              </>
            )}
          </p>
          {!compact && <ContactIcons />}
        </div>
        {compact ? (
          <ContactIcons />
        ) : (
          <>
            <div className="foot-info">
              <div>
                <small>Endereço</small>
                <p>
                  Travessa Joaquim Pinheiro Borges, 964
                  <br />
                  Alvorada, Macapá/AP
                </p>
              </div>
              <div>
                <small>Horários</small>
                <p>
                  {HOURS_LINES[0]}
                  <br />
                  {HOURS_LINES[1]}
                </p>
              </div>
            </div>
            <div className="foot-ctas">
              <WhatsAppLink />
            </div>
          </>
        )}
      </div>
    </footer>
  );
}
