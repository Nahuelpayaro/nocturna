"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button, Field, FeatureItem, FormStatus, Headline, Input, RadioCardGroup, Section, SectionHeader, StatCard, Tag, fieldHelperId } from "@/components/ccp";
import { cx } from "@/lib/ccp/assets";
import {
  calcularDiagnostico,
  formatMonto,
  formatWhatsapp,
  MAX_TEXTO,
  MAX_MAIL,
  NO_DECIR,
  redondearDosCifras,
  respuestasDesdeSeleccion,
  validarInscripcion,
  type CampoInscripcion,
  type Moneda,
} from "@/lib/ccp/diagnostico";
import { COMISION, CONSULTAS, MOSTRAR_PREFIERO_NO_DECIRLO, OPERACIONES, RANGOS, VISITAS, type Rango } from "@/lib/ccp/diagnostico-rangos";
import { avanzar, cambiarMoneda, elegir, ESTADO_INICIAL, mostrar, PASOS, reiniciar, RESULTADO, volver, type CampoPaso, type EstadoFlujo, type EventoFlujo } from "@/lib/ccp/diagnostico-flujo";
import { atribucionParaFormulario, track } from "@/lib/ccp/track";
import { joinWaitlist } from "./actions";
import { loadGsapWhenIdle } from "@/components/ccp/gsap-client";
import { animarResultado } from "./resultado-motion";
import { entrarPaso, salirPaso } from "./pasos-motion";

/** A figure of the result that counts up (MOTION-WEB.md piece 1). The visible number is
   aria-hidden and keyed by its value, so React never patches text that GSAP is writing;
   screen readers get the final value once, from the sr-only twin. */
function Cifra({ n, texto, fmt }: { n: number; texto: string; fmt: "monto" | "int" }) {
  return (
    <>
      <span key={`${fmt}-${n}`} aria-hidden="true" data-count={n} data-fmt={fmt}>
        {texto}
      </span>
      <span className="nc-sr-only">{texto}</span>
    </>
  );
}

/* /diagnostico por pasos: una pregunta por pantalla, con botones (DISENO-PASOS.md, Creatividad) y los
   textos y rangos de TEXTOS-PASOS.md (Contenido). Al terminar: estimación → lista de espera → confirmación.
   Textos de la lista de espera: TEXTOS-LISTA-DE-ESPERA.md, secciones 1 a 3, sin plazo (Nahuel, 14/11). */

type Pregunta = { titulo: string; ayuda: string };

const PREGUNTAS: Record<CampoPaso, Pregunta> = {
  respondeATiempo: { titulo: "de cada 10 consultas, ¿cuántas respondés en menos de 5 minutos?", ayuda: "contá también las de la noche y el fin de semana. más o menos está bien." },
  consultas: { titulo: "¿cuántas consultas te llegan por mes?", ayuda: "sumando whatsapp, instagram, portales y llamadas." },
  visitas: { titulo: "¿cuántas visitas hacen por mes?", ayuda: "visitas a propiedades, de todo el equipo." },
  operaciones: { titulo: "¿cuántas operaciones cierran por mes?", ayuda: "ventas y alquileres, juntas." },
  comision: { titulo: "¿cuánto te queda en promedio por operación?", ayuda: "lo usamos para calcular cuánto vale una consulta. para ver el resultado no te pedimos nombre ni teléfono." },
};

const RANGOS_DE: Record<"consultas" | "visitas" | "operaciones", Rango[]> = { consultas: CONSULTAS, visitas: VISITAS, operaciones: OPERACIONES };

const ESCALA = Array.from({ length: 11 }, (_, i) => ({ value: String(i), title: String(i) }));
const MONEDAS = [
  { value: "ARS", title: "pesos" },
  { value: "USD", title: "dólares" },
];

const avance = (i: number) => (i === PASOS.length - 1 ? `${PASOS.length} de ${PASOS.length}: la última.` : `${i + 1} de ${PASOS.length}`);
const opciones = (rangos: Rango[]) => rangos.map((r) => ({ value: r.id, title: r.texto }));
const cantidad = (n: number) => redondearDosCifras(n).toLocaleString("es-AR");

const FOCO_INSCRIPCION: Array<[CampoInscripcion, string]> = [
  ["nombre", "w-nombre"],
  ["inmobiliaria", "w-inmobiliaria"],
  ["whatsapp", "w-whatsapp"],
  ["mail", "w-mail"],
];

