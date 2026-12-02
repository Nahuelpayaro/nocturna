// Rangos del diagnóstico por pasos: el texto de cada botón y el número que usa el cálculo.
// Fuente: Transfers/nocturna-landing/diagnostico-pasos/TEXTOS-PASOS.md (Contenido, 01/12).
// Para cambiar un rango, editá solo "texto" y "valor". El "id" es interno: no lo cambies.
// [SUPUESTO] = número de Contenido sin fuente, a confirmar por Nahuel (los de pesos, todos).
// Sin imports a propósito: node --test lo carga directo.

/** "Prefiero no decirlo" en la pregunta 5. Para sacarlo, cambiá true por false. */
export const MOSTRAR_PREFIERO_NO_DECIRLO = true;

export type Rango = { id: string; texto: string; valor: number };

/** Pregunta 2: consultas por mes. */
export const CONSULTAS: Rango[] = [
  { id: "c1", texto: "menos de 50", valor: 30 }, // [SUPUESTO]
  { id: "c2", texto: "50 a 150", valor: 100 },
  { id: "c3", texto: "150 a 400", valor: 275 },
  { id: "c4", texto: "400 a 1.000", valor: 700 },
  { id: "c5", texto: "más de 1.000", valor: 1300 }, // [SUPUESTO]
];

/** Pregunta 3: visitas por mes (no cambia el resultado). */
export const VISITAS: Rango[] = [
  { id: "v1", texto: "menos de 10", valor: 6 }, // [SUPUESTO]
  { id: "v2", texto: "10 a 30", valor: 20 },
  { id: "v3", texto: "30 a 60", valor: 45 },
  { id: "v4", texto: "60 a 120", valor: 90 },
  { id: "v5", texto: "más de 120", valor: 150 }, // [SUPUESTO]
];

/** Pregunta 4: operaciones por mes, ventas y alquileres. */
export const OPERACIONES: Rango[] = [
  { id: "o1", texto: "1 o 2", valor: 1.5 },
  { id: "o2", texto: "3 a 5", valor: 4 },
  { id: "o3", texto: "6 a 10", valor: 8 },
  { id: "o4", texto: "11 a 20", valor: 15 },
  { id: "o5", texto: "más de 20", valor: 25 }, // [SUPUESTO]
];

/** Pregunta 5: lo que queda por operación, según la moneda elegida. */
export const COMISION: { ARS: Rango[]; USD: Rango[] } = {
  // [SUPUESTO] todos los de pesos: dependen del tipo de cambio. Los revisa Nahuel.
  ARS: [
    { id: "p1", texto: "menos de $1 millón", valor: 600_000 },
    { id: "p2", texto: "$1 a 3 millones", valor: 2_000_000 },
    { id: "p3", texto: "$3 a 6 millones", valor: 4_500_000 },
    { id: "p4", texto: "más de $6 millones", valor: 8_000_000 },
  ],
  USD: [
    { id: "d1", texto: "menos de USD 1.000", valor: 700 }, // [SUPUESTO]
    { id: "d2", texto: "USD 1.000 a 3.000", valor: 2000 },
    { id: "d3", texto: "USD 3.000 a 6.000", valor: 4500 },
    { id: "d4", texto: "más de USD 6.000", valor: 8000 }, // [SUPUESTO]
  ],
};

/** Todo junto, como lo pide el cálculo (respuestasDesdeSeleccion). */
export const RANGOS = { consultas: CONSULTAS, visitas: VISITAS, operaciones: OPERACIONES, comision: COMISION, permitirNoDecir: MOSTRAR_PREFIERO_NO_DECIRLO };
