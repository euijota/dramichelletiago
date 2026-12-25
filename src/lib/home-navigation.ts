import { useEffect, useState } from "react";

export type HomeSection = "/" | "/sobre" | "/tratamentos" | "/contato";

/** A última seção que atingiu a linha de leitura é a seção atual. */
export function selectHomeSection(
  sections: readonly { path: HomeSection; top: number }[],
  line: number,
): HomeSection {
  let current: HomeSection = "/";
  for (const section of sections) {
    if (section.top <= line) current = section.path;
  }
  return current;
}

/** Apenas sinalização visual: o menu continua levando às páginas completas. */
export function useHomeScrollSpy(): HomeSection {
  const [active, setActive] = useState<HomeSection>("/");
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main [data-home-section]"));
    const header = document.querySelector<HTMLElement>(".site-nav");
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerBottom = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
      const line = headerBottom + Math.max(0, window.innerHeight - headerBottom) * 0.32;
      setActive(
        selectHomeSection(
          sections.map((element) => ({
            path: element.dataset.homeSection as HomeSection,
            top: element.getBoundingClientRect().top,
          })),
          line,
        ),
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return active;
}
