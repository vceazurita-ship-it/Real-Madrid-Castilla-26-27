"use client"

import { useEsJugador } from "@/hooks/useRolPlataforma"
import { pantallaDeJugador } from "@/lib/acceso/rutas"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { CornerDownLeft, CornerDownRight, History, Lightbulb, Mic, Navigation, Search, User, Users, X } from "lucide-react"
import { dicta, hayDictado } from "@/lib/busqueda/dictado"

import { AJUSTES, entradasDelMenu, pantallasDe, SECCIONES, type Entrada } from "@/components/ui/sidebar"
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock"
import { useAdmin } from "@/hooks/useAdmin"
import { useQuinielaSesion } from "@/hooks/useQuinielaSesion"
import { trackModuleVisit, useRutasMasVisitadas } from "@/lib/module-usage"
import { cargaPlantilla } from "@/hooks/usePlayers"
import { cargaOrdenRivales, mismoRival } from "@/lib/rivals/orden-calendario"
import { cargaCalendario } from "@/hooks/useCalendario"
import { proximoPartido } from "@/lib/castilla/calendario"
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso"
import { hrefJugador } from "@/components/individual/EnlacesJugador"
import { foldText } from "@/lib/modules"
import { cn } from "@/lib/utils"
import { encargaIrAlPunto } from "@/components/ui/IrAlPunto"
import { etiquetaProximo, interpreta, type ContextoBusqueda, type IndiceBusqueda, type Respuesta } from "@/lib/busqueda/interprete"

/*
|--------------------------------------------------------------------------
| LA PALETA: Ctrl+K / Cmd+K
|--------------------------------------------------------------------------
|
| Cuarenta y tantas pantallas y un menú que hay que desplazar. Quien conoce
| la plataforma no quiere buscar la entrada con el ratón: teclea tres letras
| y entra. Es la misma lista que el menú lateral (`SECCIONES`, agrupada por
| sección) y los mismos permisos: «En obras» y Ajustes salen para quien los ve
| en el menú.
|
| - Se abre con Ctrl+K (Cmd+K en el Mac) desde cualquier pantalla, y con el
|   botón «Buscar» de la cabecera. Se monta UNA vez, en el `layout`, no en
|   cada página: el atajo tiene que estar siempre, no sólo donde se acordó
|   ponerlo.
| - Sin escribir nada enseña primero lo reciente —lo que más se abre en este
|   dispositivo— y debajo el menú entero.
| - La búsqueda no distingue acentos ni mayúsculas y perdona letras: «pzrra»
|   encuentra «Pizarra». Antes van las que empiezan por lo escrito, luego
|   las que lo contienen, y al final las que sólo lo llevan salteado.
| - Flechas para moverse, Intro para entrar, Escape para cerrar.
|
| Navega con el `router` y no con un `<Link>`: la fila activa se elige con el
| teclado y hay que poder entrar sin haberla tocado nunca.
|
| BUSCAR DENTRO DE LAS PANTALLAS (08/12/2026, petición del analista: «que
| cualquier sección / subsección o palabra de alguna página sea buscable y me
| lleve a ese punto, y si es interpretando lo que necesito mucho mejor»):
|
| - Al abrirla por primera vez se baja el índice de todas las pantallas
|   (`/data/indice-busqueda.json`, lo escribe scripts/indice-busqueda.mjs):
|   secciones, pestañas, vistas, títulos de los bloques y la ayuda de cada una.
| - Lo escrito pasa por el intérprete (lib/busqueda/interprete.ts): equipos,
|   rivales, jugadores, métricas, puestos y superlativos. Salen, por grupos:
|   «Respuesta» (si se puede contestar aquí: «delantero que más remata»),
|   «Ir a» (destinos ya con su equipo, jugador, vista o área), «En las
|   pantallas» (bloques del índice, con la ruta en gris) y, debajo, lo de
|   siempre: pantallas, rivales y jugadores.
| - Cada destino lleva `#ir=<título>`: `IrAlPunto` (en el layout) baja hasta
|   ese bloque y lo resalta.
| - Los permisos, los del menú: lo que no se ve en el menú no sale aquí.
*/

