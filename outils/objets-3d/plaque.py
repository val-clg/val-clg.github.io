# La plaque « Objectifs » en haut à gauche du fil : émail jaune et coffre noir laqué. Repère de 72 px (--coin dans css/finitions.css), y vers le bas.
# blender --background --python plaque.py -- sortie.png   puis cwebp vers assets/fx/objectifs.webp (voir LISEZMOI.md)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *
P = lambda pts: [((x - 36) / 36, (36 - y) / 36) for x, y in pts]
OR = mat("or", "#ffd977", metal=1, rug=.3)
EMAIL = mat("email", "#ffcb24", rug=.5, verni=.5, vernirug=.06)
LAQUE = mat("laque", "#08080a", rug=.28, verni=1, vernirug=.02)
def tri(d): # triangle rentré de d px
    k = d * (1 + 2 ** .5); return [(d, d), (72 - k, d), (d, 72 - k)]
pose(dalle(P(tri(0)), -.10, .05, .018, trous=()), OR)
pose(dalle(P(tri(1.7)), 0, .062, .012), EMAIL)
Z0, Z1 = .05, .15
def noir(poly, trous=(), z0=Z0, z1=Z1, b=.014, m=None): o = pose(dalle(P(poly), z0, z1, b, trous=[P(t) for t in trous]), m or LAQUE); return o
def coffre():
    q = lambda pts: [((x - 21.5) * .94 + 20.8, (y - 21) * .94 + 20.6) for x, y in pts]
    noir(q([(8.5, 19.4), (8.5, 14.5), (12, 9.2), (31, 9.2), (34.5, 14.5), (34.5, 19.4)]))
    noir(q([(8.5, 22.4), (17, 22.4), (17, 26.8), (26, 26.8), (26, 22.4), (34.5, 22.4), (34.5, 33), (8.5, 33)]))
    noir(q([(19.4, 17), (23.6, 17), (23.6, 24.2), (19.4, 24.2)]), z1=Z1 + .03, m=OR)
degrade([(0, "#1a1510"), (.5, "#16130e"), (.62, "#d8d2c4"), (1, "#ffffff")], 1.0, 1)
zone((-2.6, 3.0, 3.4), 1.8, 238, vers=(-.4, .4, 0)); zone((2.6, .2, 3.2), 1.2, 62, "#fff6e0", vers=(-.4, .4, 0))
cam = camera((0, 0, 6), (0, 0, 0)); cam.data.type = "ORTHO"; cam.data.ortho_scale = 2
moteur(432, 432, 96, True, "Standard")
coffre(); rendu(args()[0])
