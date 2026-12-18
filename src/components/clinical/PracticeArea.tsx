import { useState } from "react";
import { toISODate } from "@/lib/clinic";
import { cn } from "@/lib/utils";
import { PracticeAdmin } from "./PracticeAdmin";
import { PracticeChecklist } from "./PracticeChecklist";
import { PracticeDocuments } from "./PracticeDocuments";
import { PracticeRecords } from "./PracticeRecords";

type Section = "registros" | "documentos" | "checklist" | "relatorio" | "equipe";

/** Rotinas e Boas Práticas: registros do dia a dia, documentos da SDBPF e (Dra.) configurações. */
export function PracticeArea({ isAdmin, userName }: { isAdmin: boolean; userName: string }) {
  const [section, setSection] = useState<Section>("registros");
  const sections: { id: Section; label: string }[] = [
    { id: "registros", label: "Registros" },
    { id: "documentos", label: "Documentos" },
    { id: "checklist", label: "Checklist" },
    { id: "relatorio", label: "Relatório RDC" },
    ...(isAdmin ? [{ id: "equipe" as const, label: "Equipe e configurações" }] : []),
  ];
  return (
    <div className="space-y-5">
      <nav aria-label="Rotinas e Boas Práticas" className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={section === s.id ? "page" : undefined}
            onClick={() => setSection(s.id)}
            className={cn(
              "min-h-11 px-5 rounded-full text-sm font-semibold whitespace-nowrap border cursor-pointer",
              section === s.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card text-foreground border-border hover:bg-accent/60",
            )}
          >
            {s.label}
          </button>
        ))}
      </nav>
      {section === "registros" && <PracticeRecords isAdmin={isAdmin} userName={userName} />}
      {section === "documentos" && <PracticeDocuments readOnly={!isAdmin} />}
      {section === "checklist" && <PracticeChecklist isAdmin={isAdmin} />}
      {section === "relatorio" && <ReportLauncher />}
      {section === "equipe" && isAdmin && <PracticeAdmin />}
    </div>
  );
}

/** Abre o relatório para a vigilância numa aba própria, pronto para imprimir ou salvar em PDF. */
function ReportLauncher() {
  const [de, setDe] = useState("");
  const [ate, setAte] = useState(toISODate(new Date()));
  const params = new URLSearchParams();
  if (de) params.set("de", de);
  if (ate) params.set("ate", ate);
  return (
    <section className="rounded-3xl border border-border bg-card shadow-petal p-5 sm:p-6 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-foreground">Relatório para a vigilância sanitária</h3>
        <p className="text-xs text-muted-foreground">
          Identificação do serviço, checklist, documentos da SDBPF, validades e todos os registros
          do período (cargas, livros e log da autoclave), com os anulados e o motivo. Abre numa aba
          própria para imprimir ou salvar em PDF.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 max-w-md">
        <label className="block space-y-1 text-xs font-semibold text-foreground">
          De (vazio = desde o início)
          <input
            type="date"
            value={de}
            max={ate || undefined}
            onChange={(e) => setDe(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>
        <label className="block space-y-1 text-xs font-semibold text-foreground">
          Até
          <input
            type="date"
            value={ate}
            min={de || undefined}
            onChange={(e) => setAte(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>
      </div>
      <a
        href={`/relatorio-rdc${params.toString() ? `?${params.toString()}` : ""}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold"
      >
        Abrir relatório
      </a>
    </section>
  );
}