/* El índice se baja una vez por pestaña y se comparte entre aperturas. */
let indiceEnVuelo: Promise<IndiceBusqueda | null> | null = null

function cargaIndice(): Promise<IndiceBusqueda | null> {
  indiceEnVuelo ??= fetch("/data/indice-busqueda.json?v=2") /* v=2 (08/12/2026): los rankings llevan su base; una copia vieja no sirve */
    .then((r) => (r.ok ? (r.json() as Promise<IndiceBusqueda>) : null))
    .catch(() => {
      indiceEnVuelo = null
      return null
    })
  return indiceEnVuelo
}

/** ¿Esta ruta (sin consulta) cuelga de alguna de las que se ven en el menú? */
function rutaPermitida(ruta: string, permitidas: Set<string>) {
  if (permitidas.has(ruta)) return true
  for (const r of permitidas) if (r !== "/" && ruta.startsWith(`${r}/`)) return true
  return false
}

/** Para abrirla desde fuera (el botón de la cabecera) sin pasar props. */
const EVENTO_ABRIR = "rmcf-abre-paleta"

export function abrePaleta() {
  window.dispatchEvent(new Event(EVENTO_ABRIR))
}

/** `destino`: adónde lleva, en gris al lado (rivales y jugadores: 01/12/2026). `respuesta`: la que se contesta en la propia paleta (08/12/2026); `buscando`, mientras llega su cifra. */
type Fila = { seccion: string; entrada: Entrada; destino?: string; respuesta?: Respuesta; buscando?: boolean }

/* Los grupos de lo interpretado (08/12/2026). */
const RESPUESTA = "Respuesta"
const IR_A = "Ir a"
const EN_PANTALLAS = "En las pantallas"

/*
| Cuánto se parece lo escrito a una entrada. Cero = nada.
|
| Se compara contra el nombre y, más flojo, contra el rótulo de la sección,
| para que «rival» saque las cinco pantallas de rival.
*/
function puntua(clave: string, fila: Fila): number {
  const nombre = foldText(fila.entrada.label)
  const seccion = foldText(fila.seccion)

  if (nombre.startsWith(clave)) return 100
  if (nombre.split(" ").some((palabra) => palabra.startsWith(clave))) return 90
  if (nombre.includes(clave)) return 80
  /* 01/12/2026: el nombre de antes y lo que hay dentro («córner», «xG», «viaje»). */
  if ((fila.entrada.claves ?? []).some((c) => foldText(c).includes(clave))) return 60
  if (seccion.includes(clave)) return 40

  /* Letras salteadas, en orden: la prisa se come vocales. */
  let i = 0
  for (const letra of nombre) {
    if (letra === clave[i]) i++
    if (i === clave.length) return 20
  }

  return 0
}

