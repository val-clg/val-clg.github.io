#!/usr/bin/env python3
"""Les icônes de Klutchy (30 décembre 2026) : pleines, penchées, coupées comme l'écusson du logo (en haut à gauche et en bas à droite).
Aucun trait fin, aucun arrondi. Chaque dessin est droit dans une grille de 24, le penché est ajouté ici.
Lancer depuis la racine du projet : python3 outils/icones/icones.py   (réécrit les <symbol> d'index.html)
Non touchées, car elles montrent un vrai bouton du téléphone : ios-share, addsq, kebab. boost : déjà à nous."""
import re, pathlib
P = {  # nom : (dessin, penché)
 "home": "M12 2.5 22 10.5V21.5H14.5V15H9.5V21.5H2V10.5Z",
 "compass": "M7 2.5H21.5V17L17 21.5H2.5V7ZM17 7 13.8 13.8 7 17 10.2 10.2Z",
 "users": "M6 3.5H12.5V9.3L10.7 11.1H4.5V5ZM1.5 20.5V16.6L5 13.1H15V20.5ZM14.6 3.5H19.5V9.3L17.7 11.1H14.6ZM17 13.1H22.5V20.5H17Z",
 "bell": "M8 4.5 10.5 2.2H13.5L16 4.5 18.2 8V13.8L21 17.5H3L5.8 13.8V8ZM9.3 19.2H14.7L13.2 22H10.8Z",
 "msg": ("M1.8 10.6 22.5 2 15.6 22 11.6 14.6 17 8 9.8 12.9Z", 0),
 "inbox": "M5 4H19L22 13V20H2V13ZM7 6.8 5.2 12.4H9L10.5 15H13.5L15 12.4H18.8L17 6.8Z",
 "chart": "M3 13H7.6V21H3ZM9.7 3H14.3V21H9.7ZM16.4 8.5H21V21H16.4Z",
 "clock": "M7.5 2.5H21.5V16.5L16.5 21.5H2.5V7.5ZM10.7 6.4V12.9L15.6 15.7 16.8 13.6 13.2 11.5V6.4Z",
 "gear": "M3 5.8H11.5V3.3H16.7V5.8H21V8.4H16.7V10.9H11.5V8.4H3ZM3 15.6H6.5V13.1H11.7V15.6H21V18.2H11.7V20.7H6.5V18.2H3Z",
 "target": "M6 3.5H21.5V10.3H2.5V7ZM2.5 12H9.8V15.4H14.2V12H21.5V20.5H2.5Z",
 "tag": ("M3 3H12.5L21.5 12 12 21.5 3 12.5ZM6.4 6.4V9.8H9.8V6.4Z", 0),
 "scissors": ("M2.5 2.8H9.2V9.5H2.5ZM4.8 5.1V7.2H6.9V5.1ZM2.5 14.5H9.2V21.2H2.5ZM4.8 16.8V18.9H6.9V16.8ZM9.6 7.6 22 18.6H18.2L8 9.9ZM9.6 16.4 22 5.4H18.2L8 14.1Z", 0),
 "music": "M8.5 4.6 20.5 2.3V17L18 19.5H13.3V15.4H17.8V8L11.2 9.3V19L8.7 21.5H4V17.4H8.5Z",
 "film": "M3 4H21V20H3ZM5 6.2V8.6H7.2V6.2ZM5 10.8V13.2H7.2V10.8ZM5 15.4V17.8H7.2V15.4ZM16.8 6.2V8.6H19V6.2ZM16.8 10.8V13.2H19V10.8ZM16.8 15.4V17.8H19V15.4ZM9.8 8.3V15.7L15 12Z",
 "plus": ("M10.3 3.5H13.7V10.3H20.5V13.7H13.7V20.5H10.3V13.7H3.5V10.3H10.3Z", 0),
 "user": "M9.5 2.5H16.5V8.8L14.5 10.8H7.5V4.5ZM3.5 21.5V16.8L7.5 12.8H20.5V21.5Z",
 "search": ("M6.8 2.3H13.4L17.9 6.8V13.4L13.4 17.9H6.8L2.3 13.4V6.8ZM8 5.3 5.3 8V12.2L8 14.9H12.2L14.9 12.2V8L12.2 5.3Z", 0),
 "slow": "M9 1.5H16V4H9ZM8 5.5H20.5V17.5L16.5 21.5H4V9.5ZM10.9 8.7V15H13.3V8.7Z",
 "lock": "M4 10.5H20V21.5H4ZM10.8 13.8V18.2H13.2V13.8ZM6.6 10.5V5.4L9.6 2.4H17.4V10.5H14.5V5.3H10.8L9.5 6.6V10.5Z",
 "save": "M5 2.5H19V21.5L12 16.3 5 21.5Z",
 "share": "M12.5 3.3 22.3 11 12.5 18.7V14.2H8.8L2.8 20.5V12.2L7 8H12.5Z",
 "flag": "M3.5 2.5H6.4V21.5H3.5ZM8 3.5H21L17.6 8.6 21 13.7H8Z",
 "shield": ("M12 1.8 20.5 5V12.2L12 22.2 3.5 12.2V5Z", 0),
 "mail": "M2.5 4.8H21.5L12 12.3ZM2.5 7.6 12 15.1 21.5 7.6V19.5H2.5Z",
 "doc": "M4.5 2.5H12.8V9H19.5V21.5H4.5ZM14.6 2.5 19.5 7.2H14.6ZM7.5 12V13.9H16.5V12ZM7.5 16V17.9H13.5V16Z",
 "trash": "M9 2.3H15V4.6H20.5V7.4H3.5V4.6H9ZM5 9H19L17.8 21.7H6.2ZM8.9 11.5V18.7H10.9V11.5ZM13.1 11.5V18.7H15.1V11.5Z",
 "x": ("M4.3 6.7 6.7 4.3 12 9.6 17.3 4.3 19.7 6.7 14.4 12 19.7 17.3 17.3 19.7 12 14.4 6.7 19.7 4.3 17.3 9.6 12Z", 0),
 "back": ("M15.4 3.2 17.9 5.7 11.6 12 17.9 18.3 15.4 20.8 6.6 12Z", 0),
 "dots": "M2.7 9.8H7.1V14.2H2.7ZM9.8 9.8H14.2V14.2H9.8ZM16.9 9.8H21.3V14.2H16.9Z",
 "edit": ("M15.8 2.2 21.8 8.2 8.2 21.8H2.2V15.8ZM13.1 7.9 16.1 10.9 17.6 9.4 14.6 6.4Z", 0),
 "swap": "M7.8 2V5.8H20.5V9.3H7.8V13.1L2 7.55ZM16.2 10.9V14.7H3.5V18.2H16.2V22L22 16.45Z",
 "logout": "M12.5 2.8H21V21.2H12.5V18.2H17.8V5.8H12.5ZM9.2 6.2V10.3H15.5V13.7H9.2V17.8L2.5 12Z",
 "camera": "M8.5 3.8H15.5L17.5 7H22V20.2H2V7H6.5ZM10.2 10 8.3 11.9V16.6H13.8L15.7 14.7V10Z",
 "copy": "M8.5 8.5H21.5V21.5H8.5ZM2.5 2.5H15.5V6.2H6.2V15.5H2.5Z",
 "muted": ("M2 8.5H6.6L12.6 3.4V20.6L6.6 15.5H2ZM14.8 10.1 16.5 8.4 18.5 10.4 20.5 8.4 22.2 10.1 20.2 12.1 22.2 14.1 20.5 15.8 18.5 13.8 16.5 15.8 14.8 14.1 16.8 12.1Z", 0),
 "sound": ("M2 8.5H6.6L12.6 3.4V20.6L6.6 15.5H2ZM14.9 8.4H17.3V15.6H14.9ZM19.2 5.2H21.6V18.8H19.2Z", 0),
 "play": ("M6 3 21 12 6 21Z", 0),
 "mic": "M10 2.2H16V10.6L13.8 12.8H8V4.2ZM4 9.3H6.5V13.6L8.6 15.7H15.2L17.4 13.5V9.3H20V14.7L16.4 18.3H13.3V21.8H10.6V18.3H7.4L4 14.9Z",
 "phone-off": ("M1.8 14.4 5.4 10.2 9 8.6H15L18.6 10.2 22.2 14.4 19.6 18.8 15.4 16.7V13.8H8.6V16.7L4.4 18.8Z", 0),
 "swords": ("M6.3 5.5H17.7L22.5 19H17L14.4 15.8H9.6L7 19H1.5ZM7.7 8.1V9.8H6V11.9H7.7V13.6H9.8V11.9H11.5V9.8H9.8V8.1ZM14.2 9.3V12.3H17.2V9.3Z", 0),
 "chats": "M4.5 3H16V12.3H8.3L4.6 15.8V12.3H2.5V5ZM18 7.6H22V15.4L20.4 17V20.7L16.6 17H9.4V14.4H18Z",
 "trophy": "M6.5 2.5H17.5V4.8H22V9L18.6 12.4H16.8L13.7 15V17.8H17.2V21.5H6.8V17.8H10.3V15L7.2 12.4H5.4L2 9V4.8H6.5ZM4.4 7.1V8L6.5 10.1V7.1ZM17.5 7.1V10.1L19.6 8V7.1Z",
 "download": "M10.2 2.3H13.8V9.8H18.9L12 16.6 5.1 9.8H10.2ZM3.3 18.4H20.7V21.7H3.3Z",
 "rocket": "M13 2.5H21.5V11L13.8 18.7 11.6 16.5 7.5 12.4 5.3 10.2ZM14.6 6.4V9.4H17.6V6.4ZM3 21V16.2L5.8 13.4 10.6 18.2 7.8 21Z",
 "card": "M6.5 3H22V18L18.5 21H2V6.5ZM6 7.5V13.5H11.5V7.5ZM13.8 7.5V9.8H19V7.5ZM13.8 11.2V13.5H19V11.2ZM6 15.6V17.6H19V15.6Z",
 # Hype : l'écusson lui-même. Hyper un clip, c'est y poser l'écusson qui le fait monter de rang.
 "bolt": "M7.2 1.8H22.5V16.8L17 22.2H1.5V7.4ZM7 5.6V18.4H10.6V14.7L11.4 13.7 14 18.4H18L13.8 11.2 17.8 5.6H13.8L10.6 10.2V5.6Z",
}
G = '<g transform="translate(1.7 0) skewX(-8)">{}</g>'
def sym(n, d, pente=1, plus=""):
    p = f'<path fill-rule="evenodd" d="{d}"/>{plus}'
    return f'<symbol id="i-{n}" viewBox="0 0 24 24" fill="currentColor" stroke="none">{G.format(p) if pente else p}</symbol>'
