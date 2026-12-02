// Flujo por pasos y medición: qué eventos salen con cada toque. Se corre con `node --test src/lib/ccp/`.
import { test } from "node:test";
import assert from "node:assert/strict";

const f: typeof import("./diagnostico-flujo") = await import("./diagnostico-flujo" + ".ts");

type Estado = import("./diagnostico-flujo").EstadoFlujo;
type Evento = import("./diagnostico-flujo").EventoFlujo;

/** Aplica una serie de pasos y junta los eventos que salieron. */
function correr(pasos: Array<(e: Estado) => { estado: Estado; eventos: Evento[] }>, desde: Estado = f.ESTADO_INICIAL) {
  let e = desde;
  const eventos: Evento[] = [];
  for (const p of pasos) {
    const r = p(e);
    e = r.estado;
    eventos.push(...r.eventos);
  }
  return { estado: e, eventos };
}

/** Toque en una opción y fin de la transición (la página llama a mostrar al terminar la animación). */
const toque = (campo: Parameters<typeof f.avanzar>[1], valor: Parameters<typeof f.avanzar>[2]) => [
  (e: Estado) => f.avanzar(e, campo, valor),
  (e: Estado) => f.mostrar(e),
];

const nombres = (evs: Evento[]) => evs.map((e) => e.event);
const pasosDe = (evs: Evento[]) => evs.filter((e) => e.event === "diagnostic_step").map((e) => e.step);

const todo = [
  ...toque("respondeATiempo", 5),
  ...toque("consultas", "c2"),
  ...toque("visitas", "v3"),
  ...toque("operaciones", "o2"),
  ...toque("comision", "d2"),
];

test("arranca en la pregunta 1, sin respuestas y sin eventos", () => {
  assert.equal(f.ESTADO_INICIAL.paso, 0);
  assert.equal(f.ESTADO_INICIAL.visible, 0);
  assert.equal(f.ESTADO_INICIAL.sel.respondeATiempo, null);
  assert.equal(f.ESTADO_INICIAL.sel.moneda, "ARS");
});

test("diagnostic_start sale en el primer toque y una sola vez, aunque toque muchas veces", () => {
  const r = correr([
    (e) => f.elegir(e, "respondeATiempo", 3),
    (e) => f.elegir(e, "respondeATiempo", 4),
    ...toque("respondeATiempo", 4),
    ...toque("consultas", "c1"),
    (e) => f.volver(e),
    (e) => f.mostrar(e),
    ...toque("consultas", "c2"),
  ]);
  assert.deepEqual(nombres(r.eventos).filter((n) => n !== "diagnostic_step"), ["diagnostic_start"]);
});

test("el primer evento sale con el primer toque, antes de cualquier avance", () => {
  const r = f.elegir(f.ESTADO_INICIAL, "respondeATiempo", 7);
  assert.deepEqual(r.eventos, [{ event: "diagnostic_start" }]);
  assert.equal(r.estado.sel.respondeATiempo, 7);
  assert.equal(r.estado.paso, 0);
});

test("5 toques llevan al resultado y diagnostic_complete sale al mostrarlo, una vez", () => {
  const r = correr(todo);
  assert.deepEqual(nombres(r.eventos).filter((n) => n !== "diagnostic_step"), ["diagnostic_start", "diagnostic_complete"]);
  assert.equal(r.estado.visible, f.RESULTADO);
  // Cambiar las respuestas y volver a terminar no repite eventos.
  const otra = correr([(e) => f.reiniciar(e), (e) => f.mostrar(e), ...todo], r.estado);
  assert.deepEqual(otra.eventos, []);
  assert.equal(otra.estado.visible, f.RESULTADO);
});

test("diagnostic_complete no sale con el toque de la pregunta 5, sino al mostrar el resultado", () => {
  const hasta5 = correr(todo.slice(0, 9));
  assert.equal(hasta5.estado.paso, f.RESULTADO);
  assert.equal(hasta5.estado.visible, 4);
  assert.ok(!nombres(hasta5.eventos).includes("diagnostic_complete"));
});

test("doble toque durante la transición no saltea una pregunta", () => {
  const r = correr([(e) => f.avanzar(e, "respondeATiempo", 5), (e) => f.avanzar(e, "consultas", "c2"), (e) => f.mostrar(e)]);
  assert.equal(r.estado.visible, 1);
  assert.equal(r.estado.sel.consultas, null);
  assert.equal(f.enTransicion(f.avanzar(f.ESTADO_INICIAL, "respondeATiempo", 5).estado), true);
});

test("volver deja marcada la respuesta anterior; tocar la misma opción avanza igual", () => {
  const hasta3 = correr([...toque("respondeATiempo", 5), ...toque("consultas", "c2")]);
  const atras = correr([(e) => f.volver(e), (e) => f.mostrar(e)], hasta3.estado);
  assert.equal(atras.estado.visible, 1);
  assert.equal(atras.estado.sel.consultas, "c2");
  const igual = correr(toque("consultas", "c2"), atras.estado);
  assert.equal(igual.estado.visible, 2);
  assert.equal(f.volver(f.ESTADO_INICIAL).estado.paso, 0);
});

test("cambiar la moneda no avanza y borra un rango de la otra moneda", () => {
  const en5 = correr(todo.slice(0, 8));
  const conRango = f.elegir(en5.estado, "comision", "p2").estado;
  const r = f.cambiarMoneda(conRango, "USD");
  assert.equal(r.estado.visible, 4);
  assert.equal(r.estado.sel.moneda, "USD");
  assert.equal(r.estado.sel.comision, null);
  assert.deepEqual(r.eventos, []);
  const noDecir = f.cambiarMoneda(f.elegir(en5.estado, "comision", "no-decir").estado, "USD");
  assert.equal(noDecir.estado.sel.comision, "no-decir");
});

test("no hay eventos por paso: solo los nombres de siempre", () => {
  const r = correr([...todo, (e) => f.volver(e), (e) => f.mostrar(e), (e) => f.reiniciar(e), (e) => f.mostrar(e)]);
  assert.ok(r.eventos.every((ev) => ["diagnostic_start", "diagnostic_complete", "diagnostic_step"].includes(ev.event)));
});

test("diagnostic_step sale al contestar cada pregunta, con su número, una vez por paso", () => {
  const r = correr(todo);
  assert.deepEqual(r.eventos, [
    { event: "diagnostic_start" },
    { event: "diagnostic_step", step: 1 },
    { event: "diagnostic_step", step: 2 },
    { event: "diagnostic_step", step: 3 },
    { event: "diagnostic_step", step: 4 },
    { event: "diagnostic_step", step: 5 },
    { event: "diagnostic_complete" },
  ]);
});

test("diagnostic_step no se repite al volver y cambiar la respuesta, ni al cambiar las respuestas desde el resultado", () => {
  const r = correr([
    ...toque("respondeATiempo", 5),
    ...toque("consultas", "c1"),
    (e) => f.volver(e),
    (e) => f.mostrar(e),
    ...toque("consultas", "c3"),
    ...toque("visitas", "v3"),
    ...toque("operaciones", "o2"),
    ...toque("comision", "d2"),
    (e) => f.reiniciar(e),
    (e) => f.mostrar(e),
    ...todo,
  ]);
  assert.deepEqual(pasosDe(r.eventos), [1, 2, 3, 4, 5]);
});

test("elegir con las flechas no cuenta como contestar: diagnostic_step sale solo al seguir", () => {
  const r = correr([(e) => f.elegir(e, "respondeATiempo", 3), (e) => f.elegir(e, "respondeATiempo", 4)]);
  assert.deepEqual(pasosDe(r.eventos), []);
});
