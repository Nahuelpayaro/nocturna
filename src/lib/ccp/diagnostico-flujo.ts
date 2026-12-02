// Diagnóstico por pasos (DISENO-PASOS.md): una pregunta por pantalla y qué eventos de medición
// salen con cada toque. Puro, sin React: la página aplica estas funciones y manda los eventos con track().
// Medición (EVENTOS-LANDING): diagnostic_start con la primera respuesta y diagnostic_complete al
// mostrar el resultado, una vez cada uno; diagnostic_step con el número de la pregunta al contestarla,
// una vez por paso (Growth, 01/12; solo conteo propio, no píxel).
// Solo imports de tipos: node --test lo carga directo.
import type { Moneda, Seleccion } from "./diagnostico";

export type CampoPaso = "respondeATiempo" | "consultas" | "visitas" | "operaciones" | "comision";

/** Orden de las preguntas: índice 0 a 4. */
export const PASOS: CampoPaso[] = ["respondeATiempo", "consultas", "visitas", "operaciones", "comision"];

/** Índice del resultado, después de la pregunta 5. */
export const RESULTADO = PASOS.length;

export type EventoFlujo = { event: "diagnostic_start" | "diagnostic_complete" } | { event: "diagnostic_step"; step: number };

export type EstadoFlujo = {
  /** Paso al que se va (cambia con el toque). */
  paso: number;
  /** Paso que se ve: alcanza a `paso` cuando termina la transición (mostrar). */
  visible: number;
  sel: Seleccion;
  empezo: boolean;
  completo: boolean;
  /** Pasos (1 a 5) que ya mandaron diagnostic_step. */
  contados: number[];
};

// Pesos ya elegido: el público es Argentina (auditoría mobile, D2).
export const ESTADO_INICIAL: EstadoFlujo = {
  paso: 0,
  visible: 0,
  sel: { respondeATiempo: null, consultas: null, visitas: null, operaciones: null, moneda: "ARS", comision: null },
  empezo: false,
  completo: false,
  contados: [],
};

type Paso = { estado: EstadoFlujo; eventos: EventoFlujo[] };

export const enTransicion = (e: EstadoFlujo) => e.paso !== e.visible;

/** Marca una respuesta sin avanzar (flechas del teclado o el toque antes de avanzar). */
export function elegir<C extends CampoPaso>(e: EstadoFlujo, campo: C, valor: Seleccion[C]): Paso {
  if (enTransicion(e)) return { estado: e, eventos: [] };
  const eventos: EventoFlujo[] = e.empezo ? [] : [{ event: "diagnostic_start" }];
  return { estado: { ...e, empezo: true, sel: { ...e.sel, [campo]: valor } }, eventos };
}

/** Toque en una opción: la marca y pasa a la siguiente pregunta (o al resultado). */
export function avanzar<C extends CampoPaso>(e: EstadoFlujo, campo: C, valor: Seleccion[C]): Paso {
  if (enTransicion(e) || e.visible >= RESULTADO || PASOS[e.visible] !== campo) return { estado: e, eventos: [] };
  const r = elegir(e, campo, valor);
  const step = e.visible + 1;
  if (e.contados.includes(step)) return { estado: { ...r.estado, paso: step }, eventos: r.eventos };
  return { estado: { ...r.estado, paso: step, contados: [...e.contados, step] }, eventos: [...r.eventos, { event: "diagnostic_step", step }] };
}

/** Pregunta anterior, con su respuesta todavía marcada. */
export function volver(e: EstadoFlujo): Paso {
  if (enTransicion(e) || e.visible === 0 || e.visible >= RESULTADO) return { estado: e, eventos: [] };
  return { estado: { ...e, paso: e.visible - 1 }, eventos: [] };
}

/** "Cambiar mis respuestas": vuelve a la pregunta 1 con todo marcado. */
export function reiniciar(e: EstadoFlujo): Paso {
  if (enTransicion(e)) return { estado: e, eventos: [] };
  return { estado: { ...e, paso: 0 }, eventos: [] };
}

/** Fin de la transición: se ve el paso nuevo. Si es el resultado, sale diagnostic_complete (una vez). */
export function mostrar(e: EstadoFlujo): Paso {
  if (!enTransicion(e)) return { estado: e, eventos: [] };
  const completa = e.paso === RESULTADO && !e.completo;
  return { estado: { ...e, visible: e.paso, completo: e.completo || completa }, eventos: completa ? [{ event: "diagnostic_complete" }] : [] };
}

/** Pesos o dólares en la pregunta 5: no avanza. Un rango de la otra moneda deja de valer. */
export function cambiarMoneda(e: EstadoFlujo, moneda: Moneda): Paso {
  if (enTransicion(e)) return { estado: e, eventos: [] };
  const comision = e.sel.comision === "no-decir" ? e.sel.comision : null;
  return { estado: { ...e, sel: { ...e.sel, moneda, comision: e.sel.moneda === moneda ? e.sel.comision : comision } }, eventos: [] };
}