export function Paleta() {
  const router = useRouter()
  const pathname = usePathname()

  const [abierta, setAbierta] = useState(false)
  const [clave, setClave] = useState("")
  const [activa, setActiva] = useState(0)

  const caja = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)

  /* Dictar con el micrófono (12/12/2026): móvil, tableta o portátil. */
  const puedeDictar = useSyncExternalStore(sinCambios, hayDictado, () => false)
  const [escuchando, setEscuchando] = useState(false)
  const [avisoVoz, setAvisoVoz] = useState<string | null>(null)
  const paraVoz = useRef<(() => void) | null>(null)
  const alternaVoz = useCallback(() => {
    if (paraVoz.current) {
      paraVoz.current()
      return
    }
    setAvisoVoz(null)
    setEscuchando(true)
    paraVoz.current = dicta(
      (texto) => {
        setClave(texto)
        setActiva(0)
      },
      (error) => {
        paraVoz.current = null
        setEscuchando(false)
        setAvisoVoz(error ?? null)
        caja.current?.focus()
      },
    )
  }, [])

  /* Mismos permisos que el menú. Los dos hooks guardan su respuesta en el
     módulo, así que esto no añade ninguna petición. */
  const { admin } = useAdmin()
  const { yo } = useQuinielaSesion()
  const esJugador = useEsJugador()
  const veAjustes = !esJugador && (admin === true || yo?.slug === "victor-cea")

  useBodyScrollLock(abierta)

  const cierra = useCallback(() => {
    paraVoz.current?.()
    setAvisoVoz(null)
    setAbierta(false)
    setClave("")
    setActiva(0)
  }, [])

  /* El atajo y el aviso del botón de la cabecera. */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setAbierta((estaba) => !estaba)
      }
    }

    const abre = () => setAbierta(true)

    window.addEventListener("keydown", tecla)
    window.addEventListener(EVENTO_ABRIR, abre)

    return () => {
      window.removeEventListener("keydown", tecla)
      window.removeEventListener(EVENTO_ABRIR, abre)
    }
  }, [])

  /* Al abrir, el cursor en la caja: se abre para teclear. */
  useEffect(() => {
    if (!abierta) return

    const t = setTimeout(() => caja.current?.focus(), 30)

    return () => clearTimeout(t)
  }, [abierta])

  /* Si la página cambia por otro camino con la paleta abierta (atrás del
     navegador), se cierra. Estado derivado durante el render, sin efecto. */
  const [rutaVista, setRutaVista] = useState(pathname)

  if (rutaVista !== pathname) {
    setRutaVista(pathname)

    if (abierta) {
      setAbierta(false)
      setClave("")
      setActiva(0)
    }
  }

  const todas = useMemo<Fila[]>(
    () =>
      entradasDelMenu({ admin: admin === true, ajustes: veAjustes, jugador: esJugador }).flatMap((seccion) =>
        seccion.entradas
          .filter((entrada) => !entrada.obras)
          .flatMap(pantallasDe)
          .map((entrada) => ({ seccion: seccion.titulo, entrada })),
      ),
    [admin, veAjustes, esJugador],
  )

  const masVisitadas = useRutasMasVisitadas(12, [pathname, "/"])

  const recientes = useMemo<Fila[]>(() => {
    const porHref = new Map<string, Fila>(
      SECCIONES.concat(AJUSTES).flatMap((seccion) =>
        seccion.entradas
          .filter((entrada) => !entrada.obras && !entrada.soloAdmin)
          .flatMap(pantallasDe)
          .map((entrada): [string, Fila] => [entrada.href, { seccion: "Recientes", entrada }]),
      ),
    )

    const elegidas: Fila[] = []

    for (const href of masVisitadas) {
      const fila = porHref.get(href)

      if (!fila) continue
      if (fila.entrada.href === "/ajustes" && !veAjustes) continue

      elegidas.push(fila)
      if (elegidas.length === 5) break
    }

    return elegidas
  }, [masVisitadas, veAjustes])

  /*
  | Rivales y jugadores (01/12/2026, fase 3 de la navegación): «Ceuta» lleva
  | a la ficha del rival y «Lamini» a la del jugador. Se bajan al abrir la
  | paleta la primera vez (las dos listas ya están en caché del aparato) y
  | sólo salen al escribir. Un jugador de la plantilla no ve fichas de
  | compañeros: sólo los rivales.
  */
  const [objetos, setObjetos] = useState<Fila[]>([])
  const pedidos = useRef(false)
  /* Para el intérprete (08/12/2026): el índice, los rivales, el próximo y la plantilla. */
  const [indice, setIndice] = useState<IndiceBusqueda | null>(null)
  const [datos, setDatos] = useState<Pick<ContextoBusqueda, "rivales" | "proximo" | "proximoInfo" | "plantilla">>({ rivales: [], proximo: null, proximoInfo: null, plantilla: [] })

  useEffect(() => {
    if (!abierta || pedidos.current) return

    pedidos.current = true

    void cargaIndice().then((i) => setIndice(i))

    Promise.all([cargaOrdenRivales().catch(() => null), esJugador ? Promise.resolve([]) : cargaPlantilla().catch(() => []), cargaCalendario().catch(() => [])]).then(([orden, plantilla, calendario]) => {
      /*
      | 08/12/2026 (jueces): el próximo rival, el de la portada y la ficha —el
      | primer partido del calendario que no ha pasado, en hora de Madrid—, no
      | `orden.actual`, que tras jugar seguía dando el rival ya jugado (Jaén).
      | `Date.now()` aquí, en la respuesta de la descarga, no en el render.
      */
      const sig = proximoPartido(calendario, Date.now())
      const proximo = sig ? ((orden?.equipos ?? []).find((e) => mismoRival(e, sig.rival)) ?? sig.rival) : ""
      const cuandoProximo = sig ? etiquetaProximo({ jornada: sig.jornada, cuando: sig.cuando }) : ""
      const rivales: Fila[] = (orden?.equipos ?? []).flatMap((equipo) => {
        const llaves = { equipo, id: "" }
        const esProximo = !!proximo && equipo === proximo
        const ficha: Fila = {
          seccion: "Rivales",
          entrada: { href: conRivalEnUrl("/rivals", llaves), label: equipo, icon: Users },
          destino: esProximo ? `Ficha del rival · próximo rival${cuandoProximo ? `, ${cuandoProximo}` : ""}` : "Ficha del rival",
        }
        if (!esProximo) return [ficha]
        const suyas: [string, string][] = [
          ["/scout-rival-collective", "Cómo juega"],
          ["/scout-rival-abp", "Su balón parado"],
          ["/analisis-goles", "Sus goles"],
          ["/match-preparation", "Plan de partido"],
        ]
        return [
          ficha,
          /* 01/12/2026 (repaso de bugs): a un jugador, sólo las pantallas que puede abrir. */
          ...suyas.filter(([ruta]) => !esJugador || pantallaDeJugador(ruta)).map(([ruta, que]): Fila => ({
            seccion: "Rivales",
            entrada: { href: conRivalEnUrl(ruta, llaves), label: `${equipo} › ${que}`, icon: Users, claves: [equipo] },
            destino: que,
          })),
        ]
      })
      const jugadores: Fila[] = plantilla.map((j) => ({
        seccion: "Jugadores",
        entrada: { href: hrefJugador("ficha", { id: j.id, nombre: j.nombre }), label: j.apodo || j.nombre, icon: User, claves: [j.nombre] },
        destino: "Ficha del jugador",
      }))

      setObjetos([...rivales, ...jugadores])
      setDatos({
        rivales: orden?.equipos ?? [],
        proximo: proximo || null,
        proximoInfo: sig ? { jornada: sig.jornada, cuando: sig.cuando } : null,
        plantilla: plantilla.map((j) => ({ id: j.id, nombre: j.nombre, apodo: j.apodo })),
      })
    })
  }, [abierta, esJugador])

  /* Las rutas que se ven en el menú: lo interpretado y el índice no enseñan otras. */
  const permitidas = useMemo(() => new Set(todas.map((f) => f.entrada.href.split(/[?#]/)[0])), [todas])

  const contexto = useMemo<ContextoBusqueda>(
    () => ({ indice, ...datos, puede: (ruta: string) => rutaPermitida(ruta, permitidas) }),
    [indice, datos, permitidas],
  )

  /* Lo interpretado: respuesta, destinos y bloques de las pantallas (08/12/2026). */
  const interpretado = useMemo(() => {
    const buscado = clave.trim()
    return buscado.length < 2 ? null : interpreta(buscado, contexto)
  }, [clave, contexto])

  /*
  | LA CIFRA, DEL MISMO SITIO QUE EL BLOQUE (08/12/2026, jueces: «una sola
  | cifra»). Si la pregunta la pide, se va a buscar con las descargas de la
  | pantalla de destino (lib/busqueda/respuestas.ts y fuentes-navegador.ts,
  | cargados sólo entonces). Mientras llega, «Buscando…»; sin dato, nada.
  */
  const pedido = interpretado?.pedido ?? null
  const firma = pedido ? JSON.stringify(pedido) : ""
  const [resueltas, setResueltas] = useState<Record<string, Respuesta | null>>({})

  useEffect(() => {
    if (!pedido || firma in resueltas) return
    let vivo = true
    void Promise.all([import("@/lib/busqueda/respuestas"), import("@/lib/busqueda/fuentes-navegador")])
      .then(([{ resuelve }, { fuentesNavegador }]) => resuelve(pedido, fuentesNavegador))
      .catch(() => null)
      .then((r) => {
        if (vivo) setResueltas((m) => ({ ...m, [firma]: r }))
      })
    return () => {
      vivo = false
    }
  }, [pedido, firma, resueltas])

  const interpretadas = useMemo<{ cabeza: Fila[]; bloques: Fila[] }>(() => {
    const r = interpretado
    if (!r) return { cabeza: [], bloques: [] }
    const cabeza: Fila[] = []
    const conCifra = firma ? resueltas[firma] : undefined
    if (firma && conCifra === undefined && pedido)
      cabeza.push({ seccion: RESPUESTA, entrada: { href: pedido.href, label: "Buscando la cifra…", icon: Lightbulb }, respuesta: { titulo: "Buscando la cifra…", lineas: [], fuente: "", href: pedido.href }, buscando: true })
    else if (conCifra) cabeza.push({ seccion: RESPUESTA, entrada: { href: conCifra.href, label: conCifra.titulo, icon: Lightbulb }, respuesta: conCifra })
    else if (r.respuesta) cabeza.push({ seccion: RESPUESTA, entrada: { href: r.respuesta.href, label: r.respuesta.titulo, icon: Lightbulb }, respuesta: r.respuesta })
    for (const d of r.irA) cabeza.push({ seccion: IR_A, entrada: { href: d.href, label: d.titulo, icon: Navigation }, destino: d.detalle })
    const bloques = r.enPantallas.map((d): Fila => ({ seccion: EN_PANTALLAS, entrada: { href: d.href, label: d.titulo, icon: CornerDownRight }, destino: d.detalle }))
    return { cabeza, bloques }
  }, [interpretado, firma, resueltas, pedido])

  /* «cambiar»: el equipo se dio por supuesto (el próximo rival); se reescribe la pregunta para poner otro. */
  const paraCambiar = interpretado?.irA.find((d) => d.cambiar)?.cambiar ?? null

  /* Las filas que se ven, ya en orden: es sobre esta lista sobre la que se
     mueve la flecha, por eso es plana y los grupos se pintan después. */
  const filas = useMemo<Fila[]>(() => {
    const buscado = foldText(clave)

    if (!buscado) return [...recientes, ...todas]

    /* Rivales y jugadores, desde dos letras y sólo por su nombre (no por las claves comunes). */
    const conObjetos = buscado.length >= 2 ? [...todas, ...objetos.filter((f) => [f.entrada.label, ...(f.entrada.claves ?? [])].some((c) => foldText(c).includes(buscado)))] : todas

    const deSiempre = conObjetos
      .map((fila, orden) => ({ fila, puntos: puntua(buscado, fila), orden }))
      .filter((x) => x.puntos > 0)
      .sort((a, b) => b.puntos - a.puntos || a.orden - b.orden)

    /*
    | El orden (08/12/2026): la respuesta y los destinos interpretados; luego
    | las pantallas, rivales y jugadores que se llaman como lo escrito (lo de
    | siempre: «pizarra» sigue sacando la Pizarra arriba); luego los bloques de
    | dentro de las pantallas; y al final lo que sólo casa de lejos. Sin
    | repetir dirección.
    */
    const ya = new Set<string>()
    const sinRepetir = (fs: Fila[]) => fs.filter((f) => (ya.has(f.entrada.href) ? false : (ya.add(f.entrada.href), true)))
    const cabeza = sinRepetir(interpretadas.cabeza)
    let fuertes = sinRepetir(deSiempre.filter((x) => x.puntos >= 80).map((x) => x.fila))
    /*
    | «pizarra» (08/12/2026, jueces): varias pantallas se llaman igual y no hay
    | nada interpretado. «Ir a» lleva a la que más se abre en este aparato (o,
    | si ninguna, a la primera); las demás siguen debajo.
    */
    const pantallasFuertes = fuertes.filter((f) => f.seccion !== "Rivales" && f.seccion !== "Jugadores")
    if (!cabeza.some((f) => f.seccion === IR_A) && pantallasFuertes.length >= 2) {
      const rango = (f: Fila) => {
        const i = masVisitadas.indexOf(f.entrada.href)
        return i < 0 ? Number.POSITIVE_INFINITY : i
      }
      const mejor = [...pantallasFuertes].sort((a, b) => rango(a) - rango(b))[0]
      cabeza.push({ ...mejor, seccion: IR_A, destino: Number.isFinite(rango(mejor)) ? `La que más abres en este aparato · ${mejor.seccion}` : mejor.seccion })
      fuertes = fuertes.filter((f) => f !== mejor)
    }
    const bloques = sinRepetir(interpretadas.bloques)
    const flojas = sinRepetir(deSiempre.filter((x) => x.puntos < 80).map((x) => x.fila))
    return [...cabeza, ...fuertes, ...bloques, ...flojas]
  }, [clave, recientes, todas, objetos, interpretadas, masVisitadas])

  /* La fila activa, a la vista cuando se baja con la flecha. */
  useEffect(() => {
    if (!abierta) return

    lista.current
      ?.querySelector<HTMLElement>(`[data-fila="${activa}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [activa, abierta])

  const entra = useCallback(
    (fila: Fila) => {
      const href = fila.entrada.href
      /* Lo reciente cuenta pantallas: sin el ancla del bloque (ni la consulta, si la lleva el ancla). */
      trackModuleVisit(href.includes("#") ? href.split(/[?#]/)[0] : href)
      cierra()
      /* Que baje al bloque aunque la pantalla reescriba su dirección al cargar. */
      encargaIrAlPunto(href)
      router.push(href)
    },
    [cierra, router],
  )

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiva((n) => (filas.length ? (n + 1) % filas.length : 0))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiva((n) => (filas.length ? (n - 1 + filas.length) % filas.length : 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      const fila = filas[activa]
      if (fila) entra(fila)
    } else if (e.key === "Escape") {
      e.preventDefault()
      cierra()
    }
  }

  if (!abierta) return null

  return (
    <div
      data-export-hide
      onClick={cierra}
      className="modal-veil fixed inset-0 z-50 flex items-start justify-center p-3 pt-[10vh] backdrop-blur-sm sm:p-6 sm:pt-[12vh]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ir a una pantalla"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[min(70vh,560px)] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#111827] shadow-[0_30px_90px_rgba(0,0,0,.55)]"
      >
        {/* ---------- LA CAJA ---------- */}

        <div className="relative shrink-0 border-b border-white/[0.08]">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />

          <input
            ref={caja}
            /* Ya lleva su propio micro: el del dictado global no se repite aquí (26/12/2026). */
            data-sin-dictado={puedeDictar ? "" : undefined}
            value={clave}
            onChange={(e) => {
              /* Al cambiar el resultado, la primera fila es la activa. */
              setClave(e.target.value)
              setActiva(0)
            }}
            onKeyDown={alTeclear}
            placeholder="Busca o pregunta: «posesión del Zaragoza», «córner»…"
            aria-label="Buscar en la plataforma o hacer una pregunta"
            aria-controls="paleta-filas"
            aria-activedescendant={filas[activa] ? `paleta-fila-${activa}` : undefined}
            autoComplete="off"
            spellCheck={false}
            className={cn("w-full bg-transparent py-4 pl-11 text-base text-white outline-none placeholder:text-white/30", puedeDictar ? "pr-24" : "pr-12")}
          />

          {puedeDictar && (
            <button
              type="button"
              onClick={alternaVoz}
              aria-label={escuchando ? "Dejar de escuchar" : "Buscar hablando"}
              aria-pressed={escuchando}
              title={escuchando ? "Escuchando… pulsa para parar" : "Buscar hablando"}
              className={cn(
                "absolute right-12 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition",
                escuchando ? "animate-pulse bg-red-500/20 text-red-300" : "text-white/55 hover:bg-white/10 hover:text-white",
              )}
            >
              <Mic className="h-[18px] w-[18px]" aria-hidden />
            </button>
          )}

          <button
            type="button"
            onClick={cierra}
            aria-label="Cerrar"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(escuchando || avisoVoz) && (
          <p role="status" className={cn("shrink-0 border-b border-white/[0.08] px-4 py-2 text-[12px]", avisoVoz ? "text-amber-200" : "text-red-200")}>
            {avisoVoz ?? "Escuchando… di lo que buscas: «córners del Zaragoza», «plan de partido»."}
          </p>
        )}

        {/* ---------- LAS FILAS ---------- */}

        <div
          ref={lista}
          id="paleta-filas"
          role="listbox"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {filas.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] text-white/35">
              Nada para «{clave}». Prueba con un equipo, un jugador o una palabra («córner», «xG», «posesión»).
            </p>
          )}

          {filas.map((fila, i) => {
            const Icono = fila.entrada.icon
            const esActiva = i === activa

            /* Un rótulo cada vez que cambia la sección respecto de la fila anterior. */
            const nuevoGrupo = i === 0 || filas[i - 1].seccion !== fila.seccion

            return (
              <div key={`${fila.seccion}-${fila.entrada.href}-${i}`}>
                {nuevoGrupo && (
                  <p
                    className={cn(
                      "flex items-center gap-1.5 px-3 pb-1.5 text-[10px] uppercase tracking-[0.25em] text-gray-500",
                      i > 0 && "pt-4",
                    )}
                  >
                    {fila.seccion === "Recientes" && <History size={11} className="text-[#C8A96B]" />}
                    {fila.seccion}
                  </p>
                )}

                {/* «Próximo rival · J16, sáb 12/12 · cambiar» (08/12/2026): el equipo que se dio por supuesto, dicho, y para poner otro. */}
                {nuevoGrupo && fila.seccion === IR_A && paraCambiar && datos.proximo && (
                  <p className="flex flex-wrap items-center gap-x-2 px-3 pb-1.5 text-[12px] text-white/55">
                    <span>
                      Próximo rival: {datos.proximo}
                      {datos.proximoInfo ? ` · ${etiquetaProximo(datos.proximoInfo)}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setClave(paraCambiar)
                        setActiva(0)
                        caja.current?.focus()
                      }}
                      className="rounded-md px-1 text-[#C8A96B] underline underline-offset-2"
                    >
                      cambiar
                    </button>
                  </p>
                )}

                {fila.respuesta ? (
                  <button
                    type="button"
                    role="option"
                    id={`paleta-fila-${i}`}
                    data-fila={i}
                    aria-selected={esActiva}
                    onMouseMove={() => setActiva(i)}
                    onClick={() => entra(fila)}
                    className={cn(
                      "relative flex w-full min-w-0 items-start gap-3 rounded-2xl px-4 py-3 text-left text-sm transition-colors",
                      esActiva ? "border border-white/10 bg-white/5 text-white" : "border border-white/[0.06] bg-white/[0.03] text-gray-300",
                    )}
                  >
                    <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full" style={{ background: "#D8B45A" }} />
                    <Icono size={18} className={cn("mt-0.5 shrink-0 text-[#C8A96B]", fila.buscando && "animate-pulse")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block font-semibold [overflow-wrap:anywhere]", fila.buscando ? "text-white/55" : "text-white")}>{fila.respuesta.titulo}</span>
                      <span className="mt-1 block space-y-0.5">
                        {fila.respuesta.lineas.map((l) => (
                          <span key={l} className="block text-[13px] leading-snug text-white/75 [overflow-wrap:anywhere]">
                            {l}
                          </span>
                        ))}
                      </span>
                      {!fila.buscando && (
                        <span className="mt-1.5 block text-[11px] text-white/40 [overflow-wrap:anywhere]">
                          {fila.respuesta.fuente}
                          {/* 08/12/2026 (jueces): en el móvil no hay Intro. */}
                          <span className="sm:hidden"> · Toca para verlo entero</span>
                          <span className="hidden sm:inline"> · Intro para verlo entero</span>
                        </span>
                      )}
                    </span>
                  </button>
                ) : (

                <button
                  type="button"
                  role="option"
                  id={`paleta-fila-${i}`}
                  data-fila={i}
                  aria-selected={esActiva}
                  onMouseMove={() => setActiva(i)}
                  onClick={() => entra(fila)}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm transition-colors",
                    esActiva ? "border border-white/10 bg-white/5 text-white" : "border border-transparent text-gray-300",
                  )}
                >
                  {esActiva && (
                    <span
                      aria-hidden
                      className="absolute inset-y-2 left-0 w-[3px] rounded-full"
                      style={{ background: "#D8B45A" }}
                    />
                  )}

                  <Icono size={18} className={cn("shrink-0", esActiva && "text-[#F7D98B]")} />

                  {/* 08/12/2026: adónde lleva, debajo y en gris (al lado no cabía a 390 px con las rutas del buscador). */}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{fila.entrada.label}</span>
                    {fila.destino && <span className="block truncate text-[12px] text-white/40">{fila.destino}</span>}
                  </span>

                  {esActiva && (
                    <CornerDownLeft size={14} className="hidden shrink-0 text-white/30 sm:block" />
                  )}
                </button>
                )}
              </div>
            )
          })}
        </div>

        {/* ---------- EN EL MÓVIL, CUÁNTO HAY (08/12/2026, jueces: la lista se cortaba sin decirlo) ---------- */}

        {clave.trim() && filas.length > 4 && (
          <div className="shrink-0 border-t border-white/[0.08] px-4 py-2 text-center text-[11px] text-white/45 sm:hidden">
            {filas.length} resultados · desliza para ver más
          </div>
        )}

        {/* ---------- LAS TECLAS (no en el móvil: no hay teclado) ---------- */}

        <div className="hidden shrink-0 items-center gap-4 border-t border-white/[0.08] px-4 py-2.5 text-[11px] text-white/35 sm:flex">
          <span>
            <Tecla>↑</Tecla> <Tecla>↓</Tecla> moverse
          </span>
          <span>
            <Tecla>↵</Tecla> entrar
          </span>
          <span>
            <Tecla>Esc</Tecla> cerrar
          </span>
        </div>
      </div>
    </div>
  )
}

