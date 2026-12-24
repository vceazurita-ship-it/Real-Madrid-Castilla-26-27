"""
LOS MODELOS DE LA JUGADA EN 3D (24/12/2026).

    .cache/vision/venv/Scripts/python.exe -I scripts/vision3d/modelos.py            baja, comprueba y exporta
    .cache/vision/venv/Scripts/python.exe -I scripts/vision3d/modelos.py --comprueba sólo comprueba los hashes

Los pesos .pt de YOLO son pickle de Python: al cargarlos EJECUTAN código. Por
eso, con cada uno:

  1. Se baja SÓLO de la fuente oficial de su proyecto (releases de GitHub de
     ultralytics; los enlaces de Google Drive que publica el repositorio
     roboflow/sports en examples/soccer/setup.sh) a su propia carpeta nueva
     bajo .cache/vision/modelos/<nombre>/.
  2. Se apunta su SHA-256 en modelos.json la primera vez y en las siguientes se
     exige el mismo (si cambia, no se carga).
  3. ANTES de cargarlo se leen sin ejecutar los «GLOBAL» del pickle (qué
     clases/funciones mandaría importar): sólo se aceptan torch, ultralytics,
     collections, numpy y un puñado de builtins inocuos. Cualquier otro (os,
     subprocess, eval, exec, builtins.getattr…) lo para.
  4. Se carga una sola vez para exportarlo a ONNX. El motor de cada noche usa
     sólo el .onnx con onnxruntime: no vuelve a cargar pickle.
"""

from __future__ import annotations

import hashlib
import json
import pickletools
import sys
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
MODELOS = RAIZ / ".cache" / "vision" / "modelos"
REGISTRO = MODELOS / "modelos.json"

FUENTES = {
    # Jugadores / porteros / árbitros / balón de fútbol (YOLOv8x afinado por Roboflow).
    "football-player-detection": {
        "gdrive": "17PXFNlx-jI7VjVo_vQnB1sONjRyvoB-q",
        "origen": "github.com/roboflow/sports · examples/soccer/setup.sh (Google Drive publicado por el proyecto)",
        "imgsz": 1280,
        "tarea": "detect",
    },
    # 32 puntos clave del campo (YOLOv8x-pose de Roboflow).
    "football-pitch-detection": {
        "gdrive": "1Ma5Kt86tgpdjCTKfum79YMgNnSjcoOyf",
        "origen": "github.com/roboflow/sports · examples/soccer/setup.sh (Google Drive publicado por el proyecto)",
        "imgsz": 640,
        "tarea": "pose",
    },
}

PERMITIDOS = (
    "torch.",
    "ultralytics.",
    "collections.OrderedDict",
    "collections.defaultdict",
    "numpy.core.multiarray._reconstruct",
    "numpy.core.multiarray.scalar",
    "numpy._core.multiarray._reconstruct",
    "numpy._core.multiarray.scalar",
    "numpy.ndarray",
    "numpy.dtype",
    "builtins.set",
    "__builtin__.set",
    "builtins.slice",
    "builtins.frozenset",
    "datetime.datetime",
    "_codecs.encode",
    "argparse.Namespace",
    "types.SimpleNamespace",
    "pathlib.PosixPath",
    "pathlib.WindowsPath",
)
PROHIBIDOS = ("torch.load", "torch.hub", "torch.jit", "torch.ops", "torch.utils.cpp_extension", "torch._C._load")


def sha256(f: Path) -> str:
    h = hashlib.sha256()
    with f.open("rb") as fh:
        for trozo in iter(lambda: fh.read(1 << 20), b""):
            h.update(trozo)
    return h.hexdigest()


