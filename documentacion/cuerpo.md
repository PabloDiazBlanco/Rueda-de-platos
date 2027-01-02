# Área Cuerpo

Léelo antes de tocar `ui/cuerpo/`, `ui/peso/`, `ui/informes/`, `ui/estado/cuerpo.js`, `ui/estado/peso.js`,
`logica/informes.js`, `cuerpo-series.js`, `cuerpo-diario.js`, `periodo.js`, `peso.js` o
`resumen-mensual.js`. Decisiones: `local/ideas/esteticas/registro.md` («DECISIONES FINALES», bloque
CUERPO); maquetas `local/ideas/esteticas/v3-04-informes.html` a `v3-08-bascula.html` y el criterio de
gráficas, `local/ideas/esteticas/09-graficas.html`. El mapa corporal tiene su propio documento
(`mapa-corporal.md`).

## Archivos

- `ui/cuerpo/`: `informes.jsx` (`textosInforme`), `constructor.jsx`, `pie-informes.jsx`, `graficas.jsx`; `sueno.jsx` y sus dibujos
  (`sueno-dibujos.jsx`: el arco, la luna y las caras), `pasos.jsx` y los suyos (`pasos-dibujos.jsx`: el paseo; `andando.jsx`: el muñeco de
  lado), `periodo.jsx` (el permiso y el calendario; `leerCopiaPeriodo`), `piezas.jsx` (lo que comparten Sueño, Pasos y Peso: la escena de
  arriba, la tarjeta, las barras de la semana, «Júntalo con otra cosa») y `tema.js` (los colores de sus dibujos: `CIELO`, `PASEO`, `BANO`).
- `ui/peso/`: `seguimiento.jsx` (la pantalla Peso, premium), `bascula.jsx`, `pesadas.jsx` («Tus pesadas»), `hojas.jsx` (cada cuánto y pausar),
  `progresion.jsx` («Tu progresión», su propia pantalla) y `grafica.jsx` (la gráfica y `documentoSeguimiento`, para compartir).
- `ui/informes/`: `raiz.jsx` (las tarjetas de Informes), `nutricion.jsx` y `entreno.jsx` (los del mes) y `mes.jsx` (sus piezas comunes).
- `ui/entreno/aviso-actividad.jsx` y `aviso-grupos.jsx` (los avisos, que se ven en Entrenar).
- Estado: `ui/estado/cuerpo.js` (`useCuerpo`), `ui/estado/peso.js`.
- Lógica: `informes.js`, `cuerpo-series.js`, `cuerpo-diario.js`, `periodo.js`, `peso.js`,
  `resumen-mensual.js`.

## Reglas de esta área

- **Todo es solo lectura**: nada cambia objetivos ni menús. Alimentar el gasto con lo registrado tocaría
  `calcularObjetivosPerfil` y necesitaría antes su estudio en los PDF divulgativos.
- **Honestidad estadística**: una relación es una «pista»; mínimo 14 días o 6 semanas con las dos cosas;
  |r| < 0,2 sin relación, 0,2-0,4 débil, 0,4-0,6 pista, ≥ 0,6 clara. La interfaz siempre dice que no implica
  causa.
- **Un hueco es `null`, nunca un 0 inventado** (pasos vacíos = sin dato).
- **El período va a la cuenta con un permiso propio** (abajo, «El período en la cuenta»). No sale a la IA, ni a las estadísticas,
  ni al registro de errores: un fallo suyo se queda en la consola (nunca `registrarError`), y un archivo nuevo que lo use no lleva
  «periodo» en el nombre sin añadirlo antes a los filtros del registro, los de la app y los del servidor (`backend.md`).
- **Criterio de gráficas**: verde = lo tuyo, mostaza = referencia, óxido = fuera de rango, gris = sin dato;
  varias variables, en verde, naranja, ciruela y café. Tocar escribe el valor en una línea fija (`Lectura`);
  botón verde «Gráfica»; un solo selector de rango (1 mes · 3 meses · 1 año · Todo).
