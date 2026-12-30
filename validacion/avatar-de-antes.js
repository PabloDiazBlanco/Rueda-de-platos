// El dibujo de los dos muñecos que había antes de poder elegir, pieza a pieza y con su encuadre en el círculo de Ajustes: con qué se compara el de ahora en
// validacion/avatar-pruebas.js. Quien lo tiene lo tiene que ver igual, y esto es lo que lo protege. No forma parte de la app.
//
// Escrito aparte a propósito, y sacado de aquella versión (ui/comun/avatar.jsx, `AvatarChibi`), no de ui/avatar/de-antes.jsx: si este caso falla, lo que se
// arregla es el dibujo, no esta copia. Cada línea es una pieza, en el orden en que se pintan, con sus atributos por orden alfabético (`lineaDe`).
const COMUN = `
svg aria-hidden=true height=54 viewBox=-13 -43 26 26 width=54
ellipse cx=0 cy=0 fill=#000 opacity=0.15 rx=9 ry=3
g data-pierna=a
rect fill=#3a3d38 height=9 rx=2 width=4.6 x=-5.6 y=-10
rect fill=#fffdf7 height=3.4 rx=1.7 width=6 x=-6.4 y=-2.6
g data-pierna=b
rect fill=#3a3d38 height=9 rx=2 width=4.6 x=1 y=-10
rect fill=#fffdf7 height=3.4 rx=1.7 width=6 x=0.4 y=-2.6
g data-cuerpo=
rect fill=#2f6b4f height=14 rx=6 width=15 x=-7.5 y=-22
rect fill=#2f6b4f height=10 rx=2.1 width=4.2 x=-10.2 y=-20
rect fill=#2f6b4f height=10 rx=2.1 width=4.2 x=6 y=-20
circle cx=-8.1 cy=-9.5 fill=#e8c9a6 r=2.3
circle cx=8.1 cy=-9.5 fill=#e8c9a6 r=2.3
path d=M-3.5,-22 Q0,-18.5 3.5,-22 fill=none stroke-width=1.4 stroke=#9fc1ad
circle cx=0 cy=-30 fill=#e8c9a6 r=8.6
circle cx=-3.1 cy=-29.4 fill=#2b2b26 r=1.15
circle cx=3.1 cy=-29.4 fill=#2b2b26 r=1.15
path d=M-2.2,-25.6 Q0,-24 2.2,-25.6 fill=none stroke-linecap=round stroke-width=1 stroke=#2b2b26
circle cx=-5.4 cy=-26.8 fill=#e8a68a opacity=0.55 r=1.4
circle cx=5.4 cy=-26.8 fill=#e8a68a opacity=0.55 r=1.4`;

const COLETA = `
path d=M-8.8,-30 Q-9.6,-39.6 0,-39.8 Q9.6,-39.6 8.8,-30 Q8,-35 3,-35.2 Q-1,-33.2 -5,-35 Q-8,-34 -8.8,-30 Z fill=#3a3d38
path d=M7.4,-35 Q15,-34 13.4,-25 Q12.4,-21 9.6,-22.6 Q11.4,-28 7.6,-30.6 Z fill=#3a3d38
rect fill=#d9a441 height=4 rx=1.4 width=3 x=6.6 y=-35.4`;
const CORTO = `
path d=M-8.8,-30.5 Q-9.4,-39.6 0,-39.8 Q9.4,-39.6 8.8,-30.5 Q7,-34.8 1,-34.6 Q-5,-34.8 -8.8,-30.5 Z fill=#3a3d38`;

const lineas = (texto) => texto.trim().split("\n");
export const DIBUJO_DE_ANTES = { mujer: lineas(COMUN + COLETA), hombre: lineas(COMUN + CORTO) };

const lineaDe = (el) => [el.tagName, ...[...el.attributes].map((a) => `${a.name}=${a.value}`).sort()].join(" ");
export const piezasDe = (svg) => [svg, ...svg.querySelectorAll("*")].map(lineaDe);
