/**
 * EL GPS DE 10 Hz DE LOS PREPARADORES FÍSICOS (16/12/2026).
 *
 * Desde el 16/12/2026 los preparadores mandan, por partido, un zip con un solo CSV
 * (todo el equipo, 10 muestras por segundo y jugador) en lugar de la exportación de
 * OpenField (un CSV por jugador). Columnas:
 *   partido,fecha,player_id,jugador,posicion,ts,hora_local,parte,min_parte,estado,
 *   lat,long,v,a,hr,pl,mp,o,sl,x,y
 * ts = hora Unix (s) · v en m/s · a en m/s² · hr lpm · pl Player Load acumulado ·
 * mp potencia metabólica · o odómetro (m) · parte = Primera Parte / Segunda Parte /
 * Fuera de parte · estado = Campo / Banquillo (vacío fuera de parte).
 *
 * Esto lo lee (del zip sin descomprimirlo a disco, o del CSV suelto) y devuelve un
 * jugador por fila con las mismas series que el lector de OpenField de
 * gps-partido.mjs (una muestra sin señal llega con sats 0, como una mala de OpenField),
 * más lo que Catapult dice de cada uno: minutos en el campo por
 * parte (`estado`), para cuadrarlo con los cambios de Opta.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import readline from "node:readline";

/** ¿Es el formato de los preparadores? Por el nombre: <fecha>_<actividad>.zip o …_10hz.csv. */
export const esGps10Hz = (f) => /\.zip$/i.test(f) || /_10hz\.csv$/i.test(f);

/** El CSV de dentro del zip, como flujo (sólo zip de un fichero con deflate o sin comprimir). */
function flujoDelZip(fichero) {
  const fd = fs.openSync(fichero, "r");
  const cab = Buffer.alloc(30);
  fs.readSync(fd, cab, 0, 30, 0);
  fs.closeSync(fd);
  if (cab.readUInt32LE(0) !== 0x04034b50) throw new Error(`${path.basename(fichero)}: no es un zip`);
  const metodo = cab.readUInt16LE(8);
  const desde = 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28);
  const crudo = fs.createReadStream(fichero, { start: desde });
  if (metodo === 0) return crudo;
  if (metodo !== 8) throw new Error(`${path.basename(fichero)}: compresión ${metodo} no soportada`);
  return crudo.pipe(zlib.createInflateRaw());
}

/** Series de un jugador que crecen sin saber cuántas filas vienen. */
function serie() {
  let cap = 1 << 16;
  const campos = { s: Float64Array, v: Float32Array, a: Float32Array, odo: Float64Array, lat: Float64Array, lon: Float64Array, pl: Float32Array, hr: Uint16Array, parte: Uint8Array, campo: Uint8Array, sinSenal: Uint8Array };
  const g = Object.fromEntries(Object.entries(campos).map(([k, T]) => [k, new T(cap)]));
  g.n = 0;
  g.crece = () => {
    cap *= 2;
    for (const [k, T] of Object.entries(campos)) {
      const nuevo = new T(cap);
      nuevo.set(g[k]);
      g[k] = nuevo;
    }
  };
  return g;
}

/**
 * Lee el fichero y devuelve { actividad, fecha, refMs, partes: {1|2: {ini, fin}}, jugadores: [g] }. Cada g trae las
 * series del lector de OpenField (s desde refMs, v en km/h, a, odo, lat, lon, pl, hr; q, hdop
 * y sats no vienen: NaN / NaN / 255, «sin dato», no «mala señal») y `catapult`: minutos en el
 * campo por parte y los tramos en los que estuvo dentro.
 */