- Hambre y energía están **descartadas**: no existen como variables.
- Claves propias con su versión y migración en `logica/cuerpo-diario.js` (grupo «Cuerpo: sueño, pasos y
  favoritos» de `validacion/`): **no pasan por `migrateData`**.
- **Sueño, pasos y favoritos van por el motor de sincronización entre aparatos** (R4, subtarea S1b;
  `sincronizacion.md`): son las primeras claves que pasan por él. `useCuerpo` ya no guarda el documento entero: cada
  toque es una operación (`ponerNoche`, `quitarSueno`, `ponerPasos`, `quitarPasos`, `ponerFavorito`,
  `quitarFavorito`, en `OPERACIONES_CUERPO`) que se ve al momento, espera en la cola del aparato y sale cuando hay
  conexión; lo que se apunta en otro aparato aparece solo. Cada dato lleva su sello (`dias.<fecha>.sueno`,
  `dias.<fecha>.pasos`, `lista.<id>`): si dos aparatos cambian el mismo, gana el cambio hecho más tarde. La estrella ya
  no «alterna»: poner y quitar son operaciones distintas (un «alternar» repetido tras una respuesta perdida deshacía lo
  hecho). El hook manda solo lo que cambia (los mismos valores no crean una operación). Los formularios se ponen al día
  con lo que llega de otro aparato, salvo mientras se están tocando: el campo de los pasos si se ha escrito algo en él (el cursor dentro no cuenta), y
  el de Sueño (el cielo y la hoja, con las mismas reglas: `useNoche`) en cuanto se mueven las horas (lo de la persona es lo que se apunta);
  si solo se ha elegido cara, se respeta la cara y las horas sí se ponen al día.
- **Favoritos del constructor**: el favorito guarda el montaje con su `pregunta` siempre de texto. Un montaje propio
  (una pregunta hecha a la que se le ha cambiado un hueco, o la pregunta libre) va como `"libre"`, y su id sale del
  mismo `spec` que se guarda, para que al abrirlo desde Informes la estrella salga encendida. Las versiones viven en `VERSIONES`
  (`logica/versiones.js`). Las migraciones del diario, los favoritos y el período **conservan lo que no conocen**
  (un campo de un día o de un sueño, un favorito con algo de más), para que una copia vieja de la app no lo borre;
  un favorito de un tipo desconocido sí se quita. Corregir a mano un sueño lo rehace entero.
- El período comprueba su versión al leer y antes de escribir, porque no pasa por `window.storage`: con una
  versión mayor no escribe y la app pasa a «Actualiza FoodDraft» (`datos.md`, «Versiones y copias viejas de la
  app»).
- Si cambias la regla de días sugeridos de pesaje (`esDiaSugeridoPeso` en `logica/peso.js`), cámbiala también
  en `functions/sendWeighInReminders.js` (ver `backend.md`).

## Modelo de datos

| Clave | Contenido |
|---|---|
| `rueda-de-platos:cuerpo-diario-v1` | `{ version, dias: { "AAAA-MM-DD": { sueno?: { horas, calidad, sinRecorte? }, pasos? } }, _sellos? }`, en la versión 2 (abajo, «El sueño y la versión 2») |
| `rueda-de-platos:informes-favoritos-v1` | `{ version, lista: [{ id, tipo: "pre" \| "cons", spec? }], _sellos? }` (las estrellas, en la cuenta) |
| `rueda-de-platos:periodo-v1` | `{ version, permiso: { activo, version, firma, desde }, dias: { "AAAA-MM-DD": { regla?: {}, relaciones?: {} } }, _sellos? }` (abajo, «El período en la cuenta») |
| `localStorage` `fooddraft:periodo-v1:<uid>` | La copia de antes de que subiera a la cuenta: `{ version, regla[], relaciones[] }`. Ya no se escribe; se sube o se quita (abajo). La clave lleva el `window.cuentaId` que pone `auth-bootstrap.jsx`, para que otra cuenta del mismo móvil no la vea |

