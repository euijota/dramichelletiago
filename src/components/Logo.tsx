import { cn } from "@/lib/utils";
import logoWineImg from "@/assets/brand/logo-vinho.svg";
import logoWhiteImg from "@/assets/brand/logo-marfim.svg";
import toothWineImg from "@/assets/brand/dente-vinho.svg";
import toothWhiteImg from "@/assets/brand/dente-marfim.svg";

/** Marca da borboleta/dente oficial da Dra. Michelle */
export function ToothMark({ className, onWine = false }: { className?: string; onWine?: boolean }) {
  return (
    <img
      src={onWine ? toothWhiteImg : toothWineImg}
      alt="Marca Dra. Michelle Barbosa Tiago"
      className={cn("h-7 w-auto shrink-0 inline-block object-contain", className)}
    />
  );
}

/** Logomarca oficial da Dra. Michelle Barbosa Tiago */
export function Logo({
  className,
  onWine = false,
  showName = true,
}: {
  className?: string;
  onWine?: boolean;
  showName?: boolean;
}) {
  if (!showName) {
    return <ToothMark className={cn("h-8", className)} onWine={onWine} />;
  }

  return (
    <img
      src={onWine ? logoWhiteImg : logoWineImg}
      alt="Dra. Michelle Barbosa Tiago — Odontologia Humanizada"
      className={cn("h-auto w-[180px] shrink-0 object-contain sm:w-[220px]", className)}
    />
  );
}
