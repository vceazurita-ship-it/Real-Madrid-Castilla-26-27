"use client";

/**
 * Editor de un trabajo de balón parado del microciclo.
 *
 * Se abre desde la casilla de un día. Todo lo que define el trabajo cabe en
 * una pantalla y sin scroll en tablet, que es donde se rellena: los ejes son
 * conmutadores de un toque y las escalas, botoneras del 1 al 10. Un
 * desplegable por campo obligaría a tres toques por decisión.
 */

import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Button, Dialog, TextArea, sePuedeDescartar } from "@/components/abp/ui";
import { Explicativo, useTextosExplicativos } from "@/components/ui/textos-analisis";
import { porqueDe } from "@/lib/abp/semana-revision";
import { criterioDe, criteriosDe } from "@/lib/abp/criterios";
import { chipInk } from "@/lib/theme";
import {
  ASPECTOS_POR_GRUPO,
  DIAS,
  LADOS,
  LADO_LABEL,
  MEDIOS,
  MOMENTOS,
  ROLES,
  aspectosDe,
  cargaCognitiva,
  cargaCondicional,
  etiquetaTrabajo,
  ladosDe,
  type AbpLado,
  type AbpMedio,
  type AbpMomento,
  type AbpRol,
  type AspectoKey,
  type DiaKey,
  type Trabajo,
} from "@/lib/abp/microciclo";

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

/** Conmutador ancho: los ejes del trabajo se eligen de un toque. */
function Conmutador<T extends string>({
  label,
  options,
  value,
  onChange,
  colorOf,
}: {
  label: string;
  /** `detalle` va en un segundo renglón pequeño: el MD de cada día. */
  options: { key: T; label: string; detalle?: string }[];
  value: T;
  onChange: (key: T) => void;
  colorOf?: (key: T) => string;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
        {label}
      </p>

      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((option) => {
          const activo = option.key === value;
          const color = colorOf?.(option.key) ?? "#C8A96B";

          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onChange(option.key)}
              aria-pressed={activo}
              /* El apagado va por clase, no por `style`: así la tabla de
                 equivalencias del modo día lo puede traducir. En blanco fijo
                 desaparecía sobre el panel claro. */
              className={`truncate rounded-xl border px-2 py-2 text-xs font-medium transition ${
                activo ? "" : "text-white/55"
              }`}
              style={
                activo
                  ? {
                      borderColor: chipInk(color),
                      backgroundColor: `${color}22`,
                      color: chipInk(color),
                    }
                  : undefined
              }
            >
              {option.label}

              {option.detalle && (
                <span className="block truncate text-[9px] font-semibold uppercase tracking-wide opacity-60">
                  {option.detalle}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Escala del 1 al 10 con un botón por valor.
 *
 * El 0 no es un valor de la escala: significa «no lo he valorado», y por eso
 * se sale volviendo a pulsar el número marcado en vez de con un botón aparte.
 */
function Escala({
  label,
  value,
  onChange,
  hint,
  color,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  color: string;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/40">
          {label}
        </p>

        <p className="text-[11px] tabular-nums text-white/45">
          {value > 0 ? `${value}/10` : ""}
        </p>
      </div>

      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, index) => index + 1).map((n) => {
          const activo = value >= n;

          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(value === n ? 0 : n)}
              aria-label={`${label} ${n}`}
              aria-pressed={value === n}
              className={`h-8 rounded-lg border text-[11px] font-medium tabular-nums transition ${
                activo ? "" : "text-white/40"
              }`}
              style={
                activo
                  ? {
                      borderColor: chipInk(color),
                      backgroundColor: `${color}26`,
                      color: chipInk(color),
                    }
                  : undefined
              }
            >
              {n}
            </button>
          );
        })}
      </div>

      {hint && <p className="mt-1 text-[10px] text-white/30">{hint}</p>}
    </div>
  );
}

/**
 * Selector de aspectos: se pueden marcar varios.
 *
 * Era un desplegable de uno. Una misma rutina trabaja a menudo dos cosas a la
 * vez —el córner directo y el indirecto, la falta lateral y el libre dentro
 * del área— y partirla en dos fichas duplicaba los minutos de la sesión. Con
 * botonera se ve de un vistazo qué está marcado, que en un `<select multiple>`
 * no se ve, y se marca de un toque, que es como se rellena esto en tablet.
 */