El peso vive en `data.pesoTracking` (clave principal, ver `datos.md`). `_sellos` es el campo técnico del motor de
sincronización (la hora del último cambio de cada dato; opcional, sin subir versión): las migraciones lo conservan y
«Descargar mis datos» no lo saca.

**El peso va por el motor de sincronización** desde R4, S2 (`logica/datos-operaciones.js`; `usePeso` manda solo
operaciones: `sincronizacion.md`, «Las operaciones de data-v1» y «data-v1 en el motor»). Lo que se apunta en un aparato
aparece en el otro sin recargar; apuntar el mismo peso de hoy, pausar lo que ya está en pausa o volver a cerrar el aviso no
hacen nada. Lo que cambia con dos aparatos, por diseño:
- **una pesada** va por su id, y si no, por su fecha (en el ciclo abierto o, si es de antes del último cierre, en el ciclo
  cerrado, sin abrir otro); gana la apuntada más tarde, y al sustituir por fecha se queda el id de la que estaba (R3-M1).
  Una que llega tarde va en su sitio por fecha, no al final, porque la pantalla toma la última de la lista como la más
  reciente (el peso que ofrece al cerrar, la comparación de «¿atípica?»);
- **cerrar el ciclo** guarda lo que la persona aceptó (el ajuste que vio, el peso que vio y la fase), no «aplicar sí/no»:
  si otro aparato ya lo cerró, no hace nada; si cambió de fase, el ciclo se cierra sin sumar la calibración (R3-M5);
- **la pausa** es un solo dato: se queda la última decisión (pausar, reanudar o cerrar el ciclo);
- la configuración y el aviso de pesarse, campo a campo. Lo que decidía `cerrarCicloPeso` con lo que se ve lo decide
  `argsCerrarCiclo` (y el id de la pesada de hoy, `argsPonerPesada`).

- El sueño va con la fecha del día en que uno **se despierta** («anoche» = hoy), para cruzarlo con la comida y
  el entreno de ese día. Horas de 0 a 24 de cuarto en cuarto (el deslizador, de 0 a 14); calidad, cinco caras
  guardadas como 2, 4, 6, 8 y 10.
- No se crea ningún documento hasta que se apunta algo.

### El sueño y la versión 2

Hasta la versión 1, las horas se guardaban **recortadas a 3-11**: una noche de 2 h quedaba como 3, y nadie podía saberlo.
Desde la versión 2 se guardan las de verdad:

- **Dos parejas de límites** (`logica/cuerpo-diario.js`): lo que se puede guardar, 0-24 (`SUENO_MIN`, `SUENO_MAX`), y lo que deja
  elegir el deslizador, 0-14 (`DESLIZADOR_SUENO_MIN`, `DESLIZADOR_SUENO_MAX`): con 0-24, acertar un cuarto de hora con el dedo
  sería difícil. Una noche en blanco es un 0, y el 14 quiere decir «14 h o más», que es lo que pone la pantalla. Unas horas fuera de 0-24 son «sin dato»: no se llevan al borde.
- **`sinRecorte: true`** va en una noche de 3 o de 11 h apuntada desde entonces: son horas de verdad. Una de 3 u 11 sin la marca
  pudo ser un recorte (`puedeSerRecorte`), y así sale en la descarga (`sueno_posible_recorte`). Las demás no llevan nada. Volver a
  apuntar un 3 de antes sí manda la operación: lo confirma. Cambiarle **solo la cara**, sin mover las horas, no: la operación
  lleva `dudosa: true` y la noche sigue sin la marca. Un doble toque tampoco confirma: al primero, el botón desaparece.
- **Por qué sube la versión.** La forma casi no cambia, pero una copia de la app sin actualizar pasa su migración (recorta a 3-11)
  por **todo** el diario cada vez que guarda algo en él: con apuntar unos pasos, la noche de 2 h pasaría a 3. Con la 2 se bloquea
  («Actualiza FoodDraft») y no escribe. La migración de la 1 a la 2 no cambia ningún valor ni marca nada, y la pone la primera
  escritura del diario, también la de los pasos; abrir la app no escribe. Las reglas de Firestore no miran la versión.