function enfocar(id: string) {
  document.getElementById(id)?.focus();
}

/** Botones de una pregunta: tocar elige y sigue; las flechas del teclado solo eligen. */
function Opciones({ campo, valor, opts, className, onElegir, onSeguir }: { campo: CampoPaso; valor: string | null; opts: Array<{ value: string; title: string }>; className: string; onElegir: (c: CampoPaso, v: string) => void; onSeguir: (c: CampoPaso, v: string) => void }) {
  return (
    <RadioCardGroup
      name={campo}
      className={className}
      value={valor}
      onChange={(v) => onElegir(campo, v)}
      onPick={(v) => onSeguir(campo, v)}
      options={opts}
      aria-labelledby="paso-titulo"
      aria-describedby="paso-ayuda"
    />
  );
}

type Estado = "idle" | "sending" | "duplicate" | "error";

export function DiagnosticoFlow() {
  const [flujo, setFlujo] = useState<EstadoFlujo>(ESTADO_INICIAL);
  const flujoRef = useRef<EstadoFlujo>(ESTADO_INICIAL);
  const [bloqueado, setBloqueado] = useState(false);
  /** Cuántas veces se mostró el resultado: cada una repite su animación. */
  const [vuelta, setVuelta] = useState(0);
  const pasosRef = useRef<HTMLDivElement>(null);
  const pasoRef = useRef<HTMLDivElement>(null);
  /** 1: hacia adelante, -1: volver. null: no hay una entrada pendiente de animar. */
  const entrada = useRef<1 | -1 | null>(null);

  // Sin casilla: anotarse con el aviso debajo del botón es aceptar que te escriban (Nahuel, 26/11). La API sigue pidiendo acepta: true.
  const [datos, setDatos] = useState({ nombre: "", inmobiliaria: "", whatsapp: "", mail: "", acepta: true });
  const [erroresForm, setErroresForm] = useState<Partial<Record<CampoInscripcion, string>>>({});
  const [estado, setEstado] = useState<Estado>("idle");
  // Última inscripción guardada; si el dueño corrige el número, la próxima la reemplaza.
  const [inscripto, setInscripto] = useState<{ id: string; nombre: string; whatsapp: string } | null>(null);
  const [confirmacion, setConfirmacion] = useState(false);
  const [foco, setFoco] = useState<{ id: string; n: number } | null>(null);
  const enviando = useRef(false);

  // Mueve el foco a lo que acaba de aparecer (confirmación o el formulario al corregir).
  useEffect(() => {
    if (foco) enfocar(foco.id);
  }, [foco]);
  const pedirFoco = (id: string) => setFoco((f) => ({ id, n: (f?.n ?? 0) + 1 }));

  // GSAP loads after the first question is on screen, never before it: the page stays still on load
  // (MOTION-WEB.md rule 1). Every step change works without it.
  useEffect(() => {
    loadGsapWhenIdle().catch(() => {});
  }, []);


  /** Aplica un paso del flujo y manda sus eventos (diagnostic_start, diagnostic_step, diagnostic_complete). */
  const aplicar = (r: { estado: EstadoFlujo; eventos: EventoFlujo[] }) => {
    flujoRef.current = r.estado;
    setFlujo(r.estado);
    r.eventos.forEach((ev) => track(ev.event, ev.event === "diagnostic_step" ? { step: ev.step } : {}));
    return r.estado;
  };

  /** Fin de la salida: se ve el paso nuevo. Si la parte de arriba quedó fuera de pantalla, sube sin scroll suave. */
  const cambiarPaso = (dir: 1 | -1) => {
    const top = pasosRef.current?.getBoundingClientRect().top ?? 0;
    const e = aplicar(mostrar(flujoRef.current));
    if (e.visible === RESULTADO) {
      setBloqueado(false);
      setVuelta((n) => n + 1);
      return;
    }
    entrada.current = dir;
    if (top < 0) window.scrollTo({ top: window.scrollY + top - 16, behavior: "instant" });
  };

  /** Toque en una opción o "volver": salida (DISENO-PASOS, sección 3) y después el paso nuevo. */
  const transicion = (r: { estado: EstadoFlujo; eventos: EventoFlujo[] }, dir: 1 | -1) => {
    const antes = flujoRef.current;
    const e = aplicar(r);
    if (e.paso === antes.paso) return;
    setBloqueado(true);
    salirPaso(pasoRef.current, { dir, alResultado: e.paso === RESULTADO, listo: () => cambiarPaso(dir) });
  };

  // Un toque en la pregunta 1 antes de que la página estuviera lista (lo guarda el script de page.tsx):
  // se aplica ahora, como si hubiera llegado recién. Sin esto, en un celular lento se perdía.
  useEffect(() => {
    const w = window as Window & { __ccpHidratado?: boolean; __ccpPrimerToque?: string };
    w.__ccpHidratado = true;
    const v = w.__ccpPrimerToque;
    delete w.__ccpPrimerToque;
    if (v === undefined) return;
    const t = setTimeout(() => transicion(avanzar(flujoRef.current, "respondeATiempo", Number(v)), 1), 0);
    return () => clearTimeout(t);
    // Solo al hidratar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Entrada del paso nuevo, antes del primer cuadro: así no se ve un salto.
  useLayoutEffect(() => {
    const dir = entrada.current;
    if (dir === null) return;
    entrada.current = null;
    entrarPaso(pasoRef.current, {
      dir,
      listo: () => {
        setBloqueado(false);
        document.getElementById("paso-titulo")?.focus({ preventScroll: true });
      },
    });
  }, [flujo.visible]);

  // Cada resultado nuevo repite la secuencia del resultado (MOTION-WEB pieza 1), sin scroll suave.
  const resultadoRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (vuelta === 0) return;
    const titulo = document.getElementById("resultado-titulo");
    titulo?.focus({ preventScroll: true });
    if (titulo) window.scrollTo({ top: window.scrollY + titulo.getBoundingClientRect().top - 96, behavior: "instant" });
    animarResultado(resultadoRef.current, flujoRef.current.sel.moneda);
  }, [vuelta]);

  const elegirPaso = (campo: CampoPaso, valor: string) => aplicar(elegir(flujoRef.current, campo, campo === "respondeATiempo" ? Number(valor) : valor));
  const avanzarPaso = (campo: CampoPaso, valor: string) => transicion(avanzar(flujoRef.current, campo, campo === "respondeATiempo" ? Number(valor) : valor), 1);
  const volverPaso = () => transicion(volver(flujoRef.current), -1);

  const cambiarRespuestas = () => {
    entrada.current = -1;
    aplicar(mostrar(aplicar(reiniciar(flujoRef.current))));
    const top = pasosRef.current?.getBoundingClientRect().top ?? 0;
    window.scrollTo({ top: Math.max(0, window.scrollY + top - 16), behavior: "instant" });
  };

  const anotarme = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando.current) return;
    const v = validarInscripcion(datos);
    if (!v.ok) {
      setErroresForm(v.errores);
      const primero = FOCO_INSCRIPCION.find(([c]) => v.errores[c]);
      if (primero) enfocar(primero[1]);
      return;
    }
    setErroresForm({});
    setEstado("sending");
    enviando.current = true;
    const corrige = inscripto?.id ?? null;
    let res: Awaited<ReturnType<typeof joinWaitlist>>;
    try {
      res = await joinWaitlist({
        ...datos,
        respuestas: flujoRef.current.sel,
        ...atribucionParaFormulario(),
        corrige,
      });
    } catch {
      res = { ok: false, reason: "error" };
    }
    enviando.current = false;
    if (res.ok) {
      // Una corrección del número no es una inscripción nueva.
      if (!corrige) track("waitlist_signup", { event_id: res.id });
      setEstado("idle");
      setInscripto({ id: res.id, nombre: v.datos.nombre, whatsapp: v.datos.whatsapp });
      setConfirmacion(true);
      window.scrollTo({ top: 0 });
      pedirFoco("confirmacion-titulo");
      return;
    }
    if (res.reason === "invalid" && res.fieldErrors) {
      const f = res.fieldErrors;
      setErroresForm({ nombre: f.nombre, inmobiliaria: f.inmobiliaria, whatsapp: f.whatsapp, mail: f.mail });
    }
    setEstado(res.reason === "duplicate" ? "duplicate" : "error");
  };

  const corregir = () => {
    // Vuelve al formulario con los datos cargados; la próxima inscripción reemplaza a esta.
    setConfirmacion(false);
    pedirFoco("w-whatsapp");
  };

  const dato = (campo: "nombre" | "inmobiliaria" | "whatsapp" | "mail", valor: string) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    setErroresForm((e) => ({ ...e, [campo]: undefined }));
    if (estado !== "sending") setEstado("idle");
  };

  if (confirmacion && inscripto) {
    return (
      <main>
        <Section className="nc-block">
          <SectionHeader
            as="h1"
            headingId="confirmacion-titulo"
            headingTabIndex={-1}
            title="ya estás en la"
            highlight="lista de espera."
            body={`Listo, ${inscripto.nombre}. Nahuel te escribe por WhatsApp al ${formatWhatsapp(inscripto.whatsapp)}.`}
          />
          <div className="nc-stack nc-gap-16">
            {/* PROVISORIO: "Qué sigue" como rótulo visible (en TEXTOS es el nombre de la fila). */}
            <h2 className="nc-t-overline nc-muted">Qué sigue</h2>
            {/* Las líneas 2 y 3 dependen de lo que Nahuel decida ofrecer (TEXTOS, sección 3). */}
            <FeatureItem>Te escribe Nahuel, en persona.</FeatureItem>
          </div>
          <button type="button" className="nc-link nc-link--m nc-link--button" onClick={corregir}>
            ¿Pusiste mal el número? Corregilo.
          </button>
        </Section>
      </main>
    );
  }

  const sel = flujo.sel;
  const i = Math.min(flujo.visible, PASOS.length - 1);
  const campo = PASOS[i];
  const pregunta = PREGUNTAS[campo];
  const enResultado = flujo.visible === RESULTADO;
  const resp = enResultado ? respuestasDesdeSeleccion(sel, RANGOS) : null;
  const res = resp ? calcularDiagnostico(resp) : null;
  const moneda: Moneda = resp?.moneda ?? "ARS";
  const TituloPaso = i === 0 ? "h1" : "h2";

  const opcionesProps = { campo, onElegir: elegirPaso, onSeguir: avanzarPaso };

  return (
    <main>
      {!enResultado ? (
        <Section className="nc-block nc-pasos">
          <div ref={pasosRef} className={cx("nc-pasos__col", bloqueado && "is-locked")}>
            {i === 0 ? (
              <div className="nc-stack nc-gap-8 nc-pasos__intro">
                <Tag tone="accent">para dueños de inmobiliarias</Tag>
                <p className="nc-t-body-m nc-muted">5 preguntas, un toque cada una. al instante ves una estimación con tus números.</p>
              </div>
            ) : null}
            <div className="nc-pasos__nav">
              {i > 0 ? (
                <button type="button" className="nc-link nc-link--m nc-link--button nc-pasos__volver" onClick={volverPaso}>
                  ← volver
                </button>
              ) : (
                <span />
              )}
              <span className="nc-t-label-m nc-muted">{avance(i)}</span>
            </div>
            <div className="nc-pasos__barra" role="progressbar" aria-valuemin={1} aria-valuemax={PASOS.length} aria-valuenow={i + 1} aria-label={`Pregunta ${i + 1} de ${PASOS.length}`}>
              {PASOS.map((p, k) => (
                <span key={p} className={cx("nc-pasos__seg", k <= Math.min(flujo.paso, PASOS.length - 1) && "is-done")} />
              ))}
            </div>
            <div ref={pasoRef} className={cx("nc-paso", i === 0 && "nc-paso--entrada")}>
              <TituloPaso id="paso-titulo" tabIndex={-1} className="nc-t-heading nc-paso__titulo">
                {pregunta.titulo}
              </TituloPaso>
              <p id="paso-ayuda" className="nc-t-body-m nc-muted nc-paso__ayuda">
                {pregunta.ayuda}
              </p>
              {campo === "respondeATiempo" ? (
                <>
                  <Opciones {...opcionesProps} valor={sel.respondeATiempo === null ? null : String(sel.respondeATiempo)} opts={ESCALA} className="nc-scale nc-paso__escala" />
                  {/* [EJEMPLO] de DISENO-PASOS: TEXTOS-PASOS no trae los extremos. */}
                  <div className="nc-paso__extremos nc-t-body-m nc-muted" aria-hidden="true">
                    <span>ninguna</span>
                    <span>todas</span>
                  </div>
                </>
              ) : null}
              {campo === "consultas" || campo === "visitas" || campo === "operaciones" ? <Opciones {...opcionesProps} valor={sel[campo]} opts={opciones(RANGOS_DE[campo])} className="nc-paso__opciones" /> : null}
              {campo === "comision" ? (
                <>
                  <span id="paso-moneda" className="nc-sr-only">
                    Moneda
                  </span>
                  <RadioCardGroup name="moneda" className="nc-seg nc-paso__moneda" value={sel.moneda} onChange={(v) => aplicar(cambiarMoneda(flujoRef.current, v as Moneda))} options={MONEDAS} aria-labelledby="paso-moneda" />
                  <div key={sel.moneda} className="nc-paso__fundido">
                    <Opciones
                      {...opcionesProps}
                      valor={sel.comision}
                      opts={[...opciones(COMISION[sel.moneda]), ...(MOSTRAR_PREFIERO_NO_DECIRLO ? [{ value: NO_DECIR, title: "prefiero no decirlo" }] : [])]}
                      className="nc-paso__opciones"
                    />
                  </div>
                </>
              ) : null}
            </div>
            {i === 0 ? (
              <div className="nc-pasos__promesa">
                <FeatureItem>ves el resultado sin dejar tus datos.</FeatureItem>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}

      {enResultado && resp && res ? (
        <>
          <Section className="nc-block nc-diag__result">
            <div ref={resultadoRef} className="nc-split nc-split--diag">
              <div className="nc-split__left">
                <SectionHeader
                  headingId="resultado-titulo"
                  headingTabIndex={-1}
                  title="tu"
                  highlight="estimación."
                  body="la armamos con los rangos que elegiste: sirve para ver el orden de magnitud, no el número exacto."
                />
              </div>
              <div className="nc-split__right nc-diag__stats" aria-live="polite">
                {/* Montos redondeados a dos cifras: con rangos es una estimación. Nunca un total de dinero perdido (02-canales). */}
                {res.valorConsulta !== null ? (
                  <StatCard
                    value={<Cifra n={redondearDosCifras(res.valorConsulta)} texto={formatMonto(redondearDosCifras(res.valorConsulta), moneda)} fmt="monto" />}
                    label={`cada consulta vale unos ${formatMonto(redondearDosCifras(res.valorConsulta), moneda)} para tu inmobiliaria.`}
                  />
                ) : null}
                {redondearDosCifras(res.expuestas) > 0 ? (
                  <>
                    <StatCard
                      value={<Cifra n={redondearDosCifras(res.expuestas)} texto={cantidad(res.expuestas)} fmt="int" />}
                      label={`de unas ${cantidad(resp.consultasMes)} consultas por mes, unas ${cantidad(res.expuestas)} se responden después de 5 minutos.`}
                    />
                    {res.escala !== null ? (
                      <StatCard
                        tone="accent"
                        value={<Cifra n={redondearDosCifras(res.escala)} texto={formatMonto(redondearDosCifras(res.escala), moneda)} fmt="monto" />}
                        label={`cada 10 % de esas consultas que pases a responder en menos de 5 minutos vale unos ${formatMonto(redondearDosCifras(res.escala), moneda)} por mes.`}
                      />
                    ) : null}
                  </>
                ) : (
                  <p className="nc-t-lead">Según lo que contás, respondés a tiempo todas las consultas.</p>
                )}
                {res.valorConsulta === null ? <p className="nc-t-lead">sin el monto por operación no podemos calcular cuánto vale cada consulta. el resto lo vemos con vos.</p> : null}
                <button type="button" className="nc-link nc-link--m nc-link--button" onClick={cambiarRespuestas}>
                  {/* [EJEMPLO] de DISENO-PASOS: TEXTOS-PASOS no trae este texto. */}
                  Cambiar mis respuestas
                </button>
                {/* Del número a la acción, sin bajar dos pantallas (auditoría mobile, D4). */}
                <div className="nc-stack nc-gap-12">
                  {/* Salió de la primera pantalla (DISENO-PASOS, sección 1). */}
                  <FeatureItem>Lo hace nocturna: respondemos las consultas de tu inmobiliaria en menos de 5 minutos, a toda hora.</FeatureItem>
                  <p className="nc-t-body-m">¿querés el número con tus datos reales? anotate y nahuel te escribe por whatsapp para afinarlo.</p>
                  <Button variant="accent" blockMobile href="#lista">
                    Quiero uno de los dos lugares
                  </Button>
                  <p className="nc-t-body-m nc-muted">Programa piloto para dos inmobiliarias. Nahuel te escribe por WhatsApp.</p>
                </div>
              </div>
            </div>
          </Section>

          <Section theme="ink" className="nc-block nc-paper">
            <div className="nc-stack nc-gap-24">
              <Tag tone="accent">Programa piloto</Tag>
              <Headline size="display-l" title="el programa piloto es para" highlight="dos inmobiliarias." />
            </div>
          </Section>

          <Section id="lista" className="nc-block">
            <div className="nc-split nc-split--diag">
              <div className="nc-split__left">
                <SectionHeader title="anotate en la" highlight="lista de espera." />
              </div>
              <form className="nc-split__right nc-form nc-diag__form" noValidate onSubmit={anotarme}>
                <Field id="w-nombre" label="Tu nombre" error={erroresForm.nombre}>
                  <Input id="w-nombre" autoComplete="name" maxLength={MAX_TEXTO} value={datos.nombre} onChange={(e) => dato("nombre", e.target.value)} invalid={Boolean(erroresForm.nombre)} aria-describedby={erroresForm.nombre ? fieldHelperId("w-nombre") : undefined} />
                </Field>
                <Field id="w-inmobiliaria" label="Tu inmobiliaria" error={erroresForm.inmobiliaria}>
                  <Input id="w-inmobiliaria" autoComplete="organization" maxLength={MAX_TEXTO} value={datos.inmobiliaria} onChange={(e) => dato("inmobiliaria", e.target.value)} invalid={Boolean(erroresForm.inmobiliaria)} aria-describedby={erroresForm.inmobiliaria ? fieldHelperId("w-inmobiliaria") : undefined} />
                </Field>
                <Field id="w-whatsapp" label="Tu WhatsApp" helper="Te escribimos solo por acá. Sin spam." error={erroresForm.whatsapp}>
                  <Input id="w-whatsapp" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="Ej.: 11 5555 5555" maxLength={32} value={datos.whatsapp} onChange={(e) => dato("whatsapp", e.target.value)} invalid={Boolean(erroresForm.whatsapp)} aria-describedby={fieldHelperId("w-whatsapp")} />
                </Field>
                {/* Mail opcional (Nahuel, 20/11). */}
                <Field id="w-mail" label="Tu mail (opcional)" error={erroresForm.mail}>
                  <Input id="w-mail" type="email" inputMode="email" autoComplete="email" maxLength={MAX_MAIL} value={datos.mail} onChange={(e) => dato("mail", e.target.value)} invalid={Boolean(erroresForm.mail)} aria-describedby={erroresForm.mail ? fieldHelperId("w-mail") : undefined} />
                </Field>
                <div aria-live="polite">
                  {estado === "sending" ? <p className="nc-t-body-m nc-muted">Enviando tus datos.</p> : null}
                  {estado === "duplicate" ? <FormStatus tone="success">Ese número ya está en la lista. Nahuel te escribe por WhatsApp.</FormStatus> : null}
                </div>
                {estado === "error" ? <FormStatus tone="error">No pudimos enviar tus datos. Probá de nuevo o escribinos por Instagram.</FormStatus> : null}
                <div className="nc-stack nc-gap-12">
                  <Button type="submit" variant="accent" blockMobile disabled={estado === "sending"}>
                    Anotarme en la lista
                  </Button>
                  <p className="nc-t-body-m nc-muted">Al anotarte aceptás que te escribamos por WhatsApp. Nahuel te escribe por ahí.</p>
                </div>
                <p className="nc-t-body-m nc-muted">
                  Guardamos tus datos y tus respuestas del diagnóstico para escribirte sobre el programa piloto y para saber por dónde llegaste. No los vendemos. El píxel de Meta solo registra que te anotaste, sin tu nombre, tu WhatsApp ni tu mail. Para ver, corregir o borrar tus datos, respondé el mensaje de Nahuel o escribinos por Instagram.
                </p>
              </form>
            </div>
          </Section>
        </>
      ) : null}
    </main>
  );
}
