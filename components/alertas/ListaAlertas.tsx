"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlarmClock,
  BellOff,
  BellRing,
  ChevronRight,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Repeat,
  Send,
  Trash2,
  Users,
} from "lucide-react";

import {
  describeAvisos,
  describeRepeticion,
  fechaLegible,
  normalizaAvisos,
  proximoDesdeElPartido,
  saldriaSiSeReactiva,
  tituloLegible,
  type Alerta,
  type ContactoAgenda,
  type PartidoParaAlerta,
} from "@/lib/alertas/modelo";
import { STAFF } from "@/lib/quiniela/staff";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { comoNuestro, type PartidoCastilla } from "@/lib/castilla/calendario";
import { buscaJornada, type JornadaRival } from "@/lib/abp/jornada";
import { confirmar } from "@/lib/avisos";

/** El día del partido al que va un aviso, «AAAA-MM-DD» (el aviso más sus días). */
function diaDelPartido(aviso: Date, dias: number) {
  const dia = new Date(aviso.getTime());

  dia.setDate(dia.getDate() + dias);

  return `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, "0")}-${String(dia.getDate()).padStart(2, "0")}`;
}

/*
| Para qué partido sale el aviso (30/10/2026): «vie 6 nov» a secas no decía
| de qué partido era. Los partidos son los del calendario de BeSoccer, que
| traen local y visitante; se busca el que cae `dias` después del aviso.
*/
function partidoDelAviso(partidos: PartidoParaAlerta[], aviso: Date, dias: number) {
  const dia = new Date(aviso.getTime());

  dia.setDate(dia.getDate() + dias);

  const clave = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, "0")}-${String(dia.getDate()).padStart(2, "0")}`;
  const partido = partidos.find((p) => String(p.cuando).slice(0, 10) === clave) as (PartidoParaAlerta & Partial<PartidoCastilla>) | undefined;

  if (!partido || !partido.local || !partido.visitante) return "";

  const fecha = new Date(partido.cuando);
  const cuando = Number.isNaN(fecha.getTime())
    ? ""
    : fecha.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "");

  return `vs ${comoNuestro(partido as PartidoCastilla).rival}${cuando ? ` (${cuando})` : ""}`;
}

/*
| La regla y el partido en una sola frase (30/10/2026): «2 días antes del
| partido vs Hércules (dom 8 nov)». Antes eran dos piezas —«Sale 2 días antes
| del partido» por un lado y «· vs Hércules, dom, 8 nov» pegado a la fecha—
| que a 390 px se partían en columnas cortadas a media palabra.
*/
function reglaDelPartido(alerta: Alerta, para: string) {
  const dias = Math.max(0, Math.round(alerta.diasAntesDelPartido ?? 2));
  const regla =
    dias === 0 ? "El día del partido" : dias === 1 ? "El día antes del partido" : `${dias} días antes del partido`;

  return para ? `${regla} ${para}` : regla;
}

/** «vie 6 nov · 09:00», sin comas ni puntos de abreviatura. */
function fechaDeSalida(iso: string | null) {
  return iso ? fechaLegible(iso).replace(/,/g, "") : "";
}

/*
| «hoy a las 06:15», «mañana a las 09:00» o «el vie 13 nov · 09:00»
| (11/11/2026, fútbol): con la fecha a secas no se veía que el aviso era de
| hoy mismo y a unas horas. `ahora` viene de un efecto, nunca del render.
*/
export function cuandoRelativo(fecha: Date, ahora: number) {
  const clave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const hoy = new Date(ahora);
  const manana = new Date(ahora);

  manana.setDate(manana.getDate() + 1);

  const hora = fecha.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

  if (ahora > 0 && clave(fecha) === clave(hoy)) return `hoy a las ${hora}`;
  if (ahora > 0 && clave(fecha) === clave(manana)) return `mañana a las ${hora}`;

  return `el ${fechaDeSalida(fecha.toISOString())}`;
}

/** ¿Lleva una fecha de verdad? Vacía o ilegible, la alerta no suena. */
function fechaValida(iso: string | null | undefined) {
  return Boolean(iso) && !Number.isNaN(new Date(String(iso)).getTime());
}

/** «RMCF - caritas» -> «caritas»: todas las tareas son del club. */
function sinPrefijo(titulo: string) {
  /* 20/11/2026: con `\s` (la barra se había perdido y «RMCF - caritas» salía tal cual). */
  const limpio = titulo.trim().replace(/^RMCF\s*[-–—·:]\s*/i, "");

  return limpio || titulo.trim();
}

/** Minúsculas, sin tildes y sólo letras: «López de Lerma» -> «lopezdelerma». */
function plano(texto: string) {
  return texto
    /* NFD separa la tilde de la letra y el filtro de abajo la quita. */
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

/*
| El nombre del cuerpo técnico que corresponde a un usuario de correo
| (29/10/2026, análisis): «jlopezdelerma» es Julián López de Lerma y
| «mbarrio.trainer», Miguel Barrio. Se acepta si el usuario empieza por el
| nombre o por su inicial y lleva el primer apellido.
*/
function nombreDelStaff(usuario: string) {
  const alias = plano(usuario);

  if (alias.length < 4) return null;

  for (const persona of STAFF) {
    const partes = persona.nombre
      .split(/\s+/)
      .map(plano)
      .filter((p) => p && !["de", "del", "la", "las", "los"].includes(p));
    const [nombre, apellido] = partes;

    if (!nombre || !apellido) continue;

    if ((alias.startsWith(nombre) || alias.startsWith(nombre[0] + apellido)) && alias.includes(apellido))
      return persona.nombre;
  }

  /*
  | 14/12/2026 (fútbol y marketing: «mikelatszp → nombre»): el nombre de pila
  | entero (5 letras o más) seguido de la inicial del apellido, si sólo hay una
  | persona del staff que cuadre.
  */
  const candidatos = STAFF.filter((persona) => {
    const [nombre, apellido] = persona.nombre
      .split(/\s+/)
      .map(plano)
      .filter((p) => p && !["de", "del", "la", "las", "los"].includes(p));
    return Boolean(nombre && apellido && nombre.length >= 5 && alias.startsWith(nombre) && alias.slice(nombre.length).startsWith(apellido[0]));
  });
  if (candidatos.length === 1) return candidatos[0].nombre;

  return null;
}

/*
| Quién recibe el correo (10/11/2026, marketing): los nombres conocidos y,
| los correos sin nombre, contados («1 destinatario externo»). Antes salían
| tapados, «m•••@gmail.com», que no decía nada y parecía un fallo.
*/
export function listaDestino(destinatarios: string[], agenda: ContactoAgenda[] = []) {
  const porCorreo = new Map(
    agenda
      .filter((c) => c.nombre?.trim())
      .map((c) => [c.email.trim().toLowerCase(), c.nombre.trim()] as const),
  );
  const nombres: string[] = [];
  /* 06/12/2026 (marketing, segunda vuelta): los correos sin nombre, tal cual, para poder decir a quién va («1 externo» no lo decía). */
  const correos: string[] = [];
  let externos = 0;

  for (const d of destinatarios) {
    const nombre = porCorreo.get(d.trim().toLowerCase()) ?? nombreDelStaff(d.split("@")[0]);

    if (nombre) nombres.push(nombre);
    else if (d.trim()) {
      externos += 1;
      correos.push(d.trim());
    }
  }

  const externo = externos ? `${externos} ${externos === 1 ? "destinatario externo" : "destinatarios externos"}` : "";

  return { nombres, externos, externo, correos };
}

/** Quién recibe el correo, por nombre: «Ana, Luis y 1 destinatario externo». */
export function nombresDestino(destinatarios: string[], agenda: ContactoAgenda[] = [], completo = false) {
  /* Lo que no se reconoce se lee «V. Ceazurita»: palabras con mayúscula, la
     inicial suelta con punto y sin los números del usuario. La expresión
     había perdido su barra invertida y no partía las palabras (29/10/2026). */
  const legible = (usuario: string) =>
    usuario
      .replace(/[._\-\d]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => (p.length === 1 ? `${p.toUpperCase()}.` : p.charAt(0).toUpperCase() + p.slice(1)))
      .join(" ");

  const porCorreo = new Map(
    agenda
      .filter((c) => c.nombre?.trim())
      .map((c) => [c.email.trim().toLowerCase(), c.nombre.trim()] as const),
  );

  const conocidos = destinatarios
    .filter((d) => !d.includes("@") || porCorreo.has(d.trim().toLowerCase()) || nombreDelStaff(d.split("@")[0]))
    .map((d) => {
      const usuario = d.split("@")[0];

      return porCorreo.get(d.trim().toLowerCase()) ?? nombreDelStaff(usuario) ?? legible(usuario);
    })
    .filter(Boolean);
  const { externo } = listaDestino(destinatarios.filter((d) => d.includes("@")), agenda);
  const nombres = externo ? [...conocidos, externo] : conocidos;

  if (nombres.length === 0) return "Sin destinatarios";
  if (nombres.length === 1) return nombres[0];
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`;

  /* Completo: todos por nombre, «Ana, Luis y Marta» (30/10/2026). */
  if (completo) return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;

  return `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más`;
}