- **`ponerNoche` es una operación nueva**, con el mismo sello que `ponerSueno` (`dias.<fecha>.sueno`): entre las dos gana la hecha
  más tarde. `ponerSueno` se queda, haciendo lo de siempre (recorta, sin marca): puede quedar en la cola de un aparato o mandarla
  una pestaña sin actualizar. Lo que decide la pantalla está en `opNoche`.
- Los casos, en `validacion/sueno-pasos-pruebas.js`, con una copia vieja de la app simulada.

## Cómo funciona

- **La serie de cada día** (`construirSerie`, grupo «Cuerpo: la serie de cada día y la estadística honesta»):
  peso (sin atípicos), kcal y macros **solo de los días con todas las comidas marcadas y sus macros** (como
  `cumplimientoMacrosMes`; una marcada «No comí» son 0 kcal conocidas, y con «Comí otra cosa» ese día no tiene kcal: `menu.md`),
  % de comidas hechas (las «No la hice» no lo son), entrenos, volumen (t), esfuerzo (del 1 al 10, con
  `esfuerzoDe`: `entreno.md`, «El esfuerzo»), duración, 1RM estimado por
  ejercicio, series por músculo, récords (por la fecha del índice), sueño, pasos y la fase del ciclo (**solo
  si se pasa el período**, el de la cuenta y con perfil de mujer: `listasDelPeriodo`). Como mucho
  dos años hacia atrás (`primerDiaPosible`: el inicio de la semana de hace `DIAS_MAXIMOS` días). Las comidas van por meses
  (R4, S5b; `sincronizacion.md`): con premium, los informes y el constructor leen una vez los meses de esa ventana al entrar (y
  si cambia `comidasDesde`; sin premium no leen nada), y si alguno no se puede leer lo dice el aviso `cuerpo.mesesSinLeer`. Con comidas de antes de la ventana
  (`comidasAntes`), la serie empieza en su primer día posible.
- **Informes cruzados** (`informes.jsx`, destino `cuerpo-informes`, premium; `INFORMES` en `informes.js`,
  grupo «Cuerpo: informes predefinidos y constructor»): 15, tres por cruce (comida × entreno, peso × comida,
  peso × entreno, ciclo) y tres de más de dos cosas. Los del ciclo (cuatro) solo con perfil de mujer
  (`informesVisibles`). Cada fila: pregunta, cifra, mini gráfica, botón «Gráfica» (hoja con rango, lectura al
  tocar, frase y de qué datos sale) y estrella. Panel de **favoritos** arriba. Cada informe devuelve solo
  números y qué dibujar; las frases están en `textosInforme`.
- **Constructor** (`constructor.jsx`, destino `cuerpo-constructor`, cuelga de la pestaña Informes, premium;
  `params.spec` abre un favorito): **frase con huecos**. 25 preguntas por temas (peso, comida, entreno,
  sueño, ciclo) que son cinco formas (`FORMAS`: tiempo, relación, categoría, tabla, juntas) con los huecos ya
  puestos, más la **pregunta libre** de 3 o 4 variables; con 3 o más, cinco vistas (apiladas, juntas, tabla,
  color, tiras). Cada hueco enseña su texto en la frase («el sueño») con el `select` nativo invisible encima.
  Las variables con parámetro: `rm:<ejercicioId>` y `series:<músculo>`.
- **El pie de los dos** (`ui/cuerpo/pie-informes.jsx`, `PieInformes`): que una relación no es una causa, y que los informes no
  sustituyen a un profesional. Es un aviso de salud: siempre escrito, y en una sola pieza para que una pantalla no pueda perder
  uno. Quien haga otra pantalla que interprete datos del cuerpo lo pone también. Lo mira `validacion/explicaciones-pruebas.js`,
  con los demás avisos fijos.