export async function leeGps10Hz(fichero) {
  const entrada = /\.zip$/i.test(fichero) ? flujoDelZip(fichero) : fs.createReadStream(fichero);
  const rl = readline.createInterface({ input: entrada, crlfDelay: Infinity });
  let cols = null;
  const por = new Map();
  let actividad = "";
  let fecha = "";
  let t0 = Infinity;
  for await (const linea of rl) {
    if (!linea) continue;
    if (!cols) {
      cols = linea.replace(/^﻿/, "").split(",");
      for (const c of ["player_id", "jugador", "ts", "parte", "estado", "lat", "long", "v", "a", "o"]) if (!cols.includes(c)) throw new Error(`${path.basename(fichero)}: falta la columna «${c}»`);
      continue;
    }
    const f = linea.split(",");
    const i = (c) => f[cols.indexOf(c)];
    if (!actividad) {
      actividad = i("partido");
      fecha = i("fecha");
    }
    const id = i("player_id");
    let g = por.get(id);
    if (!g) {
      g = serie();
      g.id = id;
      g.nombre = i("jugador");
      g.posicion = i("posicion") ?? "";
      por.set(id, g);
    }
    if (g.n === g.s.length) g.crece();
    const k = g.n++;
    const ts = +i("ts");
    if (ts < t0) t0 = ts;
    g.s[k] = ts;
    g.lat[k] = +i("lat") || 0;
    g.lon[k] = +i("long") || 0;
    /*
    | Muestra sin señal (16/12/2026, J16: Alexis a las 21:27:17): lat, long, v, a y el
    | odómetro vienen a 0. No es que se pare: se sostiene lo anterior (el odómetro no
    | vuelve a 0, que luego sumaba de golpe 3,4 km) y se marca como sin señal (sats 0),
    | igual que una muestra mala de OpenField.
    */
    const sinSenal = g.lat[k] === 0 && g.lon[k] === 0;
    g.sinSenal[k] = sinSenal ? 1 : 0;
    const o = +i("o");
    g.odo[k] = sinSenal || !(o > 0) ? (k ? g.odo[k - 1] : 0) : o;
    g.v[k] = sinSenal ? (k ? g.v[k - 1] : 0) : +i("v") * 3.6 || 0;
    g.a[k] = sinSenal ? 0 : +i("a") || 0;
    g.pl[k] = +i("pl") || 0;
    g.hr[k] = +i("hr") || 0;
    const parte = i("parte");
    g.parte[k] = parte === "Primera Parte" ? 1 : parte === "Segunda Parte" ? 2 : 0;
    g.campo[k] = i("estado") === "Campo" ? 1 : 0;
  }
  if (!cols || !por.size) throw new Error(`${path.basename(fichero)}: vacío`);
  /* Referencia común: el primer segundo entero de todo el fichero (ms UTC). */
  const refS = Math.floor(t0);
  /* Dónde empieza y acaba cada parte para Catapult (el botón de los preparadores), en s desde la referencia. */
  const partes = {};
  for (const g of por.values())
    for (let k = 0; k < g.n; k++) {
      const p = g.parte[k];
      if (!p) continue;
      const t = g.s[k] - refS;
      partes[p] ??= { ini: t, fin: t };
      if (t < partes[p].ini) partes[p].ini = t;
      if (t > partes[p].fin) partes[p].fin = t;
    }
  const jugadores = [];
  for (const g of por.values()) {
    const n = g.n;
    /* Por orden de hora (vienen ordenados; por si acaso). */
    let ordenado = true;
    for (let k = 1; k < n && ordenado; k++) if (g.s[k] < g.s[k - 1]) ordenado = false;
    const idx = Array.from({ length: n }, (_, k) => k);
    if (!ordenado) idx.sort((x, y) => g.s[x] - g.s[y]);
    const toma = (arr, T) => {
      const r = new T(n);
      for (let k = 0; k < n; k++) r[k] = arr[idx[k]];
      return r;
    };
    const s = toma(g.s, Float64Array);
    for (let k = 0; k < n; k++) s[k] -= refS;
    const parte = toma(g.parte, Uint8Array);
    const campo = toma(g.campo, Uint8Array);
    /* Lo que dice Catapult de sus minutos en el campo, por parte, y sus tramos (en s desde la referencia). */
    const min = { 1: 0, 2: 0 };
    const tramos = [];
    let abierto = null;
    for (let k = 0; k < n; k++) {
      const dentro = campo[k] && parte[k];
      if (dentro) {
        const dt = k > 0 ? Math.min(0.15, s[k] - s[k - 1]) : 0.1;
        min[parte[k]] += dt / 60;
        if (!abierto || abierto.parte !== parte[k] || s[k] - abierto.b > 2) {
          abierto = { parte: parte[k], a: s[k], b: s[k] };
          tramos.push(abierto);
        } else abierto.b = s[k];
      }
    }
    jugadores.push({
      fichero,
      nombre: g.nombre,
      atleta: g.nombre,
      idCatapult: g.id,
      posicion: g.posicion,
      periodo: "",
      device: "",
      refMs: refS * 1000,
      unidades: "Kilometers Per Hour",
      recorte: { cabezaS: 0, colaS: 0 },
      n,
      s,
      v: toma(g.v, Float32Array),
      a: toma(g.a, Float32Array),
      odo: toma(g.odo, Float64Array),
      lat: toma(g.lat, Float64Array),
      lon: toma(g.lon, Float64Array),
      pl: toma(g.pl, Float32Array),
      hr: toma(g.hr, Uint16Array),
      q: new Float32Array(n).fill(NaN),
      hdop: new Float32Array(n).fill(NaN),
      /* Sin HDOP ni satélites en este formato: 255 = «con señal», 0 = muestra sin posición. */
      sats: (() => {
        const sin = toma(g.sinSenal, Uint8Array);
        const r = new Uint8Array(n);
        for (let k = 0; k < n; k++) r[k] = sin[k] ? 0 : 255;
        return r;
      })(),
      catapult: {
        min1: Math.round(min[1] * 10) / 10,
        min2: Math.round(min[2] * 10) / 10,
        tramos: tramos.map((t) => ({ parte: t.parte, a: Math.round(t.a * 10) / 10, b: Math.round(t.b * 10) / 10 })),
      },
    });
  }
  return { actividad, fecha, refMs: refS * 1000, partes, jugadores };
}
