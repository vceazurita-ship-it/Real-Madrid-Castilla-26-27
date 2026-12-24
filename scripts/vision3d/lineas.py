"""
Las rayas y el césped de los fotogramas con puntos clave (24/12/2026).

    python -I scripts/vision3d/lineas.py <clip.mp4> <crudo.npz> <salida-lineas.npz>

Es barato (sin redes): decodifica el clip y, en cada fotograma con puntos
clave, guarda la máscara de rayas blancas (640 × 360, en bits) y la del
césped, sin los jugadores detectados. Lo usa analisis.py para elegir, entre
las homografías que proponen los puntos clave, la que casa con las rayas.
"""

from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from calibra import cesped_grande, mascara_cesped, mascara_lineas  # noqa: E402


def calcula(clip: Path, cr: dict):
    kf = set(int(f) for f in cr["kp_f"])
    cap = cv2.VideoCapture(str(clip))
    fs, ms, vs = [], [], []
    f = 0
    while True:
        ok, img = cap.read()
        if not ok:
            break
        if f in kf:
            base = f - f % 3
            d = (cr["det_f"] == base) & (cr["det_clase"] != 0)
            campo = cesped_grande(img)
            m = mascara_lineas(img, cr["det_caja"][d], campo)
            fs.append(f)
            ms.append(np.packbits(m > 0, axis=None))
            vs.append(np.packbits(mascara_cesped(img, campo) > 0, axis=None))
        f += 1
    forma = m.shape if fs else (360, 640)
    return {"lin_f": np.array(fs, np.int32), "lin_m": np.array(ms), "lin_v": np.array(vs), "lin_forma": np.array(forma)}


if __name__ == "__main__":
    cr = dict(np.load(sys.argv[2]))
    np.savez_compressed(sys.argv[3], **calcula(Path(sys.argv[1]), cr))