- **Gráficas del área** (`ui/cuerpo/graficas.jsx`): las piezas del criterio de gráficas, `useSerieCuerpo` y
  los nombres de las variables. Las usa también Progreso del entreno.
- **Lo común de Sueño, Pasos y Peso**: arriba, un dibujo a todo el ancho donde se apunta lo de hoy; debajo, en Sueño y Pasos, la semana en
  barras y los **últimos 30 días** en círculos (`ui/comun/calendario-30.jsx`), y el enlace al constructor con el cruce ya puesto. **Tocar
  un día, en las barras o en los círculos, abre la hoja de ese día**, para corregirlo o borrarlo; arriba siempre está lo de hoy. La primera
  vez, en lugar de gráficas vacías, qué va a salir ahí. Ninguna frase riñe: un día sin apuntar se queda vacío y no se cuenta.
- **Sueño** (`sueno.jsx`, destino `cuerpo-sueno`, pestaña de la barra; gratis): el cielo con un arco de 0 a 14 horas. Se arrastra su tirador, se toca
  el arco o se usan − y + (de cuarto en cuarto); por debajo es un `range`, para el teclado y el lector de pantalla. «¿Y qué tal?», cinco caras.
  Lo que coge el dedo es una caja encima del tirador (`Agarre`), no el dibujo: `touch-action` no vale dentro de un `svg`, y sin él la página se queda
  el gesto. Se prueba con toques, no con ratón (`sueno-pasos.spec.mjs`).
  Sale lo de la última vez, así que apuntar «anoche» es un toque. Ya apuntada, el arco se queda quieto, con «Cambiar». En las barras, la
  cara encima y la raya de 7 h (mínimo recomendado para adultos: AASM/SRS, Watson et al., 2015); una llena son 10 h, y con una noche más
  larga se encogen todas; un 0 es una raya, no el hueco de «sin dato» (`altoDeBarra`). En los 30 días, tres tonos: menos de 6 h, de 6 a 7
  y 7 o más (`tramoDeSueno`).
- **Pasos** (`pasos.jsx`, destino `cuerpo-pasos`, pestaña de la barra; gratis): el muñeco de la persona, de lado, avanza por el camino según lo
  andado, y el campo lleva −1000 / +1000. Solo para los informes; no cambian el gasto. La bandera es **lo que uno suele andar**
  (`loQueSuelesAndar`: la media de los días anteriores con dato de los últimos 30, a centenas; con menos de cinco no hay bandera, y el de hoy
  no cuenta): la referencia es la propia persona, no los 10.000. Un día es «lo de siempre» hasta un 20 % arriba o abajo (`comoSiempre`), y
  de ahí salen los tonos de los 30 días. Tres cuidados: lo que estuviera a medio escribir arriba se guarda en su día antes de abrir una
  hoja (en un iPhone, tocar un botón no quita el cursor del campo); en la hoja, en cambio, nada se guarda hasta «Guardar»; y si llega la
  medianoche con algo a medio escribir, el día no cambia, cambia el título («Pasos del lunes, 21 de diciembre»), y sale «Volver a hoy».
- **El día de hoy** de esas dos pantallas es `useHoy` (`ui/comun/hoy.js`): las vuelve a pintar a medianoche y al volver a la app. Antes,
  con la app abierta, «Pasos de hoy» seguía en pantalla cuando ese día ya era ayer. El día elegido lo lleva `useDiaElegido`: si estaba
  en hoy y no hay nada a medio cambiar, pasa solo al día nuevo (la app abierta de la noche a la mañana no apunta en el de antes).
