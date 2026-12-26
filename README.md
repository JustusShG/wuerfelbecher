# Würfelbecher

Fünf Würfel und ein beiger Lederbecher in 3D. Läuft ohne Installation im Handy-Browser.

**Spielen:** https://justusshg.github.io/wuerfelbecher/

- Tippen oder auf „Würfeln“ drücken. Mit „Schütteln an“ reicht es, das Handy zu schütteln.
- Jede Zahl von 1 bis 6 hat genau die Chance 1/6 (16,67 %). Der Zufall kommt aus `crypto.getRandomValues`; Werte, die nicht gleichmäßig durch 6 teilbar sind, werden verworfen.
- Unter „Chancen“ kannst du das mit 600.000 Testwürfen nachprüfen.

## Entwickeln

    npm install
    npm run build

Der Code liegt in `src/`, der Build schreibt alles in eine einzige `index.html`.
Gebaut mit [three.js](https://threejs.org) und [cannon-es](https://github.com/pmndrs/cannon-es) (beide MIT-Lizenz).
