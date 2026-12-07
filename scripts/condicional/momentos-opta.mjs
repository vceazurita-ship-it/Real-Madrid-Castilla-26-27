/**
 * LOS MOMENTOS DEL JUEGO SACADOS DE OPTA (07/12/2026).
 *
 * Petición del analista: «si aún no está Hudl, que lo vaya haciendo con Opta y
 * luego se actualice cuando esté Hudl». Lo mismo que gps-partido.mjs toma del
 * timeline de Hudl (balón en juego, posesiones de cada equipo y balón parado),
 * sacado del evento a evento de Opta (opta:directo:<partido>, ya en el script):
 *
 *   · BALÓN EN JUEGO: de cada saque (inicio de parte, banda, puerta, córner,
 *     falta, saque de centro tras gol) hasta que el balón se para. Se para en
 *     la falta (evento FreeKick, la pareja falta/sufrida), en el córner
 *     concedido (Corner), en el fuera de juego (OffsidePass, +1 s), en el gol
 *     y, antes de un saque de banda o de puerta, 1,5 s después de la última
 *     acción (lo que tarda el balón en salir). Un hueco de más de 15 s sin
 *     ningún evento ni saque también se da por parado (lesión, balón perdido).
 *   · POSESIÓN: el equipo de la última acción con el balón (pase, regate,
 *     toque, remate, recuperación, intercepción, despeje, parada, blocaje…);
 *     cambia de dueño en el segundo en que toca el otro equipo. Las entradas,
 *     duelos y aéreos perdidos no cuentan (no son tener el balón). El saque es
 *     del equipo que saca.
 *   · BALÓN PARADO (ABP): la jugada viva que sigue a un saque de banda, un
 *     córner o una falta del último tercio (x ≥ 67 desde quien saca, como las
 *     etiqueta Hudl: las de más atrás son salidas, no ABP), hasta que toca el
 *     otro equipo o se para el balón. El saque de puerta y el de centro no son ABP.
 *
 * Todo en segundos de Opta (el del evento + 0,5: Opta da el segundo entero).
 */

/* Acciones con el balón: el equipo que las hace tiene la posesión en ese segundo. */
const TOQUE = new Set(["Pass", "TakeOn", "BallTouch", "AttemptSaved", "Miss", "Post", "Goal", "BallRecovery", "Interception", "Clearance", "Pickup", "Claim", "Save", "Shield", "Smother", "KeeperPickup", "OffsidePass", "Corner", "FreeKick", "DropOfBall", "Sweeper"]);
/* Las que sólo cuentan si salen bien (un toque fallido o un aéreo perdido no es tener el balón). */
const TOQUE_SI_OK = new Set(["BallTouch", "Aerial", "Tackle"]);
const HUECO_MAX = 15;
const SALIDA = 1.5;
/* Falta como ABP: desde el último tercio (x de quien saca ≥ 67). Medido con la J14: 4 faltas frente a las 3 «Free kicks» de Hudl (con x ≥ 50 salían 13). */
const FALTA_ABP_X = 67;

const centro = (e) => e.segundo + 0.5;

/**
 * @param {object[]} eventos los de opta:directo (parte, segundo, tipo, teamId, ok, saque, x…), ordenados.
 * @param {string} nos teamId del Castilla.
 * @returns {{ enJuego: {parte:number,a:number,b:number}[], posesiones: {parte:number,a:number,b:number,nos:boolean}[], abp: {parte:number,a:number,b:number,nos:boolean,tipo:string}[], saques: Record<string, number> }}
 */