- **Peso** (`ui/peso/seguimiento.jsx`, destino `perfil-peso`, premium): la báscula, «Tus pesadas» y tres filas: «Tu progresión», «Cada cuánto te
  pesas» y «Pausar unos días». En la pantalla no se dice «ciclo»: son las semanas que faltan para ver cómo ha ido. Hasta entonces **no se
  enseña ninguna cifra ni hacia dónde va**, solo cuántas pesadas van, y `pesoView.hastaElCierre` lo explica (es salud: no se puede quitar).
  - **«Tus pesadas»** (`circulosDePesadas`): un círculo por pesada esperada (veces por semana × semanas), con la de hoy rodeada y las que se
    salen de lo normal en gris; quien se pesa más de la cuenta tiene más círculos. Los días que quedan, sin los de pausa, en `comoVaElCiclo`.
  - **Con el plazo cumplido y dos pesadas**, la valoración ocupa el sitio de la báscula hasta que se guarda.
  - **Cada cuánto** solo se cambia antes de empezar; después, la hoja lo enseña y dice cuándo se podrá.
  - **«Tu progresión»** (`progresion.jsx`, destino `perfil-peso-progresion`, cuelga de Peso y lleva el mismo candado): la gráfica de lo ya
    cerrado, «Desde cuándo», las pausas y Compartir, y cuándo entrarán las pesadas de ahora.
- **Compartir el seguimiento de peso** (`documentoSeguimiento` en `ui/peso/grafica.jsx`, con `BotonCompartir`,
  ver «Compartir» en `menu.md`): el cierre de un ciclo y el rango elegido en la progresión, como texto o
  imagen. Cabecera con la tendencia (si la hay), las pesadas por años (la fecha corta no lleva año y el
  histórico completo puede abarcar varios) con las atípicas y su motivo, y en la imagen la misma gráfica que
  en pantalla (`serieGraficaPeso` calcula los puntos y el rango para las dos). Sustituye al PDF.
- **La valoración del ritmo al cerrar un ciclo** (`evaluarTendencia`, `ui/peso/seguimiento.jsx`) lleva siempre debajo que es orientativa y no
  sustituye a un profesional (`pesoView.valoracionOrientativa`): es donde la app más interpreta el cuerpo, y además ofrece cambiar las calorías. Va
  antes de esa casilla y no se puede quitar.
- **Báscula** (`ui/peso/bascula.jsx`, en Peso): sobre el suelo del baño; cinta bajo la línea roja, lupa donde se
  escribe, pies que se suben. Sin nada escrito, la cinta descansa en el peso del perfil (no en el del día: con
  el plazo abierto no se enseñan cifras). Con «reducir movimiento», sin animaciones.
- **Los informes del mes** (`ui/informes/`, gratis): dos pantallas, Nutrición y Entreno, que se abren desde las tarjetas de Informes. Cada una
  recuerda su mes mientras se está en ella; las piezas comunes (el selector de mes, los recuadros, la hoja de la gráfica) están en `mes.jsx`.
  - **Nutrición** (`nutricion.jsx`): comidas hechas y objetivo, **cumplimiento de macros**
    (`cumplimientoMacrosMes`: de los días con todas las comidas marcadas y sus macros guardadas, en cuántos se
    llegó al 90 % del objetivo de proteína, carbohidratos y grasa; **cada día se juzga con los objetivos y el reparto que
    tenía ese día**, del historial de decisiones, y con los de ahora si no se saben; un día con «Comí otra cosa» no se juzga, y
    «No comí» sí, con sus 0 kcal), la etapa con la que acabó un mes pasado (solo si se
    sabe su fecha; si no, el objetivo de ahora) y Peso (premium, porque sale del
    seguimiento de peso), con botón «Gráfica» en las comidas (`comidasPorDiaDelMes`) y en Peso, y la grasa en oliva. Las comidas del mes elegido se
    usan mientras está la pantalla (R4, S5b): hasta tener la foto del servidor, «Cargando…»; si no se pueden leer,
    `cuerpo.resumen.mesSinLeer` en vez de un 0 inventado, y el recuadro de las comidas y su gráfica no salen.
  - **Entreno** (`entreno.jsx`; `resumenEntrenoMes`, `entreno-calculo.js`): entrenos, días, volumen, tiempo, récords del mes, músculos más
    trabajados, comparación con el mes anterior y las series por músculo del mes en el mapa corporal.
