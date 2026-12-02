import { gsapIfReady, prefersReducedMotion } from "@/components/ccp/gsap-client";

/* DISENO-PASOS.md, sección 3: cambio de pregunta en unos 650 ms. La opción elegida se pinta por CSS
   al instante; a los 220 ms el paso sale (180 ms) y el nuevo entra (260 ms). Nunca se espera a GSAP:
   si no cargó, el paso cambia igual a los 220 ms, sin animación. Con "reducir movimiento", pausa de
   200 ms y fundido de 120 ms, sin desplazamiento. */

const PAUSA = 0.22;
const PAUSA_REDUCIDA = 200;

let actual: { kill: () => void } | null = null;

/** Salida del paso que se ve; `listo` se llama una sola vez, aunque la animación se corte. */
export function salirPaso(el: HTMLElement | null, { dir, alResultado, listo }: { dir: 1 | -1; alResultado: boolean; listo: () => void }) {
  actual?.kill();
  actual = null;
  let hecho = false;
  const fin = () => {
    if (hecho) return;
    hecho = true;
    listo();
  };
  const kit = gsapIfReady();
  if (prefersReducedMotion() || !kit || !el) {
    const t = setTimeout(fin, prefersReducedMotion() ? PAUSA_REDUCIDA : PAUSA * 1000);
    actual = { kill: () => { clearTimeout(t); fin(); } };
    return;
  }
  // Al resultado, el bloque de preguntas solo se desvanece (sección 6).
  const hasta = alResultado ? { opacity: 0 } : { x: -24 * dir, opacity: 0 };
  const tw = kit.gsap.to(el, { ...hasta, duration: 0.18, ease: "expo.in", delay: PAUSA, onComplete: fin, onInterrupt: fin });
  actual = { kill: () => tw.kill() };
}

/** Entrada del paso nuevo, desde el lado contrario. `listo` libera los toques y mueve el foco. */
export function entrarPaso(el: HTMLElement | null, { dir, listo }: { dir: 1 | -1; listo: () => void }) {
  const kit = gsapIfReady();
  let hecho = false;
  const fin = () => {
    if (hecho) return;
    hecho = true;
    listo();
  };
  if (!kit || !el) {
    if (el) el.style.removeProperty("opacity");
    fin();
    return;
  }
  const { gsap } = kit;
  const desde = prefersReducedMotion() ? { opacity: 0 } : { x: 24 * dir, opacity: 0 };
  const hasta = prefersReducedMotion() ? { opacity: 1, duration: 0.12 } : { x: 0, opacity: 1, duration: 0.26, ease: "expo.out" };
  const tw = gsap.fromTo(el, desde, { ...hasta, clearProps: "transform,opacity", onComplete: fin, onInterrupt: fin });
  actual = { kill: () => tw.kill() };
}