def globales_del_pickle(f: Path) -> set[str]:
    """Qué importaría el pickle (sin ejecutarlo)."""
    salida: set[str] = set()
    with zipfile.ZipFile(f) as z:
        pkls = [n for n in z.namelist() if n.endswith(".pkl")]
        for n in pkls:
            datos = z.read(n)
            cadenas: list[str] = []
            for op, arg, _pos in pickletools.genops(datos):
                if op.name in ("SHORT_BINUNICODE", "BINUNICODE", "UNICODE", "BINUNICODE8", "SHORT_BINSTRING", "BINSTRING", "STRING"):
                    cadenas.append(str(arg))
                elif op.name == "GLOBAL":
                    salida.add(str(arg).replace(" ", "."))
                elif op.name == "STACK_GLOBAL":
                    if len(cadenas) >= 2:
                        salida.add(f"{cadenas[-2]}.{cadenas[-1]}")
                    else:
                        salida.add("?STACK_GLOBAL")
    return salida


def revisa(f: Path) -> list[str]:
    malos = []
    for g in sorted(globales_del_pickle(f)):
        if g.startswith(PROHIBIDOS) or not g.startswith(PERMITIDOS):
            malos.append(g)
    return malos


def baja_github(url: str, destino: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "vision3d"})
    with urllib.request.urlopen(req, timeout=300) as r, destino.open("wb") as fh:
        while True:
            trozo = r.read(1 << 20)
            if not trozo:
                break
            fh.write(trozo)


def baja_gdrive(fid: str, destino: Path) -> None:
    import gdown  # instalado en el venv

    gdown.download(id=fid, output=str(destino), quiet=True)


def main() -> int:
    solo_comprueba = "--comprueba" in sys.argv
    MODELOS.mkdir(parents=True, exist_ok=True)
    registro = json.loads(REGISTRO.read_text("utf8")) if REGISTRO.exists() else {}
    fallos = 0
    for nombre, info in FUENTES.items():
        carpeta = MODELOS / nombre
        pt = carpeta / f"{nombre}.pt"
        onnx = carpeta / f"{nombre}.onnx"
        if not pt.exists():
            if solo_comprueba:
                print(f"{nombre}: no está")
                fallos += 1
                continue
            if carpeta.exists() and any(carpeta.iterdir()):
                print(f"{nombre}: la carpeta {carpeta} no está vacía y falta el .pt; no se toca")
                fallos += 1
                continue
            carpeta.mkdir(parents=True, exist_ok=True)
            print(f"{nombre}: bajando de {info['origen']}")
            if "url" in info:
                baja_github(info["url"], pt)
            else:
                baja_gdrive(info["gdrive"], pt)
        h = sha256(pt)
        anterior = registro.get(nombre, {}).get("sha256")
        if anterior and anterior != h:
            print(f"{nombre}: EL HASH HA CAMBIADO ({anterior} → {h}); no se usa")
            fallos += 1
            continue
        malos = revisa(pt)
        if malos:
            print(f"{nombre}: el pickle pide importar cosas no permitidas: {malos}; no se carga")
            fallos += 1
            continue
        registro[nombre] = {
            "sha256": h,
            "bytes": pt.stat().st_size,
            "origen": info["origen"],
            "url": info.get("url") or f"https://drive.google.com/uc?id={info['gdrive']}",
            "imgsz": info["imgsz"],
            "tarea": info["tarea"],
            "globales": sorted(globales_del_pickle(pt)),
        }
        print(f"{nombre}: sha256 {h} · {pt.stat().st_size / 1e6:.1f} MB · pickle revisado")
        if not onnx.exists() and not solo_comprueba:
            from ultralytics import YOLO

            m = YOLO(str(pt), task=info["tarea"])
            out = m.export(format="onnx", imgsz=info["imgsz"], dynamic=True, simplify=True, opset=17)
            Path(out).replace(onnx)
            print(f"{nombre}: exportado a {onnx.name}")
            meta = {"nombres": m.names, "imgsz": info["imgsz"], "tarea": info["tarea"]}
            (carpeta / "meta.json").write_text(json.dumps(meta, ensure_ascii=False), "utf8")
        if onnx.exists():
            registro[nombre]["onnx_sha256"] = sha256(onnx)
    REGISTRO.write_text(json.dumps(registro, indent=1, ensure_ascii=False), "utf8")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