- **Informes cruzados de antes** (K2): ya no se enseñan, pero `informeCruzadoMes` sigue en `informes.js` con
  sus casos (grupo «Informes cruzados»): entreno y peso, constancia en la comida en días con y sin entreno,
  declarado frente a registrado y mes frente a mes.
- **Aviso de actividad** (`ui/entreno/aviso-actividad.jsx`, en Entrenar y arriba de Perfil → Objetivo y actividad; regla
  en `evaluarAvisoActividad`, grupo «Aviso de actividad»): mira las 3 últimas semanas completas; «menos» si
  en todas se registra menos de la mitad de lo declarado, «más» si en todas al menos 1,5 veces y 2 sesiones
  más. No avisa con menos de 4 sesiones registradas en total, en semanas de pausa, si está silenciado (28
  días) o si se cerró hace menos de 14 días. El estado vive en `catalogo.aviso` (`pausa`, `silenciadoHasta`,
  `descartadoEl`). Sin push.
- **Período** (I1; `ui/cuerpo/periodo.jsx`, destino `cuerpo-periodo`, gratis): pestaña de Cuerpo **solo si
  el perfil tiene sexo femenino** (`soloMujer`, ver `navegacion.md`). Calendario del mes para marcar días de
  regla (los seguidos, unidos) y de relaciones, y siguiente inicio previsto = último inicio + distancia entre los dos últimos (28
  días con uno solo), sin más cálculo (`logica/periodo.js`). Arriba, un aro con los días que faltan (`diasHastaLaPrevista`); si la
  fecha prevista ya ha pasado, no hay aro: la app no habla de retrasos. Un selector dice qué se marca al tocar. Aviso de que no es un método anticonceptivo. Sin permiso, en su
  lugar sale la pantalla que lo pide.
