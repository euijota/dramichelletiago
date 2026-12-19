import { useRef, useState } from "react";
import { BookOpen, ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EVIDENCE_AREAS,
  evidenceLinks,
  evidenceReferences,
  evidenceTopics,
} from "@/lib/clinical-evidence";
import { cn } from "@/lib/utils";

const linkClass =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-primary hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function ClinicalEvidenceDialog() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"estudos" | "guias">("estudos");
  const [area, setArea] = useState<(typeof EVIDENCE_AREAS)[number]>("Odontopediatria");
  const [topicId, setTopicId] = useState("");
  const links = evidenceLinks(topicId);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        Consultar evidências
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="w-[calc(100%-1.5rem)] max-w-2xl gap-4 rounded-2xl p-4 sm:p-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="font-display text-2xl">Biblioteca Clínica</DialogTitle>
            <DialogDescription>
              Acesse fontes de apoio clínico. Nenhum dado do prontuário é enviado ou gravado por
              esta consulta.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de consulta">
            {(
              [
                ["estudos", "Buscar estudos"],
                ["guias", "Consultar diretrizes e revisões"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "min-h-11 cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  mode === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-accent/60",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm font-semibold">
            Área clínica
            <select
              value={area}
              onChange={(event) => {
                const next = EVIDENCE_AREAS.find((item) => item === event.target.value);
                if (next) {
                  setArea(next);
                  setTopicId("");
                }
              }}
              className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal"
            >
              {EVIDENCE_AREAS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          {mode === "estudos" ? (
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm font-semibold">
                Tema da busca
                <select
                  value={topicId}
                  onChange={(event) => setTopicId(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal"
                >
                  <option value="">Escolha um tema</option>
                  {evidenceTopics(area).map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.label}
                    </option>
                  ))}
                </select>
              </label>
              {!links && (
                <p className="text-sm text-muted-foreground">
                  Escolha um tema para ver os termos e abrir a busca.
                </p>
              )}
              {links && (
                <div className="grid min-w-0 gap-3">
                  {(
                    [
                      ["PubMed", links.pubmed],
                      ["BBO pela BVS", links.bbo],
                    ] as const
                  ).map(([label, link]) => (
                    <section
                      key={label}
                      className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-3"
                    >
                      <h3 className="text-sm font-semibold">{label}</h3>
                      <p className="break-words text-xs text-muted-foreground">{link.query}</p>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={linkClass}
                      >
                        Buscar {label === "PubMed" ? "no" : "na"} {label}
                        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>
                    </section>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Nesta versão, a busca usa temas predefinidos. Os resultados abrem no site da fonte.
              </p>
            </div>
          ) : (
            <ul className="grid gap-2">
              {evidenceReferences(area).map((ref) => (
                <li
                  key={ref.name}
                  className="space-y-1 rounded-xl border border-border bg-card p-3"
                >
                  <p className="text-xs text-muted-foreground">{ref.type}</p>
                  <a
                    href={ref.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    {ref.name} <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Links externos abrem em nova aba. Confira a data e o alcance da fonte antes de
            aplicá-la.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
