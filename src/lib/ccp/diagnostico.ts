// Diagnóstico gratuito de CCP y lista de espera: validación y cálculo puros.
// Fuente: ventas/02-canales.md ("Cálculo"), diagnostico-pasos/TEXTOS-PASOS.md (rangos) y
// Transfers/nocturna-landing/TEXTOS-LISTA-DE-ESPERA.md. Lo usan la página y la Server Action:
// el servidor vuelve a validar y a calcular con estas mismas funciones.
// Sin imports a propósito: node --test lo carga directo (sintaxis TypeScript borrable).

export type Moneda = "USD" | "ARS";

/** Un rango de botón (diagnostico-rangos.ts): el texto que se ve y el número que usa el cálculo. */
export type RangoCalculo = { id: string; valor: number };

/** Tablas de rangos que recibe el cálculo; la página y el servidor pasan RANGOS de diagnostico-rangos.ts. */
export type TablasRangos = {
  consultas: RangoCalculo[];
  visitas: RangoCalculo[];
  operaciones: RangoCalculo[];
  comision: Record<Moneda, RangoCalculo[]>;
  permitirNoDecir: boolean;
};

/** Lo que eligió el dueño en los 5 pasos: la escala y el id de cada rango. */
export type Seleccion = {
  respondeATiempo: number | null;
  consultas: string | null;
  visitas: string | null;
  operaciones: string | null;
  moneda: Moneda;
  /** id del rango, o "no-decir" si eligió "prefiero no decirlo". */
  comision: string | null;
};

export const NO_DECIR = "no-decir";

/** Respuestas para el cálculo, ya por mes. comision es null si prefirió no decirlo. */
export type Respuestas = {
  consultasMes: number;
  visitasMes: number;
  operacionesMes: number;
  comision: number | null;
  moneda: Moneda;
  respondeATiempo: number;
};

/** Sin monto por operación, valorConsulta y escala son null. */
export type Resultado = { valorConsulta: number | null; expuestas: number; escala: number | null };

/** De cada 10 consultas, las que no se responden en menos de 5 minutos. */
export function proporcionExpuesta(respondeATiempo: number): number {
  return (10 - respondeATiempo) / 10;
}

/** Cada 10 % de las consultas expuestas que se pasen a responder a tiempo, por el valor de una consulta. */
export function escala(expuestas: number, valorConsulta: number): number {
  return (expuestas * valorConsulta) / 10;
}

const valorDe = (tabla: RangoCalculo[], id: unknown): number | null => (typeof id === "string" ? tabla.find((r) => r.id === id)?.valor ?? null : null);

/**
 * De los botones elegidos a las respuestas del cálculo. null si falta algo o un id no existe
 * (el servidor lo usa para no confiar en el cliente). Con botones no se puede pedir "revisá los
 * números": si las visitas no quedan entre las operaciones y las consultas, se corrigen solo las
 * visitas, sin avisar. Las visitas no entran en el cálculo, así que el resultado no cambia.
 */
export function respuestasDesdeSeleccion(sel: Seleccion, t: TablasRangos): Respuestas | null {
  if (!sel || typeof sel !== "object") return null;
  const q1 = sel.respondeATiempo;
  if (typeof q1 !== "number" || !Number.isInteger(q1) || q1 < 0 || q1 > 10) return null;
  const moneda = sel.moneda === "USD" || sel.moneda === "ARS" ? sel.moneda : null;
  const consultas = valorDe(t.consultas, sel.consultas);
  const visitas = valorDe(t.visitas, sel.visitas);
  const operaciones = valorDe(t.operaciones, sel.operaciones);
  if (!moneda || consultas === null || visitas === null || operaciones === null) return null;
  let comision: number | null;
  if (sel.comision === NO_DECIR) {
    if (!t.permitirNoDecir) return null;
    comision = null;
  } else {
    comision = valorDe(t.comision[moneda], sel.comision);
    if (comision === null) return null;
  }
  const visitasMes = Math.min(Math.max(visitas, operaciones), consultas);
  return { consultasMes: consultas, visitasMes, operacionesMes: operaciones, comision, moneda, respondeATiempo: q1 };
}

/** Cálculo de 02-canales. No hay total de dinero perdido: solo valor de una consulta y escala. */
export function calcularDiagnostico(r: Respuestas): Resultado {
  const expuestas = r.consultasMes * proporcionExpuesta(r.respondeATiempo);
  if (r.comision === null) return { valorConsulta: null, expuestas, escala: null };
  const valorConsulta = (r.operacionesMes * r.comision) / r.consultasMes;
  return { valorConsulta, expuestas, escala: escala(expuestas, valorConsulta) };
}