- **El período en la cuenta** (`logica/periodo.js`, desde «El período en la cuenta», y el libro de firmas de
  `logica/consentimientos.js`; grupos «Período en la cuenta» de `validacion/periodo-nube-pruebas.js`; con dos
  aparatos, `ci/pruebas-app/periodo.spec.mjs`). El estado, en `usePeriodo` (`ui/estado/cuerpo.js`, sale como `cuerpo.periodo`); el
  libro se lee y se firma con `window.firmarPeriodo` (`auth-bootstrap.jsx`).
  - **Una ficha por día**, con cada dato como objeto y no como sí/no: hoy va vacío, y el día que se apunte el flujo será
    `regla: { flujo: 2 }`. Un día sin nada no existe: quiere decir «no se apuntó», no «no hubo».
  - **Permiso propio**, aparte del de salud: sin él no se guarda nada, y negarlo o retirarlo no cuesta la cuenta. El estado
    vivo va dentro del documento (`permiso`), para que llegue a la vez a todos los aparatos; la prueba es el libro de firmas
    (`datos.md`, «El permiso del período»).
  - **Se comparan números de firma, no horas.** Lo que marca un aparato lleva el `desde` que veía; si el permiso se ha
    retirado o es otro, se descarta. Con horas, un reloj adelantado traería de vuelta lo que se pidió borrar.
  - **Marcar y quitar van por la cola**; dar el permiso, subir lo del móvil y borrar son directas (`sincronizacion.md`,
    `motor.directa`): la cola se borra al cerrar sesión, y un borrado que solo estuviera ahí se podría perder.
  - **Retirar vacía el documento, no lo borra**: el motor toma una clave que desaparece por una cuenta eliminada. Se van los
    días, los sellos (llevan la fecha en el nombre) y cualquier campo que esta copia no conozca. Al quitar **un** día suelto,
    su sello sí se queda: sin él, otro aparato lo volvería a poner. Se poda pasados 400 días, **al guardar algo**; si no se
    guarda nada más, sigue ahí.
  - **Los pasos** (`darPermisoPeriodo`, `retirarPermisoPeriodo`, `completarRetiradaPeriodo`, `atenderCopiaPeriodo`) están en
    `logica/periodo.js` con todo lo de fuera pasado como argumento, para probarlos cortados en cada punto. Dar: firmar y activar.
    Retirar: borrar y firmar. Los dos necesitan conexión, y repetirlos sigue donde se quedaron.
  - **Firmar la retirada, justo después de borrar**, con `permisoTrasBorrar`: `motor.directa` no devuelve el documento, y lo que se
    ve sigue siendo lo de antes hasta que llega la foto. **Si borrar da «descartada», no se firma nada**: el permiso que hay es
    otro. Activar da «descartada» si otro aparato ha retirado entre tanto: la pantalla no puede decir «guardado». Y recién
    activado, hasta que llega la foto, marcar un día se descarta: el calendario sale cuando el permiso **se ve**, no cuando
    contesta el servidor. Mientras, sigue en «Guardando…», y pasados 20 s dice además que está tardando (no que ha fallado: el
    permiso puede estar ya guardado).
  - **Se retira en Ajustes → Privacidad** (`PermisoPeriodo`, `ui/ajustes/periodo.jsx`), también con perfil de hombre: la pestaña
    ya no se ve, y sería la única forma de borrarlo. La ventana guarda el permiso que había al abrirla: si otro aparato lo ha
    vuelto a dar, no borra y lo dice. Al abrir Ajustes se firma la retirada que se quedara a medias, sin tener que entrar en Privacidad. Si el
    servidor no contesta en 20 s, la ventana dice que no se ha podido confirmar y se puede cerrar (el botón pasa de
    «Cancelar» a «Cerrar», porque aquel intento sigue y ya no se puede parar); si acaba bien, sale «borrado».
  - **Con un texto nuevo** (`VERSION_TEXTO_PERIODO`), el permiso sale encima del calendario, que se ve y no se toca hasta aceptarlo.
  - **Un documento dañado solo deja sin Período** (`periodo.errorLectura`), no la app. «Descargar mis datos» sí falla, como con
    cualquier otra clave: un archivo incompleto no se puede dar por completo.
  - **No se marca un día que no ha llegado** (`opDiaPeriodo`); quitar uno futuro que ya estuviera, sí.
  - **La copia del móvil** (`queHacerConLaCopia`) se sube si el permiso nunca se ha retirado, y se quita sin subirla si se
    retiró alguna vez. Subir no pisa: solo entran los días que no están y que nadie ha quitado. Se mira al abrir la app y cada vez que
    cambia el permiso, y se quita solo si sigue igual que cuando se leyó. Si no ha podido subir, o tarda más de 20 s (`copiaSinSubir`), lo dicen el
    calendario y Ajustes, y se prueba otra vez al volver la red o la app. Sin permiso dado, se puede borrar en Ajustes.
  - **Si crece** (síntomas, notas, flujo): con mucho detalle por día habrá que partirlo por años, como las comidas por meses
    (un documento no pasa de 1 MiB), y **ese día hay que subir la versión**: retirar vacía una sola clave, y una copia sin
    actualizar quitaría el permiso dejando los años sin borrar. Y si dos aparatos pueden cambiar a la vez dos detalles del mismo dato, cada detalle
    necesitará su propio sello, porque hoy el sello es del dato entero y ganaría uno de los dos.
- **Grupos sin entrenar** (G8; `ui/entreno/aviso-grupos.jsx`, solo en Entrenar; regla en `gruposSinEntrenar`,
  grupo «Aviso de actividad»): pecho, espalda, pierna, hombros y brazos (`GRUPO_DE_MUSCULO`; cuenta solo el
  músculo principal; abdomen y cardio, ninguno). Sale un grupo que se entrenaba y lleva 21 días o más sin
  hacerse, sacando la última vez del índice (que ya cuenta los entrenos terminados que aún no han llegado a la cuenta:
  desde R4, S3b, el entreno va por el motor de sincronización), sin leer meses. No avisa si no se ha entrenado
  nada en esas 3 semanas ni con una pausa en ellas. La ✕ guarda en `catalogo.aviso.grupos[grupo]` el día, y
  ese grupo no vuelve en 14 días. La ilustración de la tarjeta es provisional.