S = {n: sym(n, *(v if isinstance(v, tuple) else (v,))) for n, v in P.items()}
# la loupe : le manche est posé contre le verre, sans jour entre les deux
S["search"] = sym("search", *P["search"], plus='<path d="M14.1 16.2 16.2 14.1 22.4 20.3 20.3 22.4Z"/>')
# deux états (vide, rempli) : contour épais, rempli par --if quand c'est aimé
S["heart"] = '<symbol id="i-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="miter"><path style="fill:var(--if,none)" d="M12 20.3 3.2 11.5V7L6.4 3.8H9L12 6.8 15 3.8H17.6L20.8 7V11.5Z"/></symbol>'
S["chat"] = '<symbol id="i-chat" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="miter">' + G.format('<path style="fill:var(--if,none)" d="M6.6 3.7H20.8V13.6L17 17.4H11.6L6.6 21.2V17.4H3.2V7.1Z"/><path style="fill:var(--id,currentColor)" stroke="none" d="M7.4 9.4H9.6V11.7H7.4ZM11 9.4H13.2V11.7H11ZM14.6 9.4H16.8V11.7H14.6Z"/>') + '</symbol>'
S["mic-off"] = '<mask id="mOff" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path fill="#fff" d="M0 0h24v24H0z"/><path stroke="#000" stroke-width="6.4" d="M1 1 23 23"/></mask><symbol id="i-mic-off" viewBox="0 0 24 24" fill="currentColor" stroke="none"><g mask="url(#mOff)">' + G.format(f'<path d="{P["mic"]}"/>') + '</g><path d="M3.3 1.5 22.5 20.7 20.7 22.5 1.5 3.3Z"/></symbol>'
if __name__ == "__main__":
    f = pathlib.Path("index.html"); t = f.read_text(encoding="utf-8")
    t = re.sub(r'<mask id="mOff".*?</mask>', "", t)
    for n, s in S.items():
        t, k = re.subn(rf'<symbol id="i-{n}" .*?</symbol>', lambda m: s, t, count=1, flags=re.S)
        if not k: t = t.replace('<symbol id="i-dots"', s + '\n  <symbol id="i-dots"', 1)  # nouvelle icône
    f.write_text(t, encoding="utf-8"); print(len(S), "icônes")