export function momentosDeOpta(eventos, nos) {
  const enJuego = [];
  const posesiones = [];
  const abp = [];
  const saques = { inicio: 0, banda: 0, puerta: 0, corner: 0, falta: 0, faltaAbp: 0, centro: 0, hueco: 0 };
  for (const parte of [...new Set(eventos.map((e) => e.parte))].filter((p) => p === 1 || p === 2)) {
    const evs = eventos.filter((e) => e.parte === parte);
    if (!evs.length) continue;
    /*
    | 1. Paradas y saques. `para[i]` = el balón se para en ese segundo (y el evento i
    | es lo último de la jugada). `saque[i]` = el evento i vuelve a poner el balón en
    | juego, con su tipo y el equipo que saca.
    */
    const paradas = []; /* { t, hasta: índice del saque } */
    const saqueDe = new Map(); /* índice → { tipo, equipo } */
    let i = 0;
    const siguienteToque = (desde, equipo) => {
      for (let j = desde; j < evs.length; j++) {
        const e = evs[j];
        if (e.tipo === "Corner" || e.tipo === "FreeKick") continue;
        if (!equipo || e.teamId === equipo) return j;
        /* Si toca antes el otro, el saque fue suyo (p. ej. una falta en la que no se pita ventaja). */
        if (TOQUE.has(e.tipo)) return j;
      }
      return -1;
    };
    while (i < evs.length) {
      const e = evs[i];
      if (e.tipo === "Corner" || e.tipo === "FreeKick") {
        /* La pareja (concedido/sufrido): el que saca es el de ok = 1. */
        let j = i;
        while (j + 1 < evs.length && evs[j + 1].tipo === e.tipo && evs[j + 1].segundo - e.segundo <= 1) j++;
        const pareja = evs.slice(i, j + 1);
        const saca = (pareja.find((x) => x.ok) ?? pareja[0]).teamId;
        const r = siguienteToque(j + 1, saca);
        if (r >= 0) {
          const ev = evs[r];
          /* Dónde: la x de la falta o el córner vista por el que saca. */
          const x = pareja.find((p) => p.teamId === ev.teamId)?.x ?? ev.x;
          const tipo = e.tipo === "Corner" ? "corner" : "falta";
          paradas.push({ t: centro(e), hasta: r });
          saqueDe.set(r, { tipo, equipo: ev.teamId, abp: tipo === "corner" || (x ?? 0) >= FALTA_ABP_X });
        } else paradas.push({ t: centro(e), hasta: evs.length });
        i = j + 1;
        continue;
      }
      if (e.tipo === "OffsidePass" || e.tipo === "Goal") {
        const r = siguienteToque(i + 1, null);
        paradas.push({ t: centro(e) + (e.tipo === "OffsidePass" ? 1 : 0), hasta: r >= 0 ? r : evs.length });
        if (r >= 0) {
          const ev = evs[r];
          saqueDe.set(r, e.tipo === "Goal" ? { tipo: "centro", equipo: ev.teamId, abp: false } : { tipo: "falta", equipo: ev.teamId, abp: (ev.x ?? 0) >= FALTA_ABP_X });
        }
        i = r >= 0 ? r : evs.length;
        continue;
      }
      if (e.tipo === "Pass" && (e.saque === "banda" || e.saque === "puerta") && i > 0 && !saqueDe.has(i)) {
        const prev = evs[i - 1];
        paradas.push({ t: Math.min(centro(prev) + SALIDA, centro(e) - 0.5), hasta: i });
        saqueDe.set(i, { tipo: e.saque, equipo: e.teamId, abp: e.saque === "banda" });
        i++;
        continue;
      }
      if (i > 0 && !saqueDe.has(i) && e.segundo - evs[i - 1].segundo > HUECO_MAX) {
        paradas.push({ t: centro(evs[i - 1]) + 3, hasta: i });
        saqueDe.set(i, { tipo: "hueco", equipo: e.teamId, abp: false });
        i++;
        continue;
      }
      i++;
    }
    /* 2. Los tramos en juego: del saque a la parada siguiente. */
    paradas.sort((a, b) => a.t - b.t);
    const finParte = centro(evs[evs.length - 1]) + 2;
    const tramos = [];
    let desde = 0;
    let saque = { tipo: "inicio", equipo: evs[0].teamId, abp: false };
    for (const p of paradas) {
      if (p.hasta <= desde) continue;
      tramos.push({ a: centro(evs[desde]) - 0.5, b: Math.max(centro(evs[desde]) - 0.5, p.t), desde, hasta: p.hasta, saque });
      desde = p.hasta;
      saque = saqueDe.get(p.hasta) ?? { tipo: "hueco", equipo: evs[p.hasta]?.teamId, abp: false };
    }
    if (desde < evs.length) tramos.push({ a: centro(evs[desde]) - 0.5, b: finParte, desde, hasta: evs.length, saque });
    for (const tr of tramos) {
      if (tr.b - tr.a < 0.5) continue;
      saques[tr.saque.tipo] = (saques[tr.saque.tipo] ?? 0) + 1;
      if (tr.saque.tipo === "falta" && tr.saque.abp) saques.faltaAbp++;
      enJuego.push({ parte, a: tr.a, b: tr.b });
      /* 3. Posesión dentro del tramo. */
      let dueno = tr.saque.equipo;
      let ini = tr.a;
      let finAbp = null;
      for (let j = tr.desde; j < tr.hasta; j++) {
        const ev = evs[j];
        const toca = TOQUE.has(ev.tipo) && !(TOQUE_SI_OK.has(ev.tipo) && !ev.ok) && ev.tipo !== "Corner" && ev.tipo !== "FreeKick";
        const tocaSiOk = TOQUE_SI_OK.has(ev.tipo) && ev.ok;
        if (!(toca || tocaSiOk) || ev.teamId === dueno) continue;
        const t = Math.min(tr.b, Math.max(ini, centro(ev)));
        if (t > ini) posesiones.push({ parte, a: ini, b: t, nos: dueno === nos });
        if (finAbp == null) finAbp = t;
        dueno = ev.teamId;
        ini = t;
      }
      if (tr.b > ini) posesiones.push({ parte, a: ini, b: tr.b, nos: dueno === nos });
      if (tr.saque.abp) abp.push({ parte, a: tr.a, b: finAbp ?? tr.b, nos: tr.saque.equipo === nos, tipo: tr.saque.tipo });
    }
  }
  return { enJuego, posesiones, abp, saques };
}