/**
 * DÓNDE SE HACE CADA TAREA (17/11/2026, los tres jueces).
 *
 * La tarjeta lleva a la pantalla en la que se hace lo que pide, leído del
 * título y del mensaje; con el rival del partido ya elegido si va atada a él.
 * Si el texto no dice nada reconocible, no sale enlace (nada inventado).
 */
export function dondeSeHace(alerta: Alerta, rival: string): { href: string; texto: string } | null {
  const t = `${alerta.titulo} ${alerta.mensaje ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const conEquipo = (ruta: string) => (rival ? `${ruta}?equipo=${encodeURIComponent(rival)}` : ruta);

  if (/\bpdf individual|\bindividual\b/.test(t)) return { href: "/individual", texto: "Abrir Individual" };
  /* Sin «11» ni «director» sueltos (17/11/2026): «17/11» o «11:00» mandaban a la pizarra. */
  /* 20/11/2026 (ronda 5, análisis): «Hacer director 11» es el once, dicho entero (no un «11» suelto). */
  if (/\bonce\b|\bxi\b|alineacion|director\s*(11|once)\b/.test(t)) return { href: "/pizarra-tactica?once=1", texto: "Abrir la pizarra táctica" };
  if (/balon parado|\babp\b|corner/.test(t)) return { href: "/abp-pizarra", texto: "Abrir la pizarra ABP" };
  if (/informe|previa|\bpost\b/.test(t)) return { href: "/microcycles", texto: "Abrir los informes" };
  if (/plan de partido/.test(t)) return { href: "/match-preparation", texto: "Abrir el plan de partido" };
  if (/rival|plantilla/.test(t)) return { href: conEquipo("/rivals"), texto: rival ? `Abrir a ${rival}` : "Abrir las plantillas rivales" };
  if (/viaje|desplazamiento|hotel|autobus/.test(t)) return { href: "/desplazamiento", texto: "Abrir el desplazamiento" };
  if (/microciclo|sesion|entrenamiento/.test(t)) return { href: "/microcycles", texto: "Abrir el microciclo" };

  /* 17/11/2026 (ronda 20, fútbol): ninguna tarjeta sin salida; la que va atada al partido, a su semana.
     20/11/2026 (ronda 4, marketing): con el día MD en el que cae. */
  if (alerta.repeticion === "partido") {
    const dias = Math.max(0, Math.round(alerta.diasAntesDelPartido ?? 2));

    return { href: "/microcycles", texto: `Ver en el microciclo · ${dias === 0 ? "MD" : `MD-${dias}`}` };
  }

  return null;
}

/**
 * Las tareas con alerta, ordenadas por lo que suena antes.
 *
 * Se usa igual en el panel del botón flotante y en la página del módulo, así
 * que no sabe nada de dónde está: recibe la lista y devuelve las acciones.
 */

interface Props {
  alertas: Alerta[];
  onEditar: (alerta: Alerta) => void;
  onEnviarAhora: (alerta: Alerta) => void;
  onAlternarActiva: (alerta: Alerta) => void;
  onBorrar: (alerta: Alerta) => void;
  /** Deshabilita los botones mientras hay una operación en vuelo. */
  ocupada: string | null;
  /** El calendario, para decir cuándo saldría una tarea silenciada al reactivarla. */
  partidos?: PartidoParaAlerta[];
  /** Se pinta la última copia: nada se edita hasta que conteste la hoja. */
  comprobando?: boolean;
  /** La agenda de la hoja: da el nombre de cada correo cuando lo tiene. */
  agenda?: ContactoAgenda[];
  /** Las jornadas de la hoja RIVALES: dan el `ID` con el que abre el plan de partido (sólo en la pantalla). */
  jornadas?: JornadaRival[];
}

export default function ListaAlertas({
  alertas,
  onEditar,
  onEnviarAhora,
  onAlternarActiva,
  onBorrar,
  ocupada,
  partidos = [],
  comprobando = false,
  agenda = [],
  jornadas = [],
}: Props) {
  /* El reloj se apunta en un efecto: mirarlo en el render es impuro. */
  const [ahora, setAhora] = useState(0);
  /* Borrar pregunta antes, con el diálogo propio: la tarea y a quién deja de avisar (27/11/2026, ronda 11). */
  const pideBorrar = async (alerta: Alerta) => {
    const sigue = await confirmar({
      titulo: `¿Borrar «${tituloLegible(sinPrefijo(alerta.titulo))}»?`,
      texto: `Dejará de avisar a ${nombresDestino(alerta.destinatarios, agenda, true)} y desaparece de la hoja. No se puede deshacer.`,
      aceptar: "Borrar",
      peligro: true,
    });
    if (sigue) onBorrar(alerta);
  };
  /* La tarjeta con el menú «⋯» abierto y la que enseña todos sus destinatarios. */
  const [menu, setMenu] = useState<string | null>(null);
  const [destinosAbiertos, setDestinosAbiertos] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  if (!alertas.length) {
    return (
      <div className="rounded-3xl border border-dashed border-white/10 px-6 py-10 text-center">
        <AlarmClock className="mx-auto h-7 w-7 text-white/20" aria-hidden />

        <p className="mt-3 text-sm text-white/50">
          Crea la primera tarea con alerta y el correo saldrá solo el día que elijas.
        </p>
      </div>
    );
  }

  /* Las apagadas al final; entre las vivas, la que antes suena arriba. */
  const ordenadas = [...alertas].sort((a, b) => {
    if (a.activa !== b.activa) return a.activa ? -1 : 1;

    /* Las que no tienen fecha, detrás de las que sí (19/10/2026): una cadena
       vacía se ordenaba la primera y la lista abría con una que no va a sonar. */
    const sinA = !fechaValida(a.proximoEnvio);
    const sinB = !fechaValida(b.proximoEnvio);

    if (sinA !== sinB) return sinA ? 1 : -1;

    return String(a.proximoEnvio).localeCompare(String(b.proximoEnvio));
  });

  const vivas = ordenadas.filter((a) => a.activa);

  /* Las silenciadas, por cuándo saldrían al reactivarlas: la próxima primero y
     las que no tienen fecha al final. */
  const cuandoSaldria = (a: Alerta): number => {
    if (ahora === 0) return Infinity;

    const s = saldriaSiSeReactiva(a, partidos, new Date(ahora));

    if (s) return s.cuando.getTime();

    const t = fechaValida(a.proximoEnvio) ? new Date(a.proximoEnvio).getTime() : NaN;

    return Number.isFinite(t) && t > ahora ? t : Infinity;
  };

  const todasSilenciadas = ordenadas
    .filter((a) => !a.activa)
    .sort((a, b) => cuandoSaldria(a) - cuandoSaldria(b));

  /* Caducadas (29/10/2026, análisis): silenciadas que ya no saldrían aunque se
     reactivaran —«Avisar a Mikel», enviada por última vez en agosto—. Van
     aparte y plegadas para que no se mezclen con las que sí volverían. */
  const caducada = (a: Alerta) => ahora > 0 && cuandoSaldria(a) === Infinity;
  const silenciadas = todasSilenciadas.filter((a) => !caducada(a));
  const caducadas = todasSilenciadas.filter(caducada);
  /*
  | 27/12/2026 (análisis, sigue de la ronda anterior): «Darle fecha nueva» no
  | proponía fecha. Se propone la del próximo partido a sus días (MD-2 si no
  | va atada al partido), a la hora que tenía, y el editor se abre con ella.
  */
  const propuestaCaducada = (a: Alerta): { alerta: Alerta; texto: string } | null => {
    if (ahora === 0 || partidos.length === 0) return null;
    const dias = Math.max(0, Math.round(a.repeticion === "partido" ? (a.diasAntesDelPartido ?? 2) : 2));
    const previa = new Date(a.proximoEnvio);
    const hora = Number.isNaN(previa.getTime()) ? { horas: 9, minutos: 0 } : { horas: previa.getHours(), minutos: previa.getMinutes() };
    const cuando = proximoDesdeElPartido(partidos, dias, hora, new Date(ahora));
    if (!cuando) return null;
    const dia = cuando.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).replace(/\./g, "").replace(",", "");
    return { alerta: { ...a, proximoEnvio: cuando.toISOString() }, texto: `Pasar al ${dia} (${dias === 0 ? "MD" : `MD-${dias}`})` };
  };
  const editaCaducada = (a: Alerta) => onEditar(propuestaCaducada(a)?.alerta ?? a);

  const archivoCaducadas =
    ahora > 0 &&
    caducadas.length > 0 &&
    caducadas.every((a) => fechaValida(a.ultimoEnvio) && ahora - new Date(a.ultimoEnvio ?? "").getTime() > 30 * 86_400_000);

  const gruposSilenciadas = silenciadas.reduce<{ clave: string; partido: string; fecha: string; alertas: Alerta[] }[]>((grupos, a) => {
    const s = a.repeticion === "partido" && ahora > 0 ? saldriaSiSeReactiva(a, partidos, new Date(ahora)) : null;
    const partido = s ? partidoDelAviso(partidos, s.cuando, s.dias) : "";
    const grupo = grupos.find((g) => g.partido === partido);

    if (grupo) grupo.alertas.push(a);
    else grupos.push({ clave: partido || "otras", partido, fecha: s ? diaDelPartido(s.cuando, s.dias) : "", alertas: [a] });

    return grupos;
  }, []);

  const pinta = (alerta: Alerta, sinRegla = false) => {
        const bloqueada = comprobando || ocupada === alerta.id;

        /* Se pintaba en minúsculas tal cual se apuntó, y el cuerpo repetía el
           título cuando sólo se había escrito uno. */
        const frase = tituloLegible;
        /* Sin el prefijo «RMCF -» (10/11/2026): todas son del club y lo repetían. */
        const titulo = frase(sinPrefijo(alerta.titulo));
        const mensaje = alerta.mensaje?.trim() ?? "";
        const repiteTitulo =
          mensaje.toLowerCase() === alerta.titulo.trim().toLowerCase();

        /* El rival del partido al que va atada (si va), para abrir lo que pide con él ya elegido. */
        const rivalDeLaTarea = (() => {
          if (alerta.repeticion !== "partido" || ahora === 0) return "";

          const dias = Math.max(0, Math.round(alerta.diasAntesDelPartido ?? 2));
          const s =
            alerta.activa && fechaValida(alerta.proximoEnvio)
              ? { cuando: new Date(alerta.proximoEnvio), dias }
              : saldriaSiSeReactiva(alerta, partidos, new Date(ahora));

          return s ? /^vs (.+?)(?: \(|$)/.exec(partidoDelAviso(partidos, s.cuando, s.dias))?.[1] ?? "" : "";
        })();
        const destinoTarea = dondeSeHace(alerta, rivalDeLaTarea);

        return (
          <article
            key={alerta.id}
            /* 20/11/2026: la línea de la semana del partido salta aquí. */
            id={`alerta-${alerta.id}`}
            /* Columna flexible y las acciones al pie: todas las tarjetas de una
               fila miden lo mismo, con descripción o sin ella (30/10/2026). */
            className={`flex h-full flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-4 transition ${
              alerta.activa ? "" : "opacity-75"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-semibold leading-snug text-white">
                  {titulo}
                </h3>

                {mensaje && !repiteTitulo && (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-white/60">
                    {frase(mensaje)}
                  </p>
                )}
              </div>

              {/* 11/11/2026 (fútbol): fuera la campana de la esquina; repetía «Reactivar» (y «Silenciar», que está en «⋯»). */}
            </div>

            {/* ------------------- DATOS ------------------- */}

            {/*
              30/10/2026: la fecha de salida, en negrita y en su propia línea,
              es el dato principal; debajo, en una frase que fluye, la regla y el
              partido («2 días antes del partido vs Hércules (dom 8 nov)»).
              Antes eran piezas `inline-flex` sueltas que en el móvil se partían
              en tres columnas cortadas. Letra a 13 px.
            */}
            {(() => {
              const diasPartido = Math.max(0, Math.round(alerta.diasAntesDelPartido ?? 2));
              let principal: React.ReactNode;
              let regla: string | null =
                alerta.repeticion === "una-vez" ? null : describeRepeticion(alerta);

              if (!alerta.activa) {
                /* «Saldría» solo con fecha futura: una pasada es un resto de
                   cuando estaba viva, no un dato. */
                const futura =
                  fechaValida(alerta.proximoEnvio) &&
                  ahora > 0 &&
                  new Date(alerta.proximoEnvio).getTime() > ahora;

                const saldria =
                  ahora > 0 ? saldriaSiSeReactiva(alerta, partidos, new Date(ahora)) : null;

                /*
                  27/11/2026 (análisis, ronda 11): el desenlace en una sola
                  línea —«Saldría el vie 4 dic · 09:00 · 2 días antes del
                  partido»—, sin el «Si la reactivas…» ni la regla repetida en
                  otro renglón (el partido y su rival ya van en la cabecera del
                  grupo; si el grupo dice la regla, tampoco se repite).
                */
                if (saldria) {
                  const corta = alerta.repeticion === "partido" && !sinRegla ? reglaDelPartido(alerta, "").toLowerCase() : "";
                  principal = (
                    <>
                      Saldría{" "}
                      <b className="font-semibold text-white/90">{cuandoRelativo(saldria.cuando, ahora)}</b>
                      {corta ? ` · ${corta}` : ""}
                    </>
                  );

                  if (alerta.repeticion === "partido") regla = null;
                } else if (futura) {
                  principal = (
                    <>
                      Saldría{" "}
                      <b className="font-semibold text-white/90">{cuandoRelativo(new Date(alerta.proximoEnvio), ahora)}</b>
                    </>
                  );
                } else if (alerta.envios > 0 && fechaValida(alerta.ultimoEnvio)) {
                  /* 11/11/2026 (marketing): la caducada dice desde cuándo y por qué. */
                  /* 20/11/2026 (ronda 4, análisis): y la causa, sin abrir nada. */
                  principal = caducada(alerta)
                    ? `Caducada: ${
                        alerta.repeticion === "una-vez" ? "era de una sola vez y ya salió" : "su fecha ya pasó"
                      } (última vez, el ${fechaDeSalida(alerta.ultimoEnvio)})`
                    : `Silenciada · enviada por última vez el ${fechaDeSalida(alerta.ultimoEnvio)}`;
                } else {
                  principal =
                    alerta.repeticion === "partido"
                      ? "Silenciada: reactívala para fijar el próximo aviso"
                      : "Silenciada: no se enviará hasta reactivarla";
                }
              } else if (fechaValida(alerta.proximoEnvio)) {
                if (ahora > 0 && new Date(alerta.proximoEnvio).getTime() < ahora) {
                  principal = (
                    <b className="font-semibold text-red-300">
                      Debería haber salido el {fechaDeSalida(alerta.proximoEnvio)}
                    </b>
                  );
                } else {
                  principal = (
                    <>
                      Sale{" "}
                      <b className="font-semibold text-white/90">{cuandoRelativo(new Date(alerta.proximoEnvio), ahora)}</b>
                    </>
                  );

                  if (alerta.repeticion === "partido")
                    regla = reglaDelPartido(
                      alerta,
                      partidoDelAviso(partidos, new Date(alerta.proximoEnvio), diasPartido),
                    );
                }
              } else {
                /* Una activa sin fecha no suena, y eso hay que decirlo. La que
                   va atada al partido la recibe sola al abrir esta pantalla
                   cuando el calendario tenga partido por delante (19/10/2026). */
                principal =
                  alerta.repeticion === "partido"
                    ? "Sin fecha: espera a que haya próximo partido en el calendario"
                    : "Sin fecha: no sonará hasta que la edites";
              }

              const todos = nombresDestino(alerta.destinatarios, agenda, true);
              /* Dos nombres a la vista y «+N» que despliega el resto (10/11/2026). */
              const destino = listaDestino(alerta.destinatarios, agenda);
              /* 06/12/2026 (marketing): el correo de fuera, tal cual, en vez de «1 destinatario externo». */
              const piezas = [...destino.nombres, ...destino.correos];
              const abiertos = destinosAbiertos === alerta.id;
              /* 20/11/2026 (ronda 7, fútbol y marketing): hasta cuatro, todos por su nombre («y 1 más» no decía a quién llega). */
              const visibles = abiertos || piezas.length <= 4 ? piezas : piezas.slice(0, 3);
              const resto = piezas.length - visibles.length;

              return (
                <div className="mb-3 mt-3 space-y-1.5 text-[13px] leading-relaxed text-white/60">
                  {/*
                    20/11/2026 (ronda 4, análisis): cuándo sale y su regla en una
                    sola línea —«sale el vie 27 nov · 09:00 · 2 días antes del
                    partido vs Rayo Majadahonda»—, con el rival abriendo su
                    plantilla ya elegida (marketing).
                  */}
                  <p>
                    {regla && !sinRegla && alerta.repeticion !== "partido" ? (
                      <Repeat className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px" aria-hidden />
                    ) : (
                      <AlarmClock className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px" aria-hidden />
                    )}
                    {principal}
                    {/* 20/11/2026 (ronda 7, marketing): la fecha de salida es el dato principal; la regla y el partido, en su renglón. */}
                    {regla && !sinRegla ? (
                      <span className="mt-0.5 block pl-5">
                        {(() => {
                          const texto = regla;
                          const marca = rivalDeLaTarea ? `vs ${rivalDeLaTarea}` : "";
                          const i = marca ? texto.indexOf(marca) : -1;

                          if (i < 0) return texto;

                          return (
                            <>
                              {texto.slice(0, i)}vs{" "}
                              <Link
                                href={`/rivals?equipo=${encodeURIComponent(rivalDeLaTarea)}`}
                                className="font-semibold text-white/85 underline decoration-white/30 underline-offset-2 hover:text-[#C8A96B] hover:decoration-[#C8A96B]"
                              >
                                {rivalDeLaTarea}
                              </Link>
                              {texto.slice(i + marca.length)}
                            </>
                          );
                        })()}
                      </span>
                    ) : null}
                  </p>

                  {/* Los destinatarios, todos y por nombre: «Víctor Cea y 1 más» no decía quién (30/10/2026). */}
                  <p title={todos} className="[overflow-wrap:anywhere]">
                    <Users className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px" aria-hidden />
                    {piezas.length
                      ? resto > 0 || visibles.length < 2
                        ? visibles.join(", ")
                        : `${visibles.slice(0, -1).join(", ")} y ${visibles[visibles.length - 1]}`
                      : "Sin destinatarios"}
                    {resto > 0 ? " " : ""}
                    {resto > 0 ? (
                      <button
                        type="button"
                        onClick={() => setDestinosAbiertos(alerta.id)}
                        /* Al pasar por encima ya dice quién falta (11/11/2026). */
                        title={piezas.slice(visibles.length).join(", ")}
                        className="ml-1.5 inline-flex min-h-7 items-center rounded-full border border-white/20 px-2 text-[12.5px] font-semibold text-white/80 underline-offset-2 hover:text-white hover:underline"
                        aria-label={`Ver también a ${piezas.slice(visibles.length).join(", ")}`}
                      >
                        y {resto} más
                      </button>
                    ) : null}
                  </p>

                  {(normalizaAvisos(alerta.avisos).length > 0 ||
                    alerta.adjuntos.length > 0 ||
                    (alerta.envios > 0 && (alerta.activa || !fechaValida(alerta.ultimoEnvio)))) && (
                    <p className="flex flex-wrap gap-x-3 gap-y-1">
                      {normalizaAvisos(alerta.avisos).length > 0 && (
                        <span title="Campanadas de la cita que va adjunta al correo">
                          <BellRing className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px" aria-hidden />
                          {describeAvisos(alerta)}
                        </span>
                      )}

                      {alerta.adjuntos.length > 0 && (
                        <span>
                          <Paperclip className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px" aria-hidden />
                          {alerta.adjuntos.length} {alerta.adjuntos.length === 1 ? "adjunto" : "adjuntos"}
                        </span>
                      )}

                      {alerta.envios > 0 && (alerta.activa || !fechaValida(alerta.ultimoEnvio)) && (
                        <span>
                          {alerta.envios === 1 ? "Enviada 1 vez" : `Enviada ${alerta.envios} veces`}
                          {fechaValida(alerta.ultimoEnvio) && ` · la última, ${fechaDeSalida(alerta.ultimoEnvio)}`}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* ------------------ ACCIONES ----------------- */}

            {/* 27/11/2026 (análisis y marketing, ronda 11): «Borrar» pregunta con el diálogo propio (lib/avisos), con la tarea y a quién deja de avisar. */}
            {(
            /*
            | 10/11/2026 (análisis y marketing): una acción principal por tarjeta
            | —«Reactivar» en la silenciada, «Editar y ponerle fecha» en la
            | caducada, «Editar» en la viva— y el resto en «⋯». «Borrar» ya no
            | queda al lado de «Reactivar» y sigue pidiendo confirmación.
            */
            <div className="mt-auto border-t border-white/[0.06] pt-2">
              {/* 20/11/2026 (ronda 4, fútbol): en una sola fila; en el móvil «⋯» se quedaba solo en otra. */}
              <div className="flex flex-nowrap items-center gap-x-1">
                {!alerta.activa && !caducada(alerta) ? (
                  <button
                    type="button"
                    onClick={() => onAlternarActiva(alerta)}
                    disabled={bloqueada}
                    /* 17/12/2026 (estilo visual común): neutro; el único oro de la pantalla es «Revisar y reactivar». */
                    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#C8A96B]/50 px-3.5 py-1.5 text-[13px] font-semibold text-white/85 transition hover:bg-[#C8A96B]/10 disabled:opacity-40"
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden />
                    Reactivar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => (caducada(alerta) ? editaCaducada(alerta) : onEditar(alerta))}
                    disabled={bloqueada}
                    className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition disabled:opacity-40 ${
                      caducada(alerta)
                        ? "bg-[#C8A96B] font-semibold text-[#0B0F14] hover:brightness-110"
                        : "border border-white/15 font-medium text-white/80 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    {caducada(alerta) ? propuestaCaducada(alerta)?.texto ?? "Darle nueva fecha" : "Editar"}
                  </button>
                )}

                {/* 20/11/2026 (ronda 7, fútbol): la caducada, con «Borrar» a la vista junto a «Darle nueva fecha» (pide confirmación igual). */}
                {caducada(alerta) ? (
                  <button
                    type="button"
                    onClick={() => void pideBorrar(alerta)}
                    disabled={bloqueada}
                    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    Borrar
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setMenu((m) => (m === alerta.id ? null : alerta.id))}
                  disabled={bloqueada}
                  aria-expanded={menu === alerta.id}
                  aria-label="Más acciones"
                  title="Más acciones"
                  className="ml-auto inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full text-white/60 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden />
                </button>
              </div>

              {/* 17/11/2026: a un toque, la pantalla donde se hace lo que pide la tarea.
                  20/11/2026 (ronda 7, fútbol): en su renglón, a todo el ancho, debajo del botón (a 390 px ocupaba tres renglones al lado de «Reactivar»). */}
              {destinoTarea && (
                <Link
                  href={destinoTarea.href}
                  className="mt-1 flex min-h-10 w-full min-w-0 items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-[13px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
                >
                  <span className="min-w-0 truncate">{destinoTarea.texto}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </Link>
              )}

              {/* 27/11/2026 (análisis y marketing, ronda 11): la tarea atada al partido, también con el ABP del rival ya elegido y su día del microciclo. */}
              {rivalDeLaTarea ? (
                <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 px-2.5">
                  <Link
                    href={`/scout-rival-abp?equipo=${encodeURIComponent(rivalDeLaTarea)}`}
                    className="inline-flex min-h-9 items-center gap-0.5 text-[12.5px] font-medium underline-offset-2 hover:underline"
                    style={{ color: "var(--rmcf-gold-ink)" }}
                  >
                    {`ABP de ${rivalDeLaTarea}`}
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  </Link>
                  {destinoTarea?.href !== "/microcycles" ? (
                    <Link
                      href="/microcycles"
                      className="inline-flex min-h-9 items-center gap-0.5 text-[12.5px] font-medium underline-offset-2 hover:underline"
                      style={{ color: "var(--rmcf-gold-ink)" }}
                    >
                      {(() => {
                        const dias = Math.max(0, Math.round(alerta.diasAntesDelPartido ?? 2));
                        return `Microciclo · ${dias === 0 ? "MD" : `MD-${dias}`}`;
                      })()}
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              ) : null}

              {menu === alerta.id && (
                <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 rounded-2xl bg-white/[0.03] p-1">
                  {!alerta.activa && !caducada(alerta) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        onEditar(alerta);
                      }}
                      disabled={bloqueada}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] text-white/70 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Editar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenu(null);
                      onEnviarAhora(alerta);
                    }}
                    disabled={bloqueada}
                    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] text-white/70 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    Enviar ahora
                  </button>

                  {alerta.activa && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        onAlternarActiva(alerta);
                      }}
                      disabled={bloqueada}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] text-white/70 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <BellOff className="h-3.5 w-3.5" aria-hidden />
                      Silenciar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenu(null);
                      void pideBorrar(alerta);
                    }}
                    disabled={bloqueada}
                    className="ml-auto inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] text-red-300/80 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    Borrar…
                  </button>
                </div>
              )}
            </div>
            )}
          </article>
        );
  };

  return (
    <div className="space-y-2.5 @3xl:grid @3xl:grid-cols-2 @6xl:grid-cols-3 @3xl:items-stretch @3xl:gap-2.5 @3xl:space-y-0">
      {vivas.map((alerta) => pinta(alerta))}

      {/* Las silenciadas no suenan: se apartan para que la lista diga lo que
          sí va a salir. */}
      {silenciadas.length > 0 && (
        /* 05/12/2026 (fútbol y marketing): plegada siempre. Los mismos correos ya salen en la línea de la
           semana y en el aviso «Revisar y reactivar»; tocar uno en la línea abre esto y resalta su tarjeta. */
        <details className="group pt-1 @3xl:col-span-2 @6xl:col-span-3">
          {/* 06/12/2026 (fútbol, segunda vuelta): con su triángulo, para que se vea que se despliega (el `flex` quitaba el del navegador). */}
          {/* 11/12/2026 (jueces: «repite las tarjetas de la semana»): ya no se anuncia como otra lista, sino como lo que añade —editar texto y destinatarios, y los enlaces del partido—; botón con su contador. */}
          {/* 14/12/2026 (fútbol): en 390 px se partía en dos columnas; el texto secundario fluye debajo. */}
          <summary className="inline-flex min-h-10 max-w-full cursor-pointer select-none list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-2xl border border-white/12 bg-white/[0.03] px-3.5 py-2 text-[13px] font-semibold text-white/75 transition hover:text-white [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
            {/* 17/12/2026 (estilo visual común): sólo el título con su cifra; lo que añade, al pasar el ratón. */}
            <span title="Texto, a quién va y enlaces del partido">{"Editar las silenciadas "}<span className="font-mono tabular-nums">{`(${silenciadas.length})`}</span></span>
            <span className="sr-only">: texto, a quién va y enlaces del partido</span>
          </summary>

          {/* Agrupadas por partido (10/11/2026, análisis), ya en orden de salida. */}
          {gruposSilenciadas.map((g) => {
            /* 17/11/2026 (ronda 20, marketing): si todas salen los mismos días antes, la regla va una vez, arriba. */
            const dias = new Set(g.alertas.map((a) => (a.repeticion === "partido" ? Math.max(0, Math.round(a.diasAntesDelPartido ?? 2)) : -1)));
            const reglaComun = g.partido && dias.size === 1 && !dias.has(-1) && g.alertas.length > 1 ? reglaDelPartido(g.alertas[0], "") : "";

            return (
            <div key={g.clave} className="mt-2">
              {gruposSilenciadas.length > 1 || g.partido ? (
                <p className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/55">
                  {g.partido ? `Partido ${g.partido}` : "Sin partido"}
                  {/* 27/11/2026 (marketing, ronda 11): sin el «·» inicial, que quedaba suelto al partir la línea. */}
                  {reglaComun ? <span className="text-[12.5px] font-medium normal-case tracking-normal text-white/65">Salen {reglaComun.charAt(0).toLowerCase()}{reglaComun.slice(1)}</span> : null}
                  {/* 16/11/2026 (fútbol y marketing): a un toque, lo que la tarea prepara, con el rival ya elegido. */}
                  {(() => {
                    const rival = /^vs (.+?)(?: \(|$)/.exec(g.partido)?.[1];

                    /* 20/11/2026 (ronda 7, marketing y análisis): «Abrir a Rayo» no decía qué abría. Ahora su plan de partido (con ?rival= de la hoja RIVALES) y su plantilla, cada uno con su nombre. */
                    const id = rival ? buscaJornada(jornadas, { rival, fecha: g.fecha })?.id ?? "" : "";
                    const chip =
                      "inline-flex min-h-9 items-center gap-1 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12.5px] font-semibold normal-case tracking-normal text-[#C8A96B] transition hover:bg-[#C8A96B]/20";

                    return rival ? (
                      <>
                        {id ? (
                          <Link href={`/match-preparation?rival=${encodeURIComponent(id)}`} className={chip}>
                            Ver el plan del partido vs {rival}
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        ) : null}
                        <Link href={`/rivals?equipo=${encodeURIComponent(rival)}`} className={chip}>
                          {/* 27/11/2026 (fútbol, ronda 9): «Su plantilla» quedaba descolgado; con el nombre del rival. */}
                          {`Plantilla de ${rival}`}
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </>
                    ) : null;
                  })()}
                </p>
              ) : null}
              <div className="space-y-2.5 @3xl:grid @3xl:grid-cols-2 @6xl:grid-cols-3 @3xl:items-stretch @3xl:gap-2.5 @3xl:space-y-0">
                {g.alertas.map((alerta) => pinta(alerta, Boolean(reglaComun)))}
              </div>
            </div>
            );
          })}
        </details>
      )}

      {caducadas.length > 0 && (
        /* Abierta (07/11/2026, marketing y análisis): plegada en una línea larga parecía un error. */
        /* 17/11/2026 (análisis): si todas llevan más de 30 días caducadas, plegadas: ya no hacen ruido. */
        /* 20/11/2026 (ronda 4, marketing): plegadas fuera de la vista principal; el
           resumen ya dice cuáles, por qué y desde cuándo, y el aviso de arriba las cuenta. */
        /* 20/11/2026 (ronda 7, marketing; y la ronda 5, análisis: «que no quede plegada»): abierta, con «Darle nueva fecha» y «Borrar» en su tarjeta. */
        /* 27/11/2026 (marketing, ronda 11): si todas caducaron hace más de 30 días, van a un cajón «Archivo» plegado, con su fecha y «no volverá a salir»: en la primera pantalla parecían un error. */
        <details className="group pt-1 @3xl:col-span-2 @6xl:col-span-3" open={!archivoCaducadas}>

          {/* 30/10/2026: el porqué y cuáles, en el propio título plegado; sin
              abrirlo, «Caducadas (1)» parecía un error. */}
          {/* 10/11/2026: «Caducadas (1)» y, en cada tarjeta, su fecha y «Editar y ponerle fecha»; la explicación larga sobraba. */}
          {/* 11/12/2026 (jueces): el mismo icono que «Silenciadas» y el contador en un botón; la acción, dicha. */}
          {/* 14/12/2026 (análisis y marketing): «Darle fecha nueva» en la misma línea, sin abrir el cajón. */}
          <summary className="flex cursor-pointer select-none list-none flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl px-2 py-2 text-[13px] leading-relaxed text-white/60 transition hover:text-white [&::-webkit-details-marker]:hidden">
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.03] px-3.5 font-semibold text-white/80">
              <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
              {archivoCaducadas ? `Archivo (${caducadas.length})` : `Caducadas (${caducadas.length})`}
            </span>
            {/* 17/12/2026 (estilo visual común): el estado en una Pastilla y la frase larga, al ⓘ (tocarlo no pliega el cajón). */}
            <Pastilla color={ESTADO.neutro}>{caducadas.length === 1 ? "caducada" : "caducadas"}</Pastilla>
            <span onClick={(e) => e.preventDefault()} className="inline-flex">
            <InfoTip etiqueta="Qué son las caducadas">
            {caducadas
              .map((a) => `«${tituloLegible(sinPrefijo(a.titulo))}»${fechaValida(a.ultimoEnvio) ? ` (salió el ${fechaDeSalida(a.ultimoEnvio)})` : ""}`)
              .join(", ")}
            {" · "}
            {archivoCaducadas
              ? caducadas.length === 1
                ? "caducó hace más de 30 días y no volverá a salir si no le das fecha nueva"
                : "caducaron hace más de 30 días y no volverán a salir si no les das fecha nueva"
              : caducadas.length === 1
                ? "su fecha ya pasó: necesita una nueva"
                : "sus fechas ya pasaron: necesitan una nueva"}
            .
            </InfoTip>
            </span>
            {caducadas.length === 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  editaCaducada(caducadas[0]);
                }}
                className="ml-1 inline-flex min-h-10 items-center gap-1 rounded-full border border-[#C8A96B]/50 px-3 text-[13px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
              >
                {propuestaCaducada(caducadas[0])?.texto ?? "Darle fecha nueva"}
              </button>
            ) : null}
          </summary>

          <div className="mt-2 space-y-2.5 @3xl:grid @3xl:grid-cols-2 @6xl:grid-cols-3 @3xl:items-stretch @3xl:gap-2.5 @3xl:space-y-0">
            {caducadas.map((alerta) => pinta(alerta))}
          </div>

        </details>
      )}
    </div>
  );
}
