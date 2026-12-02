// Se corre con `node --test src/lib/ccp/` (Node quita los tipos de TypeScript).
// Node necesita la extensión .ts y el tsconfig no la permite en un import estático:
// por eso el módulo se carga con import() y se tipa con typeof import().
import { test } from "node:test";
import assert from "node:assert/strict";

const d: typeof import("./diagnostico") = await import("./diagnostico" + ".ts");
const rangos: typeof import("./diagnostico-rangos") = await import("./diagnostico-rangos" + ".ts");
const { RANGOS } = rangos;

type Sel = import("./diagnostico").Seleccion;
const sel = (s: Partial<Sel>): Sel => ({ respondeATiempo: 5, consultas: "c2", visitas: "v3", operaciones: "o2", moneda: "USD", comision: "d2", ...s });

/** Lo que se muestra: montos y cantidades redondeados a dos cifras. */
function mostrado(s: Sel) {
  const r = d.respuestasDesdeSeleccion(s, RANGOS);
  assert.ok(r, "la selección tiene que ser válida");
  const res = d.calcularDiagnostico(r);
  const dos = (n: number | null) => (n === null ? null : d.redondearDosCifras(n));
  return { valorConsulta: dos(res.valorConsulta), expuestas: dos(res.expuestas), escala: dos(res.escala) };
}

test("ejemplo de control 1 de TEXTOS-PASOS: USD 80, 50 consultas, USD 400 por mes", () => {
  assert.deepEqual(mostrado(sel({ respondeATiempo: 5, consultas: "c2", operaciones: "o2", comision: "d2" })), { valorConsulta: 80, expuestas: 50, escala: 400 });
});

test("ejemplo de control 2 de TEXTOS-PASOS: unos USD 130, unas 190, unos USD 2.500 por mes", () => {
  assert.deepEqual(mostrado(sel({ respondeATiempo: 3, consultas: "c3", visitas: "v4", operaciones: "o3", comision: "d3" })), { valorConsulta: 130, expuestas: 190, escala: 2500 });
});

test("ejemplo de control 3 de TEXTOS-PASOS: USD 35, 6 consultas, unos USD 21 por mes (acepta 1,5 operaciones)", () => {
  const r = d.respuestasDesdeSeleccion(sel({ respondeATiempo: 8, consultas: "c1", visitas: "v1", operaciones: "o1", comision: "d1" }), RANGOS);
  assert.equal(r?.operacionesMes, 1.5);
  assert.deepEqual(mostrado(sel({ respondeATiempo: 8, consultas: "c1", visitas: "v1", operaciones: "o1", comision: "d1" })), { valorConsulta: 35, expuestas: 6, escala: 21 });
});

test("visitas incoherentes se corrigen sin error y sin cambiar el resultado", () => {
  // Menos de 50 consultas con más de 120 visitas: visitas pasa a 30 (las consultas).
  const muchas = d.respuestasDesdeSeleccion(sel({ consultas: "c1", visitas: "v5", operaciones: "o2" }), RANGOS);
  assert.equal(muchas?.visitasMes, 30);
  // 6 a 10 operaciones con menos de 10 visitas: visitas sube a 8 (las operaciones), las operaciones no se tocan.
  const pocas = d.respuestasDesdeSeleccion(sel({ consultas: "c3", visitas: "v1", operaciones: "o3" }), RANGOS);
  assert.equal(pocas?.visitasMes, 8);
  assert.equal(pocas?.operacionesMes, 8);
  assert.deepEqual(mostrado(sel({ respondeATiempo: 3, consultas: "c3", visitas: "v1", operaciones: "o3", comision: "d3" })), mostrado(sel({ respondeATiempo: 3, consultas: "c3", visitas: "v4", operaciones: "o3", comision: "d3" })));
});

test("prefiero no decirlo: sin monto, solo las consultas que se responden tarde", () => {
  const r = d.respuestasDesdeSeleccion(sel({ comision: "no-decir" }), RANGOS);
  assert.equal(r?.comision, null);
  assert.ok(r);
  assert.deepEqual(d.calcularDiagnostico(r), { valorConsulta: null, expuestas: 50, escala: null });
  assert.equal(d.respuestasDesdeSeleccion(sel({ comision: "no-decir" }), { ...RANGOS, permitirNoDecir: false }), null);
});

