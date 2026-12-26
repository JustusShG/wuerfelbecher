# Würfelbecher

Fünf Würfel und ein beiger Lederbecher in 3D. Läuft ohne Installation im Handy-Browser.

**Spielen:** https://justusshg.github.io/wuerfelbecher/

- **Schütteln:** hin und her wischen, dann loslassen – der Becher wird umgestülpt. Mit „Handy schütteln an“ geht es auch mit dem ganzen Handy.
- **Ansehen:** ein Stück nach oben wischen und halten. Loslassen deckt die Würfel wieder zu.
- Angezeigt wird, wie oft welche Zahl liegt, z. B. „3× 2, 2× 1“.
- Jede Zahl von 1 bis 6 hat genau die Chance 1/6 (16,67 %). Der Zufall kommt aus `crypto.getRandomValues`; Werte, die nicht gleichmäßig durch 6 teilbar sind, werden verworfen.
- Unter „Chancen“ kannst du das mit 600.000 Testwürfen nachprüfen.

## Entwickeln

    npm install
    npm run build

Der Code liegt in `src/`, der Build schreibt alles in eine einzige `index.html`.
Gebaut mit [three.js](https://threejs.org) (MIT-Lizenz).
