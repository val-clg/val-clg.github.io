#!/usr/bin/env python3
"""Emblèmes de rang Klutchy : pin's émaillés. Chaque rang coupe un coin de plus
(le biais du bouton Hype) jusqu'à l'écusson du logo au rang légendaire.
Lancer depuis la racine du dépôt : python3 outils/rangs/pins.py
Remplace les symboles #rk-* de index.html et écrit assets/ranks/rk_*.svg.
Après un changement : augmenter ?v=N de rk_ dans js/export.js et la version de sw.js."""
import json, math, sys

SK = math.tan(math.radians(8))   # le pin penche comme les titres (italique)
CX, CY = 16, 16

def sk(x, y):                     # penché autour du centre
    return (x - (y - CY) * SK, y)

def path(pts):
    p = [sk(*q) for q in pts]
    return "M" + " ".join(f"{x:.2f} {y:.2f}" for x, y in p) + "Z"

def inset(pts, d):
    """décale un polygone convexe (sens horaire, y vers le bas) vers l'intérieur de d"""
    n = len(pts); lines = []
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy)
        nx, ny = -dy / L, dx / L          # normale intérieure (sens horaire écran)
        lines.append(((x1 + nx * d, y1 + ny * d), (dx, dy)))
    out = []
    for i in range(n):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        den = d1[0] * d2[1] - d1[1] * d2[0]
        t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
        out.append((p1[0] + d1[0] * t, p1[1] + d1[1] * t))
    return out

def clip(subj, win):
    """découpe le polygone subj par le polygone convexe win (Sutherland-Hodgman, sens horaire)"""
    out = subj
    for i in range(len(win)):
        a, b = win[i], win[(i + 1) % len(win)]
        inside = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0
        def cross(p, q):
            x1, y1, x2, y2 = *p, *q; x3, y3, x4, y4 = *a, *b
            d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
            t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d
            return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))
        inp, out = out, []
        for j in range(len(inp)):
            p, q = inp[j - 1], inp[j]
            if inside(q):
                if not inside(p): out.append(cross(p, q))
                out.append(q)
            elif inside(p): out.append(cross(p, q))
        if not out: break
    return out

A, B, C = 4.5, 27.5, 7.5          # carré de 23, coupe de 7,5 (≈ 1/3, comme --ecu)
SHAPES = {
    "commun":     [(A, A), (B, A), (B, B), (A, B)],
    "rare":       [(A + C, A), (B, A), (B, B), (A, B), (A, A + C)],
    "epique":     [(A + C, A), (B, A), (B, B - C), (B - C, B), (A, B), (A, A + C)],
    "legendaire": [(A + C, A), (B, A), (B, B - C), (B - C, B), (A, B), (A, A + C)],
}
# métal du contour, émail, émail sombre (bord creusé en haut à gauche)
INKS = {
    "commun":     ("#c4c7cf", "#60646d", "#4a4d55"),   # pas encore émaillé : le creux reste en métal
    "rare":       ("#e6ebf2", "#4da3ff", "#2f7fe0"),
    "epique":     ("#e6ebf2", "#b97bff", "#9256e6"),
    "legendaire": ("#e0a326", "#ffd23f", "#f0a81c"),   # or vieilli : plus sombre que la feuille, la forme reste nette
}
RIM = 2.3                         # 2 px nets à 28 px