function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-sans text-[10px] text-white/55">
      {children}
    </kbd>
  )
}

/*
| EL BOTÓN DE LA CABECERA
|
| Para quien no sabe que existe el atajo: un botón discreto a la derecha, con
| la tecla escrita al lado para que la próxima vez no haga falta el ratón. No
| sale en el móvil: ahí no hay Ctrl y el menú ya tiene su buscador.
*/
/* En el servidor —y en el primer pintado, para que coincidan— es Ctrl. */
const sinCambios = () => () => {}
const esMac = () => /Mac|iPhone|iPad/.test(navigator.platform)
const noEsMac = () => false

export function BotonPaleta() {
  const mac = useSyncExternalStore(sinCambios, esMac, noEsMac)

  return (
    <>
    {/* En el móvil, sólo la lupa (14/11/2026): antes no había forma de buscar una pantalla sin abrir el menú. */}
    <button
      type="button"
      onClick={abrePaleta}
      aria-label="Buscar una pantalla"
      title="Buscar una pantalla"
      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/70 transition hover:text-white md:hidden"
    >
      <Search size={17} aria-hidden />
    </button>
    <button
      type="button"
      onClick={abrePaleta}
      title="Ir a una pantalla (Ctrl+K)"
      aria-label="Buscar una pantalla"
      className="hidden items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/45 transition hover:border-white/20 hover:text-white md:flex md:py-3"
    >
      <Search size={15} className="shrink-0" />
      <span>Buscar</span>
      <kbd className="rounded-md border border-white/10 px-1.5 py-0.5 font-sans text-[10px] text-white/45">
        {mac ? "⌘" : "Ctrl"} K
      </kbd>
    </button>
    </>
  )
}