function AspectoPicker({
  value,
  onChange,
}: {
  value: AspectoKey[];
  onChange: (value: AspectoKey[]) => void;
}) {
  const alterna = (clave: AspectoKey) => {
    if (value.includes(clave)) {
      /* Nunca se queda sin ninguno: sin aspecto, la tarea no se puede cruzar
         con competición ni tiene nombre que pintar. */
      if (value.length === 1) return;

      onChange(value.filter((item) => item !== clave));

      return;
    }

    onChange([...value, clave]);
  };

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/40">
          Aspectos que trabaja
        </p>

        <p className="text-[11px] tabular-nums text-white/45">
          {value.length === 1 ? "1 aspecto" : `${value.length} aspectos`}
        </p>
      </div>

      <div className="space-y-2.5">
        {ASPECTOS_POR_GRUPO.map((grupo) => (
          <div key={grupo.grupo} className="min-w-0">
            <p className="mb-1 text-[9px] uppercase tracking-[0.18em] text-white/25">
              {grupo.label}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {grupo.aspectos.map((aspecto) => {
                const activo = value.includes(aspecto.key);

                return (
                  <button
                    key={aspecto.key}
                    type="button"
                    onClick={() => alterna(aspecto.key)}
                    aria-pressed={activo}
                    title={
                      activo && value.length === 1
                        ? "Una tarea necesita al menos un aspecto"
                        : aspecto.label
                    }
                    className={`rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                      activo
                        ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                        : "border-white/12 text-white/50 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    {aspecto.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Selector de lado: se pueden marcar los dos.
 *
 * Era un conmutador de uno. Una rutina de córner se monta a menudo con los
 * dos equipos dentro —se ataca y se defiende la misma jugada— y marcar sólo
 * uno contaba la mitad de lo que se hizo en el campo; montar dos fichas, el
 * doble de minutos. Los minutos de una tarea con los dos lados se reparten
 * entre ellos en el reparto y en el cruce con competición.
 */
function LadoPicker({
  value,
  onChange,
}: {
  value: AbpLado[];
  onChange: (value: AbpLado[]) => void;
}) {
  const alterna = (clave: AbpLado) => {
    if (value.includes(clave)) {
      /* Nunca se queda sin ninguno: una tarea sin lado no se puede cruzar. */
      if (value.length === 1) return;

      onChange(value.filter((item) => item !== clave));

      return;
    }

    /* En el orden del catálogo, para que la ficha se lea siempre igual. */
    onChange(LADOS.filter((lado) => lado.key === clave || value.includes(lado.key)).map((lado) => lado.key));
  };

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/40">
          Lado
        </p>

        <p className="text-[11px] text-white/45">
          {value.length > 1 ? "los dos" : LADO_LABEL[value[0]]}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {LADOS.map((lado) => {
          const activo = value.includes(lado.key);

          return (
            <button
              key={lado.key}
              type="button"
              onClick={() => alterna(lado.key)}
              aria-pressed={activo}
              title={
                activo && value.length === 1
                  ? "Una tarea necesita al menos un lado"
                  : `Trabajo ${lado.label.toLowerCase()}`
              }
              className={`truncate rounded-xl border px-2 py-2 text-xs font-medium transition ${
                activo ? "" : "text-white/55"
              }`}
              style={
                activo
                  ? {
                      borderColor: chipInk(lado.color),
                      backgroundColor: `${lado.color}22`,
                      color: chipInk(lado.color),
                    }
                  : undefined
              }
            >
              {lado.label}
            </button>
          );
        })}
      </div>

      {value.length > 1 && (
        <p className="mt-1.5 text-[10px] leading-relaxed text-white/30">
          La tarea se ataca y se defiende a la vez: sus minutos se reparten
          entre los dos lados en el reparto de la semana y en el cruce.
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  DIÁLOGO                                                            */
/* ------------------------------------------------------------------ */

export function TrabajoDialog({
  trabajo,
  dia,
  dias,
  nuevo,
  onGuardar,
  onBorrar,
  onCerrar,
}: {
  trabajo: Trabajo;
  dia: DiaKey;
  /**
   * Los días de ESTE microciclo, en su orden, con su fecha y su MD («Vie 23 ·
   * MD-2»). Sin ellos, la semana natural de lunes a domingo, que en un
   * microciclo de domingo a miércoles ofrecía días que no existen.
   */
  dias?: { clave: DiaKey; rotulo: string; detalle?: string }[];
  /** Cambia el rótulo del botón: no es lo mismo crear que corregir. */
  nuevo?: boolean;
  /** El día viaja aparte del trabajo: cambiarlo lo mueve de columna. */
  onGuardar: (trabajo: Trabajo, dia: DiaKey) => void;
  onBorrar?: () => void;
  onCerrar: () => void;
}) {
  const [borrador, setBorrador] = useState<Trabajo>(trabajo);
  const [diaBorrador, setDiaBorrador] = useState<DiaKey>(dia);

  const set = <K extends keyof Trabajo>(campo: K, valor: Trabajo[K]) =>
    setBorrador((actual) => ({ ...actual, [campo]: valor }));

  const alternaRol = (rol: AbpRol) =>
    setBorrador((actual) => ({
      ...actual,
      roles: actual.roles.includes(rol)
        ? actual.roles.filter((item) => item !== rol)
        : [...actual.roles, rol],
    }));

  const aspectos = aspectosDe(borrador);
  const lados = ladosDe(borrador);

  /* Los que no tienen dónde mirarse en competición: se avisa de todos. */
  const sinDato = aspectos.filter((item) => item.sinDato);

  const importado = borrador.origen === "registro";

  /* Por qué la propuso el boceto, en lenguaje de campo (21/10/2026). */
  const explicativos = useTextosExplicativos();
  const { porque } = porqueDe(borrador.notas, explicativos);

  /* El criterio de partida para lo que está marcado ahora. */
  const sugerido = criterioDe(borrador.aspectos, lados, borrador.medio);

  const carga = cargaCondicional(borrador);
  const cargaCog = cargaCognitiva(borrador);

  /* Lo de dentro no existe en el plan hasta que se pulsa el botón, así que
     cerrar sin más se lo llevaría: se avisa. */
  const sinGuardar =
    diaBorrador !== dia || JSON.stringify(borrador) !== JSON.stringify(trabajo);

  return (
    <Dialog
      title={nuevo ? "Nuevo trabajo de ABP" : etiquetaTrabajo(borrador)}
      subtitle={DIAS.find((item) => item.key === diaBorrador)?.label}
      onClose={onCerrar}
      sinGuardar={sinGuardar}
      footer={
        <>
          {onBorrar && (
            <Button tone="danger" icon={Trash2} onClick={onBorrar}>
              Quitar
            </Button>
          )}

          <Button onClick={() => void sePuedeDescartar(sinGuardar).then((si) => si && onCerrar())}>
            Cancelar
          </Button>

          <Button
            tone="primary"
            onClick={() => onGuardar(borrador, diaBorrador)}
            disabled={
              borrador.minutos <= 0 ||
              borrador.aspectos.length === 0 ||
              lados.length === 0
            }
          >
            {nuevo ? "Añadir" : "Guardar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Conmutador
          label="Día"
          options={
            dias?.length
              ? dias.map((item) => ({ key: item.clave, label: item.rotulo, detalle: item.detalle }))
              : DIAS.map((item) => ({ key: item.key, label: item.corto }))
          }
          value={diaBorrador}
          onChange={(key) => setDiaBorrador(key as DiaKey)}
        />

        {porque && (
          <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[11.5px] leading-relaxed text-white/60">
            <span className="font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
              Por qué ·{" "}
            </span>
            {porque}
          </p>
        )}

        <LadoPicker
          value={lados}
          onChange={(claves) => set("lados", claves)}
        />

        <AspectoPicker
          value={borrador.aspectos}
          onChange={(claves) => set("aspectos", claves)}
        />

        {sinDato.map((item) => (
          <p
            key={item.key}
            className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/80"
          >
            {item.sinDato} Se puede planificar igual, pero el cruce con
            competición no podrá decir nada de este aspecto.
          </p>
        ))}

        {/* Cómo se reparten los minutos es método: con los textos explicativos. */}
        {borrador.aspectos.length > 1 && explicativos && (
          <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-white/40">
            Con varios aspectos, los {borrador.minutos || 0}′ de la tarea se
            reparten entre ellos en el cruce con competición
            {borrador.minutos
              ? ` (${Math.round(
                  (borrador.minutos / borrador.aspectos.length) * 10,
                ) / 10}′ cada uno)`
              : ""}
            . La carga, en cambio, es de la tarea entera y se cuenta una vez.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Conmutador
            label="Momento de la sesión"
            options={MOMENTOS.map((momento) => ({
              key: momento.key,
              label: momento.short,
            }))}
            value={borrador.momento}
            onChange={(key) => set("momento", key as AbpMomento)}
          />

          <Conmutador
            label="Dónde"
            options={MEDIOS.map((medio) => ({
              key: medio.key,
              label: medio.label,
            }))}
            value={borrador.medio}
            onChange={(key) => set("medio", key as AbpMedio)}
          />
        </div>

        {/* --------------------------- ROLES --------------------------- */}

        <div className="min-w-0">
          <p className="mb-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
            Con quién se trabaja
          </p>

          <div className="flex flex-wrap gap-1.5">
            {ROLES.map((rol) => {
              const activo = borrador.roles.includes(rol.key);

              return (
                <button
                  key={rol.key}
                  type="button"
                  onClick={() => alternaRol(rol.key)}
                  aria-pressed={activo}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    activo
                      ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                      : "border-white/12 text-white/50 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {rol.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* -------------------------- DESGASTE ------------------------- */}

        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5">
          <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-end">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
                Tiempo (min)
              </span>

              <input
                type="number"
                min={0}
                step={1}
                value={borrador.minutos || ""}
                onChange={(event) =>
                  set("minutos", Math.max(0, Number(event.target.value) || 0))
                }
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm tabular-nums text-white outline-none transition focus:border-[#C8A96B]/50"
              />

              {/* Las duraciones de siempre, de un toque: en la tableta el
                  teclado numérico tapa medio diálogo. */}
              <span className="mt-1.5 grid grid-cols-4 gap-1">
                {[5, 10, 15, 20].map((minutos) => (
                  <button
                    key={minutos}
                    type="button"
                    onClick={() => set("minutos", minutos)}
                    aria-pressed={borrador.minutos === minutos}
                    aria-label={`${minutos} minutos`}
                    className={`rounded-md border py-1 text-[10px] font-semibold tabular-nums transition ${
                      borrador.minutos === minutos
                        ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                        : "border-white/10 text-white/45 hover:text-white"
                    }`}
                  >
                    {minutos}
                  </button>
                ))}
              </span>
            </label>

            {/* Las cargas salen cuando hay con qué calcularlas (21/10/2026):
                con «—» el mismo hueco se decía tres veces. */}
            {(carga > 0 || cargaCog > 0) && (
              <div className="grid grid-cols-2 gap-3 text-center">
                {carga > 0 && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/35">Carga condicional</p>

                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">{carga}</p>
                  </div>
                )}

                {cargaCog > 0 && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/35">Carga cognitiva</p>

                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">{cargaCog}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
            <Escala
              label="Intensidad"
              value={borrador.intensidad}
              onChange={(valor) => {
                set("intensidad", valor);

                /* Tocar la escala a mano deja de ser lo que midió la hoja. */
                if (importado) set("cargaRegistrada", null);
              }}
              color="#FBBF24"
            />

            <Escala
              label="Exigencia cognitiva"
              value={borrador.exigCognitiva}
              onChange={(valor) => {
                set("exigCognitiva", valor);

                if (importado) set("cargaCogRegistrada", null);
              }}
              color="#8B5CF6"
            />
          </div>

          {/* Cómo se calcula la carga: método, sólo con los textos explicativos (14/10/2026). */}
          <Explicativo>
            <p className="mt-2.5 text-[10px] leading-relaxed text-white/30">
              {borrador.cargaRegistrada != null ||
              borrador.cargaCogRegistrada != null
                ? "Cargas medidas: vienen de la hoja de registro de tareas. Si tocas una escala, esa carga pasa a ser estimada."
                : "Carga condicional = tiempo × intensidad, la misma cuenta que la hoja de registro. La cognitiva es una estimación (tiempo × exigencia); la de la hoja lleva más ingredientes."}
            </p>
          </Explicativo>
        </div>

        {/*
          CRITERIO DE ÉXITO (21/10/2026): lo que se mira en el campo para dar
          la tarea por buena. Se ofrece el de partida del aspecto de un toque y
          se reescribe para la rutina concreta.
        */}
        <div className="min-w-0">
          <TextArea
            label="Criterio de éxito"
            value={borrador.objetivo ?? ""}
            onChange={(valor) => set("objetivo", valor)}
            placeholder="Qué tiene que pasar para darla por buena"
            rows={2}
          />

          {sugerido && sugerido !== (borrador.objetivo ?? "").trim() && (
            <button
              type="button"
              onClick={() => set("objetivo", sugerido)}
              className="mt-1.5 w-full rounded-xl border border-dashed border-white/15 px-3 py-2 text-left text-[11px] leading-snug text-white/55 transition hover:border-[#C8A96B]/50 hover:text-white"
            >
              <span className="font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
                {borrador.objetivo?.trim() ? "Cambiar por · " : "Usar · "}
              </span>
              {/* 27/12/2026 (jueces): un criterio por aspecto y lado, cada uno con su nombre. */}
              {criteriosDe(borrador.aspectos, lados, borrador.medio).map((item) => (
                <span key={`${item.etiqueta}-${item.texto}`} className="block">
                  {item.etiqueta ? <span className="font-semibold text-white/70">{item.etiqueta}: </span> : null}
                  {item.texto}
                </span>
              ))}
            </button>
          )}
        </div>

        <TextArea
          label="Notas"
          value={borrador.notas}
          onChange={(valor) => set("notas", valor)}
          placeholder="Rutina concreta, jugadores implicados, vídeo de referencia…"
          rows={2}
        />
      </div>
    </Dialog>
  );
}