/** Con rangos el resultado es una estimación: dos cifras significativas (47.613 → 48.000, 35 → 35). */
export function redondearDosCifras(n: number): number {
  if (!(n > 0)) return 0;
  if (n < 100) return Math.round(n);
  const paso = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / paso) * paso;
}

/** Monto redondeado con separador de miles es-AR: "USD 3.000" o "$ 1.500.000". */
export function formatMonto(n: number, moneda: Moneda): string {
  const valor = Math.round(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });
  return `${moneda === "USD" ? "USD" : "$"} ${valor}`;
}

/* ---------- Lista de espera ---------- */

export type CampoInscripcion = "nombre" | "inmobiliaria" | "whatsapp" | "mail" | "acepta";

export type InscripcionInput = { nombre: string; inmobiliaria: string; whatsapp: string; mail?: string; acepta: boolean };

/** mail: opcional (Nahuel, 20/11); null si no lo dejó. */
export type Inscripcion = { nombre: string; inmobiliaria: string; whatsapp: string; mail: string | null };

export const ERRORES_INSCRIPCION: Record<CampoInscripcion, string> = {
  nombre: "Escribí tu nombre.",
  inmobiliaria: "Escribí el nombre de tu inmobiliaria.",
  whatsapp: "Escribí tu WhatsApp con el código de área, por ejemplo 11 5555 5555.",
  mail: "Revisá tu mail o dejalo vacío.",
  acepta: "Marcá la casilla para que podamos escribirte.",
};

/** Largo máximo de nombre e inmobiliaria (el campo tiene el mismo maxLength). */
export const MAX_TEXTO = 120;

/** Largo máximo de un mail (RFC 5321); el mismo check que la columna ccp_waitlist.mail. */
export const MAX_MAIL = 254;
const MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * WhatsApp argentino a E.164 móvil (+549 + 10 dígitos). Acepta el código de área con o sin 0,
 * con o sin +54 / 9, y el 15 después del código de área. Sin código de área devuelve null.
 */
export function normalizarWhatsapp(raw: string): string | null {
  let n = String(raw ?? "").replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  if (n.startsWith("54") && n.length >= 12) {
    n = n.slice(2);
    if (n.startsWith("9")) n = n.slice(1);
  } else if (n.startsWith("0")) {
    n = n.slice(1);
  }
  if (n.length === 12) {
    // Código de área + 15 + número: 11 es de 2 dígitos; el resto, de 3 o 4.
    const at = n.startsWith("11") ? [2] : [3, 4];
    const i = at.find((k) => n.slice(k, k + 2) === "15");
    if (i === undefined) return null;
    n = n.slice(0, i) + n.slice(i + 2);
  }
  // 10 dígitos que empiezan con un código de área: 11 o 2xx / 3xx.
  if (!/^(11|[23]\d)\d{8}$/.test(n)) return null;
  return `+549${n}`;
}

/** +5491155555555 → "11 5555 5555"; otros códigos de área como "351 555 5555". */
export function formatWhatsapp(e164: string): string {
  const n = e164.replace(/^\+549/, "");
  if (n.length !== 10) return e164;
  return n.startsWith("11") ? `${n.slice(0, 2)} ${n.slice(2, 6)} ${n.slice(6)}` : `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

export function validarInscripcion(
  input: InscripcionInput,
): { ok: true; datos: Inscripcion } | { ok: false; errores: Partial<Record<CampoInscripcion, string>> } {
  const errores: Partial<Record<CampoInscripcion, string>> = {};
  const nombre = String(input.nombre ?? "").trim();
  const inmobiliaria = String(input.inmobiliaria ?? "").trim();
  if (!nombre || nombre.length > MAX_TEXTO) errores.nombre = ERRORES_INSCRIPCION.nombre;
  if (!inmobiliaria || inmobiliaria.length > MAX_TEXTO) errores.inmobiliaria = ERRORES_INSCRIPCION.inmobiliaria;
  const whatsapp = normalizarWhatsapp(input.whatsapp);
  if (!whatsapp) errores.whatsapp = ERRORES_INSCRIPCION.whatsapp;
  const mail = String(input.mail ?? "").trim().toLowerCase() || null;
  if (mail !== null && (mail.length > MAX_MAIL || !MAIL.test(mail))) errores.mail = ERRORES_INSCRIPCION.mail;
  if (input.acepta !== true) errores.acepta = ERRORES_INSCRIPCION.acepta;
  if (Object.keys(errores).length || !whatsapp) return { ok: false, errores };
  return { ok: true, datos: { nombre, inmobiliaria, whatsapp, mail } };
}