def symbol(k):
    pts = SHAPES[k]; metal, enamel, deep = INKS[k]
    inner = inset(pts, RIM)
    s = [f'<path d="{path(pts)}" fill="{metal}"/>']
    if k == "legendaire":
        # feuille holographique des légendaires (comme leurs cadres) : bandes franches coupées en biais,
        # l'or domine, une fine bande rose et une cyan donnent le reflet irisé. Pas de dégradé lisse.
        s.append(f'<path d="{path(inner)}" fill="#ffd23f"/>')
        for band, ink in (([(0,20.5),(32,4.5),(32,10),(0,26)], "#ffe98a"),
                          ([(0,26),(32,10),(32,11),(0,27)], "#ff7ab8"),
                          ([(0,27),(32,11),(32,12),(0,28)], "#6fdcff"),
                          ([(0,32),(32,16),(32,19.5),(0,35.5)], "#ff9f2a")):
            cut = clip(band, inner)
            if len(cut) > 2: s.append(f'<path d="{path(cut)}" fill="{ink}"/>')
    else:
        s.append(f'<path d="{path(inner)}" fill="{enamel}"/>')
        # émail creusé : bande sombre le long du bord haut / gauche (la lumière vient d'en haut à droite)
        tl = inset(pts, RIM + 1.3)
        if k == "commun":
            band = [inner[3], inner[0], inner[1], tl[1], tl[0], tl[3]]
        else:
            band = [inner[-2], inner[-1], inner[0], inner[1], tl[1], tl[0], tl[-1], tl[-2]]
        s.append(f'<path d="{path(band)}" fill="{deep}"/>')
    # métal : le bord bas / gauche est dans l'ombre (deux tons francs, pas de dégradé)
    n = len(pts)
    shade = {"commun": "#7c808a", "rare": "#9aa6b8", "epique": "#9aa6b8", "legendaire": "#94590a"}[k]
    # polygone du bord ombré : du coin haut-gauche au coin bas-droit en passant par le bas-gauche
    i0 = max(i for i in range(n) if pts[i][0] == A and pts[i][1] < B)      # point haut du côté gauche
    i1 = next(i for i in range(n) if pts[i][1] == B and pts[i][0] > A)      # point droit du côté bas
    chain = [i1]; j = i1
    while j != i0: j = (j + 1) % n; chain.append(j)
    o = [pts[i] for i in chain]; ii = [inner[i] for i in reversed(chain)]
    s.insert(1, f'<path d="{path(o + ii)}" fill="{shade}"/>')
    # reflet : un trait fin le long du bord droit, en haut, là où la lumière accroche l'émail
    gl = {"commun": .45, "rare": .85, "epique": .85, "legendaire": 1}[k]
    x = B - RIM - 1.5; x1, y1 = sk(x, A + RIM + 2.2); x2, y2 = sk(x, A + RIM + 6.8)
    s.append(f'<path d="M{x1:.2f} {y1:.2f}L{x2:.2f} {y2:.2f}" stroke="#fff" stroke-opacity="{gl}" stroke-width="1.3"/>')
    return "".join(s)

def cut_piece(k):
    """le coin que la Hype fait tomber à la montée de rang : couleurs du rang d'avant"""
    prev, corner = {"rare": ("commun", [(A, A), (A + C, A), (A, A + C)]),
                    "epique": ("rare", [(B, B - C), (B, B), (B - C, B)])}[k]
    metal, enamel, _ = INKS[prev]
    return f'<path d="{path(corner)}" fill="{enamel}" stroke="{metal}" stroke-width="1.8" stroke-linejoin="miter"/>'

P = {k: symbol(k) for k in SHAPES}
P.update({f"cut-{k}": cut_piece(k) for k in ("rare", "epique")})
html = open("index.html", encoding="utf-8").read()
for k, v in P.items():
    new = f'<symbol id="rk-{k}" viewBox="0 0 32 32">{v}</symbol>'
    if f'<symbol id="rk-{k}"' in html:
        a = html.index(f'<symbol id="rk-{k}"'); b = html.index("</symbol>", a) + len("</symbol>")
        html = html[:a] + new + html[b:]
    else:                                     # nouveau symbole : à la suite des emblèmes
        a = html.index("</symbol>", html.index('<symbol id="rk-legendaire"')) + len("</symbol>")
        html = html[:a] + "\n  " + new + html[a:]
    if k.startswith("cut-"): continue
    open(f"assets/ranks/rk_{k}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="256" height="256">{v}</svg>\n')
open("index.html", "w", encoding="utf-8").write(html)
print("emblèmes mis à jour :", ", ".join(P))
