import { useState } from "react";
import { cn } from "@/lib/utils";
import { PracticeAdmin } from "./PracticeAdmin";
import { PracticeDocuments } from "./PracticeDocuments";
import { PracticeRecords } from "./PracticeRecords";

type Section = "registros" | "documentos" | "equipe";

/** Rotinas e Boas Práticas: registros do dia a dia, documentos da SDBPF e (Dra.) configurações. */
export function PracticeArea({ isAdmin, userName }: { isAdmin: boolean; userName: string }) {
  const [section, setSection] = useState<Section>("registros");
  const sections: { id: Section; label: string }[] = [
    { id: "registros", label: "Registros" },
    { id: "documentos", label: "Documentos" },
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
      {section === "equipe" && isAdmin && <PracticeAdmin />}
    </div>
  );
}