test("selecciones inválidas: rango que no existe, moneda cruzada, pregunta 1 fuera de 0 a 10", () => {
  assert.equal(d.respuestasDesdeSeleccion(sel({ consultas: "x" }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion(sel({ moneda: "ARS", comision: "d2" }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion(sel({ respondeATiempo: 11 }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion(sel({ respondeATiempo: 2.5 }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion(sel({ respondeATiempo: null }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion(sel({ comision: null }), RANGOS), null);
  assert.equal(d.respuestasDesdeSeleccion({} as Sel, RANGOS), null);
});

test("pesos: usa el valor del rango en pesos", () => {
  const r = d.respuestasDesdeSeleccion(sel({ moneda: "ARS", comision: "p2" }), RANGOS);
  assert.equal(r?.comision, 2_000_000);
  assert.equal(r?.moneda, "ARS");
});

test("si responde a tiempo 10 de 10, no hay consultas expuestas", () => {
  assert.deepEqual(mostrado(sel({ respondeATiempo: 10 })), { valorConsulta: 80, expuestas: 0, escala: 0 });
});

test("redondeo a dos cifras", () => {
  assert.equal(d.redondearDosCifras(47_613), 48_000);
  assert.equal(d.redondearDosCifras(130.9), 130);
  assert.equal(d.redondearDosCifras(2520.4), 2500);
  assert.equal(d.redondearDosCifras(192.5), 190);
  assert.equal(d.redondearDosCifras(35), 35);
  assert.equal(d.redondearDosCifras(6.4), 6);
  assert.equal(d.redondearDosCifras(0), 0);
  assert.equal(d.redondearDosCifras(1_745_454.5), 1_700_000);
});

test("la escala con 75 consultas expuestas es USD 450 (02-canales)", () => {
  assert.equal(d.proporcionExpuesta(2), 0.8);
  assert.equal(d.escala(75, 60), 450);
});

test("el archivo de rangos: ids únicos, valores > 0 y la constante de \"prefiero no decirlo\" encendida en la prueba", () => {
  const todos = [...RANGOS.consultas, ...RANGOS.visitas, ...RANGOS.operaciones, ...RANGOS.comision.ARS, ...RANGOS.comision.USD];
  assert.equal(new Set(todos.map((r) => r.id)).size, todos.length);
  assert.ok(todos.every((r) => r.valor > 0 && r.texto.length > 0));
  assert.equal(rangos.MOSTRAR_PREFIERO_NO_DECIRLO, true);
});

test("montos con formato es-AR y la moneda elegida", () => {
  assert.equal(d.formatMonto(60, "USD"), "USD 60");
  assert.equal(d.formatMonto(3000.4, "USD"), "USD 3.000");
  assert.equal(d.formatMonto(1500000, "ARS"), "$ 1.500.000");
});

test("WhatsApp: acepta números argentinos con código de área y los pasa a E.164", () => {
  const casos: Array<[string, string]> = [
    ["11 5555 5555", "+5491155555555"],
    ["1155555555", "+5491155555555"],
    ["+54 9 11 5555-5555", "+5491155555555"],
    ["54 11 5555 5555", "+5491155555555"],
    ["011 15 5555 5555", "+5491155555555"],
    ["11 15 5555 5555", "+5491155555555"],
    ["(0351) 15 555-5555", "+5493515555555"],
    ["351 555 5555", "+5493515555555"],
    ["2966 15 55 5555", "+5492966555555"],
    ["0054 9 11 5555 5555", "+5491155555555"],
  ];
  for (const [raw, e164] of casos) assert.equal(d.normalizarWhatsapp(raw), e164, raw);
});

test("WhatsApp: rechaza números sin código de área o incompletos", () => {
  for (const raw of ["", "5555 5555", "15 5555 5555", "11 5555 555", "11 5555 55555 5", "abc", "+1 415 555 0000"]) {
    assert.equal(d.normalizarWhatsapp(raw), null, raw);
  }
});

test("WhatsApp: formato legible para la confirmación", () => {
  assert.equal(d.formatWhatsapp("+5491155555555"), "11 5555 5555");
  assert.equal(d.formatWhatsapp("+5493515555555"), "351 555 5555");
});

test("inscripción: errores con el texto de la lista de espera", () => {
  const r = d.validarInscripcion({ nombre: " ", inmobiliaria: "", whatsapp: "5555", acepta: false });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual(r.errores, {
    nombre: "Escribí tu nombre.",
    inmobiliaria: "Escribí el nombre de tu inmobiliaria.",
    whatsapp: "Escribí tu WhatsApp con el código de área, por ejemplo 11 5555 5555.",
    acepta: "Marcá la casilla para que podamos escribirte.",
  });
});

test("inscripción válida: recorta espacios y normaliza el WhatsApp", () => {
  const r = d.validarInscripcion({ nombre: "  Laura ", inmobiliaria: " Propiedades Sur ", whatsapp: "11 5555 5555", acepta: true });
  assert.deepEqual(r, { ok: true, datos: { nombre: "Laura", inmobiliaria: "Propiedades Sur", whatsapp: "+5491155555555", mail: null } });
});

test("inscripción: rechaza textos más largos que el máximo del campo", () => {
  const r = d.validarInscripcion({ nombre: "a".repeat(d.MAX_TEXTO + 1), inmobiliaria: "Sur", whatsapp: "1155555555", acepta: true });
  assert.equal(r.ok, false);
});

test("inscripción: el mail es opcional; si viene se recorta y pasa a minúsculas", () => {
  const base = { nombre: "Laura", inmobiliaria: "Sur", whatsapp: "1155555555", acepta: true };
  const sin = d.validarInscripcion({ ...base, mail: "   " });
  assert.equal(sin.ok && sin.datos.mail, null);
  const con = d.validarInscripcion({ ...base, mail: "  Laura@Sur.COM " });
  assert.equal(con.ok && con.datos.mail, "laura@sur.com");
});

test("inscripción: un mail inválido o demasiado largo da el error del campo", () => {
  const base = { nombre: "Laura", inmobiliaria: "Sur", whatsapp: "1155555555", acepta: true };
  for (const mail of ["laura", "laura@", "laura@sur", "la ura@sur.com", "a@b@c.com", "x".repeat(250) + "@sur.com"]) {
    const r = d.validarInscripcion({ ...base, mail });
    assert.equal(r.ok, false, mail);
    if (r.ok) continue;
    assert.deepEqual(r.errores, { mail: "Revisá tu mail o dejalo vacío." }, mail);
  }
});
