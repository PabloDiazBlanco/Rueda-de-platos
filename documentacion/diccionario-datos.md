# Diccionario de datos

Qué guarda FoodDraft de cada cuenta, campo a campo: qué es, en qué unidad, qué significa que falte, si es un dato
de salud, de dónde sale y si es una decisión que se sobrescribe o una medida con su fecha. Es la referencia de la
exportación completa de «Descargar mis datos», de los scripts de administración, de la política de privacidad, del
formulario de seguridad de datos de Google Play y de cualquier estudio futuro.

**Está sacado del código, no de la documentación.** Cada nombre de campo aparece aquí tal cual lo escribe la app
(se comprueba con una búsqueda en el código). Las fuentes principales: `firestore.rules` (qué claves y campos
acepta la nube), las semillas (`initialData`, `FOODS_SEED`, `EJERCICIOS_SEMILLA`), las migraciones (`migrateData`,
`migrarDespensa`, `migrarCatalogo`, `migrarIndice`, `migrarBorrador`, `migrarMes`, `migrarDiario`,
`migrarFavoritos`, `migrarPeriodo`), que dicen qué campos pueden faltar en una cuenta antigua, y los hooks de
`ui/estado/`, que dicen cómo se escribe cada cosa. Cómo se guarda físicamente (un JSON por clave, reglas,
migraciones): `datos.md`.

**Si cambia la forma de algo guardado, este documento cambia en el mismo commit.** Un diccionario que no dice lo
que hay es peor que ninguno: la exportación y los estudios se fiarían de él.

---

## Cómo leerlo

Cada tabla tiene una fila por campo. La ruta del campo se escribe como en el código: `perfil.altura`, `series[].kg`
(`[]` = cada elemento de una lista), `dias.<fecha>` (`<…>` = una clave variable de un objeto).

| Columna | Qué dice |
|---|---|
| **Tipo y unidad** | Texto, número, sí/no, lista, objeto. La unidad, siempre que la haya. |
| **Si falta** | Si el campo puede no estar (o ser `null`) y qué significa. **«Sin dato» no es 0**: se dice en cada caso. |
| **Salud** | **S**: dato de salud (RGPD art. 9). **s?**: de salud de forma indirecta o probable en esta app. **—**: no. **VS**: vida sexual (art. 9). Criterio de la auditoría de datos; la palabra final es jurídica. |
| **Origen** | **U**: lo escribe la persona. **A**: lo calcula la app. **I**: importado de otra app. **IA**: propuesto por Gemini y revisado por la persona. **S**: semilla de la app (igual para todos). **F**: lo escriben las funciones del servidor. **Sis**: lo pone el sistema (hora del servidor, ids). |
| **Clase** | **D**: decisión, se sobrescribe y el valor anterior se pierde. **M**: medida, un registro con su fecha que no se pisa. **E**: estado actual (un inventario: se sobrescribe, pero no es una decisión). **C**: calculado o caché, se puede rehacer. **T**: técnico o preferencia de uso. |
| **Para estudios** | Lo que le falta para servir a un estudio sin cambiar cómo guarda la app; «—» si nada. Los huecos con número (H1, H2…) se explican al final. |

### Fechas y horas: cuatro formas, y dónde está la zona horaria

| Forma | Ejemplo | Dónde | Qué significa |
|---|---|---|---|
| Día local | `2026-03-03` | pesadas, comidas hechas, sueño, pasos, período, despensa, rutinas | El día del calendario **del aparato** en el momento de apuntarlo (`fechaISO`, `fechaLocal`). No dice en qué zona. |
| Instante ISO en UTC | `2026-03-03T17:55:00.000Z` | inicio y fin de un entreno, pausas, `generatedAt` de un menú | Un instante exacto. La hora local (¿18:55 o 17:55?) solo se puede saber con la zona: los entrenos la llevan (`zona`, 8.2); los menús, no. |
| Milisegundos | `1772560500000` | `actualizado` del entreno, descanso en curso | Instante exacto, para decidir qué copia es más nueva. |
| Hora del servidor | marca de tiempo de Firestore | `actualizado` del buzón, `fecha` de las firmas, `premium.updatedAt` | La pone el servidor, no el aparato: no se puede falsear. |

La zona horaria del aparato se apunta en data-v1 cuando cambia (`decisiones.zona`, 5.7): con ella se sabe en qué zona estaba la persona cada
día. De los datos, solo los entrenos llevan la suya propia, desde que se guarda (8.2; hueco **H2**).

### Ids

- **Semillas, fijos y nunca reutilizados**: alimentos `f_…` (`FOODS_SEED`) y ejercicios `ex_…`
  (`EJERCICIOS_SEMILLA`). Son iguales en todas las cuentas: lo que permite juntar datos de distintas personas.
- **Creados por la app**, al azar (`uid()`: 8 caracteres en base 36), con un prefijo según lo que son: `f_` alimento
  propio, `exp_` ejercicio propio, `rt_` rutina, `ses_` sesión, `ei_` ejercicio dentro de una sesión, `sr_` serie,
  `ss_` superserie, `lot_` importación. Ingredientes, reglas, menús, pesadas y despensa, sin prefijo. Son únicos
  **dentro de la cuenta**, no en toda la app: dos cuentas pueden tener un `exp_` igual que no tienen nada que ver.
- **Derivados por el motor de sincronización** (R4, S2): un objeto de `data-v1` sin id (guardado hace mucho o a mano; la
  app no deja ninguno así) recibe en la migración del motor uno sacado de su contenido y su posición, siempre el mismo:
  `f_mig<posición>_<resumen>` un alimento, `mig<posición>_<resumen>` un ingrediente, una regla, un bloque o una pesada
  del ciclo en curso, y `migh<posición>_<resumen>` una pesada del historial (`<resumen>`: un resumen corto del objeto, en
  base 36). Se guarda con el primer cambio de la cuenta y desde ahí ya no cambia. Tampoco dicen nada de la persona.
- **La persona**: el uid de Firebase (aleatorio, no se reutiliza aunque se borre la cuenta). No va dentro de ningún
  documento: es la carpeta `users/{uid}`.

---

## Mapa: dónde vive cada cosa

| Sitio | Qué hay | Sección |
|---|---|---|
| Firebase Authentication | Email, contraseña cifrada, proveedor, uid | [1](#1-authentication) |
| `users/{uid}` (Firestore) | Premium y cuotas de IA | [2](#2-usersuid-la-ficha-de-la-cuenta) |
| `users/{uid}/consentimientos/` | Firmas: edad, términos, salud y período | [3](#3-usersuidconsentimientos-las-firmas) |
| `users/{uid}/avisos/push` | Buzón de las notificaciones | [4](#4-usersuidavisospush-el-buzón-de-avisos) |
| `users/{uid}/keys/rueda-de-platos:data-v1` | Perfil, objetivos, peso, catálogo de comidas, listas (y las comidas hechas, hasta su mudanza a los meses) | [5](#5-data-v1-los-datos-principales) |
| `keys/…comidas-AAAA-MM-v1` | Las comidas hechas de un mes (desde R4, S5b) | [5.4](#54-comidascompletadas) |
| `keys/…menu-v1`, `history-v1`, `menu-simple-v1`, `history-simple-v1` | Menús e historial de menús | [6](#6-menús) |
| `keys/…despensa-v1` | Lo que hay en casa | [7](#7-despensa-v1) |
| `keys/…entreno-catalogo-v1`, `entreno-indice-v1`, `entreno-borrador-v1`, `entreno-AAAA-MM-v1` | Todo el entreno | [8](#8-entreno) |
| `keys/…cuerpo-diario-v1`, `informes-favoritos-v1` | Sueño, pasos y favoritos de los informes | [9](#9-cuerpo) |
| `keys/…periodo-v1` | Período, con su permiso | [9.3](#93-periodo-v1) |
| `localStorage` del aparato | Lo del período sin subir a la cuenta, cola del motor de sincronización, copias del entreno de antes de S3b, firma del buzón, comodidades | [10](#10-solo-en-el-aparato-localstorage) |

Todas las claves de `keys/` llevan delante `rueda-de-platos:` (nombre histórico). Las acepta `firestore.rules`
(`esClaveConocida`); no hay ninguna más.

---

## 1. Authentication

Lo guarda Firebase, no la app. La app solo lee el uid, el email, si está verificado y el proveedor.

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| uid | Identificador de la cuenta | texto, 28 caracteres | nunca | — | Sis · T | Nunca sale a estudios: se sustituye por un seudónimo aleatorio |
| email | Correo de acceso | texto | nunca | — | U · D | Nunca sale a estudios |
| contraseña | Solo su huella cifrada (hash) | — | con Google no hay | — | U · D | Nunca |
| proveedor (`providerData`) | `password` o `google.com` (`window.authProvider` lo traduce a `password` / `google`) | texto | nunca | — | Sis · T | — |
| `emailVerified` | Si el email está comprobado | sí/no | nunca | — | Sis · E | — |
| nombre y foto de Google | Llegan solos al entrar con Google; la app no los usa | texto, URL | sin Google | — | Sis · E | Nunca |
| fechas de alta y último acceso (`metadata`) | `creationTime` se usa al verificar el correo | instante | nunca | — | Sis · M | La fecha de alta serviría como «día 0» de una persona en un estudio |

## 2. `users/{uid}`: la ficha de la cuenta

Solo la escriben las funciones del servidor; la app solo la lee. Si la cuenta nunca ha pagado ni usado la IA, el
documento no existe: **eso significa «nunca premium y cuota a cero»**, no un error.

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `premium.active` | Si la suscripción está activa | sí/no | sin documento = no | — | F · E | Útil como contexto (sesgo de la muestra). Sin historial de altas y bajas (H1) |
| `premium.pendiente` | Pago lento en curso (domiciliación) | sí/no | = no | — | F · E | — |
| `premium.stripeCustomerId`, `premium.subscriptionId` | Ids de Stripe | texto | sin pago | — | F · E | Nunca salen a estudios |
| `premium.updatedAt` | Última escritura del webhook | hora del servidor | sin pago | — | F · E | — |
| `usoFotos.mes`, `usoFotos.contador` | Fotos leídas por la IA ese mes (`AAAA-MM`, en UTC) | texto, número | nunca usado = 0 | — | F · C | Solo el mes en curso: el de antes se pisa |
| `usoCocinar.mes`, `usoCocinar.contador` | Igual, para «¿Qué cocino?» | texto, número | nunca usado = 0 | — | F · C | Igual |

## 3. `users/{uid}/consentimientos/`: las firmas

Un documento por firma; solo se crean, nunca se cambian ni se borran desde la app (detalle en `datos.md`). Al
retirar el consentimiento de salud se borra la cuenta entera, firmas incluidas.

| Documento · campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `edad` · `tipo` | Siempre `edad` | texto | — | — | Sis · M | — |
| `edad` · `anioNacimiento` | Año declarado al firmar | número entero | nunca | — | U · M | En estudios, solo en tramos de 5 años |
| `edad` · `cumplidosEsteAnio` | Solo si cumple 18 este año: dijo que ya los ha cumplido | `true` | si no hizo falta preguntarlo | — | U · M | — |
| `edad` · `fecha` | Cuándo firmó | hora del servidor | nunca | — | Sis · M | — |
| `terminos-AAAA-MM-DD`, `salud-AAAA-MM-DD` · `tipo` | `terminos` o `salud` | texto | — | — | Sis · M | — |
| ídem · `version` | Versión del texto aceptado (`VERSIONES`); también va en el nombre del documento | texto `AAAA-MM-DD` | nunca | — | Sis · M | La futura firma de estudios irá igual |
| ídem · `fecha` | Cuándo firmó | hora del servidor | nunca | — | Sis · M | — |
| `periodo-1` a `periodo-99` · `tipo`, `accion`, `version`, `fecha` | El libro del permiso del período, numerado y sin huecos: `periodo`; `dar` o `retirar`; la versión del texto; cuándo | textos y hora del servidor | sin `periodo-1` = nunca lo ha dado | s? (dice que se usa Período) | U y Sis · M | — |

## 4. `users/{uid}/avisos/push`: el buzón de avisos

Lo justo para que las funciones de notificaciones sepan a quién avisar. Es una **copia** de datos del perfil y del
peso: la fuente de verdad está en `data-v1`. Existe solo si hay algún aviso activado. Detalle en `datos.md`.

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `idioma` | Idioma de los avisos | `es`, `en`, `ca`, `gl`, `eu` | obligatorio | — | A · C | No hace falta: copia de `perfil.idioma` |
| `pesaje`, `descongelar` | Copia de los dos interruptores | sí/no | obligatorio | — | A · C | Copia |
| `tokens` | Hasta 10 aparatos para recibir avisos | lista de texto | obligatorio (puede ir vacía) | — | Sis · E | Nunca salen a estudios |
| `actualizado` | Última escritura de la app | hora del servidor | obligatorio | — | Sis · T | — |
| `pesoVecesSemana` | 2 o 3 pesadas a la semana | número o `null` | buzones antiguos; `null` = sin seguimiento o aviso apagado | — | A · C | Copia de `pesoTracking.vecesSemana` |
| `pesoPausado` | Ciclo de peso en pausa | sí/no | buzones antiguos | — | A · C | Copia |
| `ultimaPesada` | Día de la última pesada (nunca el peso) | día local o `null` | buzones antiguos; `null` = ninguna en el ciclo | s? | A · C | Copia |

---

## 5. `data-v1`: los datos principales

Un solo documento con todo lo que no tiene clave propia. Lleva `version` como las demás claves (era la única sin
ella, H11); su migración, `migrateData`, completa lo que falte mirando campo a campo. Una cuenta nueva empieza con
`initialData()` (versión, catálogo de alimentos, seguimiento de peso vacío y listas vacías); el perfil llega al
terminar el alta. **Desde R4 (S2) va por el motor de sincronización entre aparatos** (`sincronizacion.md`): ya no se
reescribe entero, sino que cada cambio es una operación que toca solo sus datos, con la hora de cada uno en `_sellos`; el
documento se crea con la primera (una cuenta que no ha hecho nada todavía no lo tiene). **Desde R4 · S5b está en la versión
2**: las comidas hechas viven en un documento por mes (5.4) y data-v1 solo dice qué meses hay (`comidasDesde`,
`comidasHasta`). Una cuenta pasa de la 1 a la 2 la primera vez que la app se abre con conexión (la mudanza,
`pasarComidasAMeses`); una cuenta nueva nace en la 2.

| Campo de primer nivel | Qué es | Si falta |
|---|---|---|
| `version` | Versión de la forma del documento (`VERSIONES.datos`, `logica/versiones.js`; `datos.md`, «Versiones y copias viejas de la app»): la 2 desde la mudanza de las comidas (R4, S5b), la 1 antes | = 1 (lo de antes); `migrateData` la pone, y nunca sube a la 2 (lo hace la mudanza) |
| `perfil` | Datos personales y decisiones (5.1) | Sin perfil: alta saltada o sin terminar. No se inventa nada |
| `perfilOnboardingDone` | El alta ya se terminó o se saltó | = no (se enseña el alta) |
| `objetivos` | Objetivos de kcal y macros (5.2) | Perfil incompleto: no hay objetivos |
| `pesoTracking` | Seguimiento de peso (5.3) | `migrateData` lo crea vacío |
| `comidasCompletadas` | Comidas hechas, por día (5.4), **solo en la versión 1** (antes de la mudanza); en la 2, solo lo que no se pudo mudar (una fecha mal escrita) | En la 1, `migrateData` lo crea vacío; en la 2, no está |
| `comidasDesde`, `comidasHasta` | El primer y el último mes (`AAAA-MM`) en que se ha escrito alguna comida en un documento por mes; los ponen la mudanza y las comidas que se marcan en un mes. Nunca bajan ni suben al revés. Técnicos (T), pero salen en la descarga | `null` o falta: sin meses (quien lee los meses empieza igualmente en noviembre de 2026, `datos.md`) |
| `foods`, `ingredients`, `blocks`, `rules` | Catálogo de comidas y reglas del menú (5.5) | `migrateData` completa |
| `listaCompra`, `listaCompraSimple` | Lo marcado en las dos listas de la compra (5.6) | `migrateData` las crea vacías |
| `decisiones` | El historial de las decisiones del perfil y de la zona horaria, con sus fechas (5.7) | **No se sabe**: nadie las ha apuntado todavía. `migrateData` no lo crea ni se inventa nada |
| `apariencia` | Cómo ha puesto su pantalla de inicio (5.8) | Como viene de serie: no ha cambiado nada. `migrateData` no lo crea |
| `_sellos` | **Técnico (T)**: la hora del último cambio de cada dato, `{ "<ruta>": [ms, id de la operación] }` (rutas como `perfil.peso`, `pesadas.<id>`, `comidas.<fecha>.<tipo>`, `foods.<id>.kcal`, `listaCompraSimple.marcados.<fila>`), para decidir qué cambio gana entre dos aparatos (R4, `sincronizacion.md`). Un dato quitado conserva su sello; los de más de 400 días se podan, salvo los que impiden que vuelva un alimento de serie borrado (o un campo suyo) | Sin el campo = ningún cambio por el motor todavía. No es de la persona: **no sale en la exportación** |

### 5.1 `perfil`

Se **sobrescribe campo a campo** al guardar (Tus datos, Objetivo y actividad, Reparto de comidas, Ajustes, el cierre de un
ciclo de peso): desde R4 (S2) solo los campos que se han cambiado, cada uno con su hora en `_sellos` (antes, el perfil
entero). El valor anterior de los datos que cambian los cálculos queda en el historial (5.7); el de los demás se pierde (H1).

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `perfil.nombre` | Cómo quiere que la llame la app | texto libre | puede ir vacío | — | U · D | Nunca sale a estudios |
| `perfil.sexo` | Para la fórmula de gasto y para enseñar el período | `mujer`, `hombre` | quien saltó el alta | — | U · D | — |
| `perfil.anioNacimiento` | Año de nacimiento | número entero | quien saltó el alta (entonces vale el de la firma de edad) | — | U · D | En tramos de 5 años |
| `perfil.altura` | Altura | número, **cm** (100-230 en el formulario) | quien saltó el alta | S | U · D | Con historial (5.7) |
| `perfil.peso` | Peso de referencia para los cálculos (no es una pesada) | número, **kg** (30-250, un decimal) | quien saltó el alta | S | U o A · D | Se pisa a mano o al cerrar un ciclo de peso si se acepta (`pesoActualizado`). Las medidas de verdad están en `pesoTracking`. Con historial (5.7) |
| `perfil.palBase` | Gasto del día a día sin contar el entreno | `escritorio`, `de_pie`, `exigente` (`PAL_BASE_NIVELES`) | perfiles muy antiguos usan `perfil.actividad` | s? | U · D | Con historial (5.7) |
| `perfil.actividad` | Selector único de antes de separar día a día y entreno | `sedentario`, `ligero`, `moderado`, `alto` | solo perfiles muy antiguos; se deja de usar al guardar con el formulario nuevo | s? | U · D | Heredado: la exportación lo saca tal cual |
| `perfil.entrenamientos[]` | Entrenos habituales: `tipo` (`TIPOS_ENTRENAMIENTO`: `pesas`, `correr`…), `horas` por sesión, `frecuenciaSemanal` | lista; horas en **h**, frecuencia en sesiones/semana | lista vacía = no entrena; las filas a medias no se guardan | s? | U · D | Es lo que se **declara**, no lo que se hace: lo hecho está en el entreno. Con historial (5.7) |
| `perfil.objetivo` | La fase | `mantenimiento`, `volumen`, `definicion` | = `mantenimiento` | s? | U · D | **La decisión más importante como contexto**; con historial (5.7) |
| `perfil.calibracionKcal` | Ajuste fino aprobado al cerrar ciclos de peso | número, **kcal/día** | = 0, sin calibrar; se pone a 0 al cambiar de fase | s? | U+A · D | Con historial (5.7); los de los cierres, también en `historialCiclos` (5.3) |
| `perfil.presetComidas` | Reparto elegido | `clasico-4`, `sin-merienda-3`, `sin-desayuno-3`, `intermitente-2`, `cinco-5` | perfiles de antes: `clasico-4` | — | U · D | Con historial (5.7) |
| `perfil.repartoComidas` | Peso de cada comida en el día; las claves son los `mealType` en español (`Desayuno`, `Media mañana`, `Comida`, `Merienda`, `Cena`) | objeto, fracciones que suman 1 | perfiles de antes: el clásico | — | U · D | Con historial (5.7) |
| `perfil.diasEntreno` | Días de la semana en que entrena (nombres de `DAYS`, en español) | lista | lista vacía = no lo ha dicho | — | U · D | Es lo que se declara; con historial (5.7) |
| `perfil.horaEntreno` | Franja | `manana`, `tarde`, `noche` | `null` = no lo ha dicho (nunca se inventa) | — | U · D | Con historial (5.7) |
| `perfil.entrenoComida` | Antes o después de qué comida: `{ momento: antes \| despues, comida }` | objeto | `null` = no lo ha dicho | — | U · D | Con historial (5.7) |
| `perfil.avatar` | El muñeco de antes: el de la coleta o el del pelo corto. Vale mientras no haya `apariencia.aspecto` (5.8). Ya no se escribe: lo conservan quienes lo tenían | `mujer`, `hombre` | no lo tenía: el de serie. Una copia vieja de la app lo pone según el sexo | — | U · T | — |
| `perfil.idioma` | Idioma de la app | `es`, `en`, `ca`, `gl`, `eu` | perfiles de antes: `es` | — | U · T | — |
| `perfil.notificacionesPush` | Recordatorio de pesaje activado | sí/no | = no | — | U · T | — |
| `perfil.avisoDescongelar` | Aviso para descongelar activado | sí/no | = no | — | U · T | — |

### 5.2 `objetivos`

**Calculado** por `calcularObjetivosPerfil` cada vez que se guarda el perfil o se cierra un ciclo de peso con
cambios. No se edita a mano. Se sobrescribe entero; los de antes quedan en el historial (5.7). No dice con qué versión de las fórmulas se calculó (H12).
Si el perfil está incompleto no hay objetivos (no se calcula «a medias»). Todos son por día.

| Campo | Qué es | Unidad |
|---|---|---|
| `objetivos.kcal`, `prot`, `fat`, `carb` | Objetivo diario | kcal; g |
| `objetivos.bmr`, `kcalBase`, `kcalEntrenamiento`, `kcalMantenimiento` | Pasos del cálculo (metabolismo basal, día a día, entreno, mantenimiento) | kcal |
| `objetivos.objetivo` | Fase con la que se calculó | como `perfil.objetivo` |
| `objetivos.ajustePct` | Ajuste total aplicado (fase + calibración, con su tope) | % |
| `objetivos.calibracionKcal` | Calibración usada | kcal |
| `objetivos.fatFloor`, `carbMin` | Suelo de grasa y mínimo de carbohidrato | g (`carbMin` es `null` sin entreno habitual) |
| `objetivos.carbMinNotMet` | No se pudo llegar al mínimo de carbohidrato | sí/no |

Salud: s?. Origen: A. Clase: C (se puede rehacer desde el perfil **de ese momento**, que no se guarda).

### 5.3 `pesoTracking`

Las pesadas son **medidas**: no se borran nunca (al cerrar un ciclo pasan de `entradas` a `historial`). Todo lo
demás es configuración (decisión) o estado del ciclo en curso.

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `vecesSemana` | Pesadas a la semana | 2 o 3 | = 3 | — | U · D | Sin historial (H1) |
| `duracionSemanas` | Semanas de cada ciclo | 2, 3 o 4 | = 3 | — | U · D | Sin historial (H1) |
| `cicloInicio` | Primer día del ciclo en curso | día local | `null` = sin ciclo abierto | — | A · E | — |
| `entradas[]` | Pesadas del ciclo en curso (misma forma que `historial[]`) | lista | vacía | S | U · M | — |
| `historial[]` | Todas las pesadas de los ciclos ya cerrados: las que pasan aquí al cerrar un ciclo y, desde R4 (S2), una apuntada sin conexión con fecha anterior al último cierre que llega después de él (va en su sitio por fecha, sin abrir otro ciclo) | lista | `migrateData` la crea vacía | S | U · M | — |
| ↳ `id` | Id de la pesada | texto | — | — | Sis | — |
| ↳ `fecha` | Día de la pesada: **el día en que se apuntó** (no se puede apuntar un día pasado; una apuntada sin conexión conserva su día aunque llegue a la cuenta más tarde) | día local | — | S | Sis · M | Sin hora ni zona (H2, H10) |
| ↳ `peso` | El peso | número, **kg** | — | S | U · M | Sin campo de fuente: hoy siempre a mano (H5). Corregir la de hoy la sobrescribe |
| ↳ `atipico` | Marcada como atípica al guardarla (más de un 1,5 % de cambio) | sí/no | — | S | U · M | — |
| ↳ `motivo` | Motivo de la atípica: clave fija (`Enfermedad`, `Viaje`, `Regla / retención de líquidos`, `Comida muy copiosa o salada`, `Otro`, `Sin especificar`), en español y traducida al mostrarla | texto | `""` si no es atípica | S | U · M | Utilizable (no es texto libre) |
| `pausas[]` | Pausas del ciclo en curso: `inicio`, `fin`, `motivo` | días locales; `motivo` **texto libre** | `fin: null` = pausa abierta | s? | U · M | El motivo, fuera de los estudios (texto libre) |
| `historialCiclos[]` | Resumen de cada ciclo cerrado, el más reciente primero | lista | — | s? | A+U · M | **Solo guarda los 12 últimos** (H9) |
| ↳ `inicio`, `fin` | Primer y último día del ciclo | días locales | — | — | A · M | — |
| ↳ `pctSemana` | Tendencia calculada | % del peso por semana | `null` = menos de 2 pesadas normales | S | A · M | — |
| ↳ `nivel` | Evaluación (`optimo`, `aviso`, `accion`, `ineficaz`, `direccion-contraria`) | texto | `null` en mantenimiento o sin tendencia | s? | A · M | — |
| ↳ `ajusteKcalAplicado` | Calibración que la persona aceptó | kcal/día | 0 = no aceptó o no había sugerencia | s? | U · M | Es lo más parecido a un historial de decisiones que hay hoy |
| ↳ `pesoActualizado` | Si se cambió `perfil.peso` con la última pesada | sí/no | — | — | U · M | — |
| ↳ `pausas` | Las pausas de ese ciclo | lista | — | s? | U · M | — |
| `recordatorioDescartadoFecha` | Día en que se cerró el aviso de pesarse | día local | `null` | — | U · T | — |

### 5.4 `comidasCompletadas`

`comidasCompletadas.<fecha>.<mealType>`: una entrada por comida marcada, como hecha o como no hecha. `<fecha>` es el día local
**de la comida**: hoy, o ayer en las «No la hice» (la app no deja marcar otros), y `<mealType>`, el tipo de comida en español. Salud: S (ingesta real).
Origen: U (y A para las macros). Clase: M.
**Dónde vive** (R4, S5b): en `rueda-de-platos:comidas-AAAA-MM-v1`, un documento por mes con `{ version: 1, mes,
comidasCompletadas, _sellos }` (la misma forma de dentro que aquí; el sello de cada comida, `comidas.<fecha>.<tipo>`). Un mes
lleno ocupa ~20 KB. Antes de la mudanza (data-v1 en la 1) vivían dentro de data-v1, donde crecían unos 160-180 KB al año
más ~85 KB de sellos (H8, resuelto). La app junta lo que haya en los dos sitios por el sello más nuevo (`fusionarComidas`,
`logica/comidas-meses.js`).

| Campo | Qué es | Tipo y unidad | Si falta | Para estudios |
|---|---|---|---|---|
| `hecha` | Si se hizo la comida del menú | `true` (también con cambios) o `false` («No la hice») | — | Una comida **sin entrada** sigue siendo «no se sabe»: ni hecha ni no hecha |
| `otra` | Con `hecha: false`: comió otra cosa, sin decir cuánto. Sin él, «No comí» | `true` | no aplica, o «No comí» | Ese día no se puede sumar |
| `slotId` | Qué comida del menú era | id del menú; `null` = no se sabe («No la hice» de un menú que quizá no era aún el de ese día: `menu.md`) | registros antiguos (`{ hecha: true }` a secas) | Apunta a un menú que puede haber desaparecido (H3); `semana` y `dia` no |
| `semana`, `dia` | El hueco del menú: la semana del ciclo (1 o 2) **que estaba abierta en pantalla** (con la fecha del menú, `fechaMenu`, se sabe si era la que tocaba; sin ella, el menú se abre en la 1 y no lo asegura) y el día en español | número; texto; `null` = no se sabe | **no se sabe**: marcada con una versión de la app que no lo apuntaba | `dia` puede no ser el día de `<fecha>` en los registros de cuando «Hecha» marcaba hoy cualquier comida del menú; ahora solo la de hoy |
| `fechaMenu` | Para qué día era esa comida, según la fecha que tenía el menú al marcarla | `AAAA-MM-DD` | **no se sabe**: el menú no tenía fecha, o es de antes de guardarla | Distinta de `<fecha>`: se hizo otro día. La fecha del menú se pone sola y puede estar mal; corregirla no rehace lo ya marcado |
| `macros.kcal`, `macros.prot`, `macros.fat`, `macros.carb` | **Lo comido de verdad**, con los cambios aplicados y lo comido de más (`extras`) incluido. Con «No comí», 0 | kcal; g (un decimal) | registros antiguos y «Comí otra cosa»: no se sabe | Se compara con `planificado`. **En los registros sin `semana`**, un alimento bajado a 0 raciones contaba como una ración entera (un fallo ya corregido): esas comidas llevan kcal de más y no se pueden distinguir |
| `planificado.kcal`, `.prot`, `.fat`, `.carb` | **Lo que propuso la app** para ese hueco, antes de cambiar raciones con − y + | kcal; g (un decimal); `null` = no se pudo calcular (el menú ya no está, o falta algo del catálogo) | **no se sabe**, como `semana` | Se calcula al marcar, con el catálogo de ese momento y el menú que se ve: con uno generado hoy después de esa comida, es lo que propone el nuevo |
| `raciones.<componente>` | Las raciones cambiadas con − y +: `{ antes, ahora }`, la propuesta y la final. `<componente>`: `protein`, `carbo`, `garbanzos`, `closedDish`, `item`, `grasaExtra` o `aceiteExtra` | objeto; raciones; `null` = no se sabe qué se propuso | con `semana` guardada, no se cambió ninguna; sin ella, no se sabe | Dice qué alimento explica la diferencia con `planificado`. Va en `datos.json`, no en la tabla. Las «No la hice» no lo llevan |
| `cambios.<línea>` | Lo cambiado en cada línea de la comida: `{ foodId, gramos, antes }` o `{ omitido: true, antes }` | objeto; g | solo si hubo cambios | `foodId` apunta al catálogo propio de la cuenta |
| ↳ `antes` | El alimento y los gramos que proponía el menú en esa línea: `{ foodId, gramos }` | objeto; g; `null` = no se sabe | no se sabe, como `semana` | Los gramos propuestos, no los que quedaban tras − y + |
| `extras` | Lo comido de más («+ Comí algo más»), en el orden en que se apuntó: `[{ foodId, gramos }]`. Puede repetir un alimento | lista; g (enteros, más de 0) | no hubo nada de más, o es de una versión de la app sin este campo (no se distinguen) | **Ya están sumados en `macros`**, también la fruta y la verdura (la verdura del plato, en cambio, no cuenta). No están en `planificado`. `foodId` apunta al catálogo propio de la cuenta, y puede haberse borrado |

### 5.5 Catálogo de comidas: `foods`, `ingredients`, `blocks`, `rules`

Todo **decisión** (se sobrescribe campo a campo, cada uno con su hora en `_sellos` desde R4, S2) y nada de salud directa, aunque una dieta puede revelar de forma indirecta
religión o salud (alergias, celiaquía).

**`foods[]`, alimentos con sus macros por 100 g.** Los de la semilla (`FOODS_SEED`, ids `f_…` fijos) llegan a todas
las cuentas y `migrateData` añade los nuevos sin pisar los editados. Los propios llevan `f_` + `uid()`.

| Campo | Qué es | Tipo y unidad | Si falta | Para estudios |
|---|---|---|---|---|
| `id` | Id del alimento | texto | — | Los de la semilla son comunes a todas las cuentas; los propios, no |
| `name` | Nombre (dato del usuario, no se traduce) | texto | — | Los nombres propios identifican: fuera de los estudios |
| `categoria` | Carpeta (`CATEGORIAS_ALIMENTOS`: `proteinas`, `carbohidratos`…) | texto | alimentos propios muy antiguos | Sirve para agrupar sin nombres |
| `emoji` | Dibujo propio | texto | `""` = el de la carpeta | — |
| `kcal`, `prot`, `fat`, `carb` | Por 100 g | kcal; g | **un campo vacío se guarda como 0** (H4) | No distingue «0» de «no lo sé» |
| `grasaSaturada`, `azucares`, `fibra`, `sal` | Por 100 g | g | sin el campo = sin dato (bien) | — |
| `fuente` | De dónde sale el dato: `Estándar`, `Etiqueta`, `Manual`, `Foto (IA) — revisar` o lo que escriba la persona | **texto libre** | — | Útil, pero no es una lista cerrada (H5) |

**`ingredients[]`, lo que el motor sortea en cada carpeta del menú.**

| Campo | Qué es |
|---|---|
| `id`, `name` | Id y nombre (dato del usuario) |
| `category` | Carpeta del menú (proteína, carbo, verdura, plato cerrado, desayuno…) |
| `ruleType` | `frecuencia`, `probabilidad` o `bloque_miembro` |
| `freqCantidad`, `freqPeriodo` | Veces por `semana` o por `ciclo` (dos semanas), con `frecuencia` |
| `probabilidad` | % de salir, con `probabilidad` |
| `active` | Si entra en el sorteo |
| `foodId`, `gramos` | Alimento del catálogo y gramos por ración (g) |
| `composicion[]` | Plato compuesto: `{ id, foodId, gramos }` por alimento |
| `cantidad` | Texto libre de la cantidad («una lata») |
| `blockId` | Grupo (`blocks[]`) al que pertenece |
| `peso` | En un plato de un grupo de proteína, su peso en el sorteo del grupo cuando sale «X veces cada 2 semanas» (relativo: con 1 vez y dos platos alternan). Sin él cuenta 0. Un plato nuevo lleva 1 |
| `vecesSemanas` | En un plato de un grupo de proteína, `[una semana, la otra]`: cuántas veces sale cuando el grupo está en «Distinto cada semana» (enteros ≥ 0). Opcional: los platos guardados antes de que existiera no lo tienen (la migración se lo pone si el patrón del grupo cuadra); sin él, el grupo no usa su patrón y sale sus veces. Un plato nuevo lleva `[1, 1]`. Se conserva aunque el grupo esté en «X veces» |

**`blocks[]`, grupos que se reparten juntos**: `id`, `name`, `category` (`proteina` o `cerrado`), `cicloFrecuencia`
(veces cada 2 semanas), `weeklyPattern` (dos semanas con `counts` por posición de sus platos: **derivado** de los
`vecesSemanas` de sus platos; su presencia dice que el grupo está en «Distinto cada semana») y `distribucion` (texto de
los grupos de la semilla de antes del 14-sep; se conserva, pero la app ya no lo enseña). Cualquier cuenta crea los
suyos: los de proteína con su nombre, y el de platos cerrados (uno por cuenta) con el primer plato, con id `b_cerrados`
y **sin `name`** (la app enseña «Platos cerrados» en su idioma). Detalle: `menu.md`, «Grupos del catálogo».

**`rules[]`, reglas de combinación**: `id`, `itemIds` (2 a 4 ids de ingredientes) y `level` (`nula`, `baja`,
`alta`, `maxima`).

Para estudios: el catálogo no sale (como mucho, sus carpetas). Sin historial (H1).

### 5.6 `listaCompra`, `listaCompraSimple`

`marcados` (las filas tachadas: `{ <fila>: true }`) y `generadoEn` (el `generatedAt` del menú al que pertenece).
Una por cada menú. Clase T. Sin interés para estudios.

---

### 5.7 `decisiones`

El historial de lo que decide la persona y cambia los cálculos (`logica/decisiones.js`). Lo escriben las mismas operaciones que
cambian el perfil, en la misma transacción, y una más al abrir la app (`ponerDecisionesAlDia`, `sincronizacion.md`). Lo leen «Tus
etapas» (Perfil), el resumen mensual y la exportación. Es un campo **opcional**: no sube la `version`, y una copia vieja de la app lo
conserva sin tocarlo.

Forma: `{ "<dato>": { "inicio"?: valor, "<AAAA-MM-DD>": valor, … } }`. Cada entrada dice «desde este día, este valor», hasta la siguiente.
`inicio` = desde antes de que la app lo apuntara: **no se sabe desde cuándo**. Un día sin ninguna entrada delante = no se sabe. `null` =
ese dato no estaba puesto.

| Dato | Qué es |
|---|---|
| `objetivo`, `calibracionKcal`, `palBase`, `entrenamientos`, `diasEntreno`, `horaEntreno`, `entrenoComida`, `repartoComidas`, `presetComidas`, `peso`, `altura` | El valor del campo de `perfil` del mismo nombre (5.1), con su misma forma. Clase D; salud, la de su campo |
| `objetivos` | Los objetivos de ese día, como en 5.2 (calculados: clase C) |
| `zona` | Zona horaria del aparato (nombre IANA, `Europe/Madrid`). Se apunta al terminar el alta y al abrir la app o volver a ella, cuando no es la última. Una misma zona puede salir con dos nombres (`Asia/Calcutta`, `Asia/Kolkata`) según el navegador. Origen Sis |
| `apartadas` | No es un dato, sino una lista: `[{ dato, desde, valor, apartada }]`, entradas quitadas de su sitio por ser posteriores a mañana cuando la persona cambió ese dato (`apartada`: ese día). Uno de los dos relojes iba mal y no se sabe cuál: **si son muchas y con fechas creíbles, las buenas son estas**. Casi nadie la tiene |

No se siguen el nombre, el sexo, el año de nacimiento, el avatar, el idioma ni los avisos.

**Con qué fecha**: el día local del aparato al hacer el cambio (viaja en la operación). La primera vez se apunta además lo que ya había:
con la fecha de su sello (`_sellos`), si la hay, o como `inicio`. La de los `objetivos` es la del
último dato que entra en su cálculo (no la del idioma o el nombre). Lo cambiado desde una copia vieja de la app, que no sabe del
historial, se apunta con la fecha de su sello la próxima vez que se abra una nueva; si no hay sello, o es anterior a lo ya apuntado, con la
de ese momento, para no perder el valor de antes. Un perfil muy antiguo con `actividad` apunta su `palBase` equivalente.

**Lo que hay que saber antes de usarlo**:
- la precisión es de **un día**, y de un día queda solo el último valor. Las fechas no retroceden: tras volar hacia el oeste, un
  cambio puede quedar en el día anterior ya apuntado, que es posterior al del calendario de allí;
- las fechas que salen de un sello o de una operación de antes (sin su día) son días **UTC**, no locales: a medianoche pueden ir un día
  adelante o atrás;
- con el reloj de un aparato a más de un día de la hora real, sus cambios quedan con esa fecha mala, y puede haber `apartadas`
  (están en `datos.json`, no en la tabla `decisiones`). Una entrada en el futuro se queda ahí hasta el siguiente cambio de ese dato, y
  mientras haya una de `zona` no se apunta ninguna otra zona;
- unos objetivos que cambiaron solo por el cambio de año (la edad: 6-10 kcal) pueden llevar una fecha anterior;
- de dos cambios seguidos desde una copia vieja queda el último; y uno hecho desde ella el mismo día UTC que uno ya apuntado lo sustituye,
  aunque allí fuera ya el día siguiente;
- un cambio que pierde frente a otro más nuevo de otro aparato solo queda en el historial si llegó antes que él;
- `objetivos` son los que la app tenía guardados, con los que trabajaban los menús. Si se recalibran las fórmulas, los nuevos entran con
  el siguiente cambio del perfil, no el día en que se publican.

### 5.8 `apariencia`

Cómo ha puesto cada persona su pantalla de inicio (`navegacion.md`, «El inicio a tu gusto») y su muñeco (`fitdraft-gimnasio.md`, «El muñeco»). Es solo comodidad: no es de salud, no dice nada de lo que
come o entrena y **no sirve para estudios**. Lo escriben `editarApariencia`, cada campo entero, y `estrenarAspecto`, el muñeco de serie al crear el perfil (`logica/apariencia-operaciones.js`). Campo **opcional**:
no sube la `version`, y una copia vieja de la app lo conserva sin tocarlo. Sale en `datos.json` («Descargar mis datos») tal cual, y en ninguna tabla.

| Campo | Qué es | Tipo y unidad | Si falta | Salud | Origen · clase | Para estudios |
|---|---|---|---|---|---|---|
| `apariencia.orden` | Qué iconos hay en el inicio y en qué orden: `{ ventanas: [[claves], …], barra: [claves] }`. Las claves, las de `ICONOS` (`ui/marco/navegacion.js`); puede haber alguna que esta versión no conozca. Va entero, también con lo que esa persona no ve. Lo escribe cada movimiento al ordenar los iconos, y «Volver a como estaba», a `null` | objeto de listas de texto | el de serie. `null` = lo volvió a poner como estaba | — | U · T | No |
| `apariencia.fondo.cual` | El fondo | `crema`, `menta`, `azulejo` (en pantalla, «Cocina»), `mantel`, `tarde` («Atardecer»), `cielo`, `gimnasio`, `noche`; puede haber otro de una versión más nueva | `crema`. `apariencia.fondo` a `null` = lo volvió a poner como estaba | — | U · T | No |
| `apariencia.fondo.dibujos` | Si el fondo lleva dibujitos | sí/no | = sí | — | U · T | No |
| `apariencia.aspecto` | Su muñeco: `{ piel, corte, tipo, colorPelo, cara: [cosas], ropa, colorRopa }`. Es un dibujo: el tono de piel o el maquillaje que lleva no dicen nada de la persona, y no se usan para calcular. Se elige en «Tu avatar» y va entero en cada cambio; al crear el perfil se guarda el de serie si no hay otro, y ese no lleva sello | palabras, las de `OPCIONES` (`logica/avatar.js`); puede haber alguna de una versión más nueva, que se pinta como la de serie y no se toca | el de `perfil.avatar`; sin él, el de serie | — | U · T | No |

## 6. Menús

Cuatro claves: el menú completo (`menu-v1`) y su historial (`history-v1`), y lo mismo del menú simple
(`menu-simple-v1`, `history-simple-v1`). Son **lo planificado** de la nutrición. Se guardan como una lista suelta,
sin campo `version` (cuenta como la 1) (H3); la app ya lee también el sobre `{ version, slots }` (menú) y
`{ version, lista }` (historial), pero aún no lo escribe (`datos.md`, «Versiones y copias viejas de la app»). Desde R4 (S4a)
van por el motor de sincronización, con su migración (`migrarMenu`, `migrarHistorial`, `logica/menu-operaciones.js`). Salud:
s? (una dieta). Origen: A (el motor, con lo que decide la persona). Clase: C para el menú
en curso (se rehace al generar) y M para el historial.

**El menú** es una lista de huecos (dos semanas × los días × las comidas del reparto). No lleva fecha: el
`generatedAt` y el `inicio` están solo en el historial.

| Campo de cada hueco | Qué es | Tipo y unidad | Si falta |
|---|---|---|---|
| `id` | Id del hueco (lo que guarda `slotId` al marcarlo hecho) | texto | — |
| `week`, `day`, `mealType` | Semana 1 o 2, día (`DAYS`, en español) y comida | número, texto | — |
| `protein`, `carbo`, `verdura`, `closedDish`, `item` | Lo que sale, **por nombre** de ingrediente | texto | `null` = esa parte no va |
| `garbanzos` | Lleva garbanzos | sí/no | — |
| `grasaExtra` | Grasa añadida para cuadrar: `{ nombre, foodId, gramos }` | objeto; g | sin grasa extra |
| `raciones` | Raciones ajustadas a los objetivos (`protein`, `carbo`, `closedDish`, `item`); la persona puede cambiarlas | objeto, número de raciones | = 1 ración |
| `_g` | Técnico (T), del motor de sincronización (S4a): el sello `[ms, id]` de la operación que puso ese menú (generar o deshacer), igual en todos los huecos. No se exporta | pareja | menú de antes de S4 («hora 0») |
| `_t` | Técnico (T), S4a: un sello por ración cambiada (`{ protein: [ms, id], "*": … }`; `*` es «restablecer»). No se exporta | objeto | sin cambios de raciones con el motor |

**El historial**: lista de `{ id, generatedAt, slots, inicio?, _i? }`, el más reciente primero, **con los 8 últimos** (H9).
`inicio` es el lunes en que empieza la semana 1 (día local, `AAAA-MM-DD`); la pone la app al generar (A) y la persona la puede cambiar (U). Si
falta, no se sabe. `_i`, técnico (T), es el sello de su último cambio y no se exporta. `generatedAt` es un instante ISO en UTC. Los huecos guardan cómo se generó el menú, sin los cambios de raciones
posteriores y sin marcas del motor.

Para estudios: lo planificado se identifica por nombres que la persona puede cambiar (H3). Cada comida marcada lleva al lado las
macros que se planificaron (`planificado`, 5.4); de las no marcadas solo queda el menú, mientras esté en el historial.

---

## 7. `despensa-v1`

Qué hay en casa. **Estado** (se sobrescribe), no medidas: sirve para la lista de la compra neta, no como registro de
consumo. Salud: —. Origen: U (y A al descontar comidas). `version: 1`, migración `migrarDespensa` (en el motor de
sincronización, desde R4 · S4b, `migrarDespensaMotor`).

| Campo | Qué es | Tipo y unidad |
|---|---|---|
| `items[]` | `{ id, foodId, zona, gramos, actualizado }` o, para verdura y fruta, `{ id, foodId, zona, tengo, actualizado }` | `zona`: `despensa`, `nevera`, `congelador` (en la fruta, `despensa` es lo que la app llama «Frutero»); **g** aproximados; `tengo` sí/no; `actualizado`: día local del último cambio |
| `menuConfirmadoId` | Menú con el que cuadran los descuentos | id o `null` |
| `consumos.<fecha>.<mealType>` | Lo descontado al marcar una comida: `{ slotId, items: [{ itemId, foodId, zona, gramos }] }` (lo descontado de verdad) | g; se recorta al confirmar otro menú |
| `compras.<fila>` | Lo sumado al tachar en la lista: `{ itemId, delta, creado }` (lo sumado de verdad) | g |
| `_sellos`, `_aplicadas`, y `_t` dentro de cada consumo y cada compra | Técnicos (T) del motor de sincronización (S4b): los sellos de cada dato, los últimos 300 movimientos `[opId, [ms, id], itemId, gramos]` y la hora de cada descuento o compra. No se exportan | — |
| `limpieza[]` | Lista de la compra de lo que no es comida: `{ id, nombre, comprado }` | texto libre |

Para estudios: no sale (ni la limpieza, que es texto libre).

---

## 8. Entreno

Cuatro tipos de clave, cada una con `version: 1` y su migración (`migrarCatalogo`, `migrarIndice`,
`migrarBorrador`, `migrarMes`). Unidades: **siempre kg, km y segundos**; las libras y millas son solo de pantalla
(`ajustes.unidadPeso`). Salud: s? en general (rendimiento físico), **S** cuando se cruza con peso o sueño; las notas
libres pueden contener cualquier cosa.

Desde R4 (subtarea S3b) van por el motor de sincronización entre aparatos (`sincronizacion.md`): cada cambio es una
operación que toca solo sus datos. El catálogo, el borrador y los meses llevan por eso un campo técnico más,
`_sellos` (**T**): la hora del último cambio de cada dato, `{ "<ruta>": [ms, id de la operación] }`, con rutas como
`rutinas.<id>.nombre`, `personalizados.<id>.favorito`, `aviso.grupos.<grupo>`, `sesiones.<id>` (y
`sesiones.<id>.series.<serie>.kg` al corregir), `sesion` y `cerrada.<id>` (en el borrador: una sesión terminada o
descartada, que ya no vuelve a estar en curso; se quedan 60 días). Un dato quitado conserva su sello. Sin el campo =
ningún cambio por el motor todavía. No es de la persona: **no sale en la exportación**. El índice no lleva sellos (es una
caché).

### 8.1 Respuestas cortas

- **Ids de ejercicio.** Los de la biblioteca común (`ex_…`, 80, `EJERCICIOS_SEMILLA`) son fijos y no se reutilizan:
  para quitar uno habría que ocultarlo, no borrarlo. Los propios (`exp_` + `uid()`) son únicos dentro de la cuenta;
  un propio con sesiones **no se borra, se archiva** (`archivado`), así que su id tampoco se reutiliza.
- **Propios frente a comunes.** Un propio no guarda ninguna relación con un común (H6): lleva su `nombre`, su
  `tipo`, su `musculo`, sus `secundarios` y su `equipo`, pero no «se parece a `ex_…`». Al importar de otra app, lo
  que se empareja por nombre usa el id común; lo que no, se crea como propio con `musculo: null` y `equipo: otro`.
- **Planificado frente a hecho.** La sesión lleva desde que se empieza una copia de lo que tocaba, `plan` (8.2), que ya no cambia:
  - Al terminar, en `ejercicios` se guardan solo las series hechas. Qué previstas no se hicieron, qué ejercicio se saltó y qué se añadió en
    marcha se saca comparando con `plan`, por `inst` y por el `id` de cada serie.
  - No depende de la rutina, que se puede sobrescribir después con los valores del día (`aplicarARutina`).
  - Con `ajustes.precargar` las series salen rellenas con lo de la última vez: `plan` guarda lo que se dejó escrito (`propuesto`), así que se
    sabe si la persona hizo otra cosa. **Sigue sin saberse si tecleó el mismo número que ya estaba** (H7).
  - «Sustituir solo hoy» conserva el `inst` y dice cuál había (`sustituyeA`).
  - Un entreno libre lleva `plan: null`. Uno sin el campo es de antes, importado o de una copia vieja de la app: no se sabe.
- **Fechas.** `inicio`, `fin` y las pausas son instantes ISO en UTC, y `zona`, la del aparato donde se empezó (o donde se escribió la fecha a mano): juntos dicen a qué hora
  local fue. Los entrenos de antes no la llevan (H2). El día y el mes del entreno (y la clave del mes) se calculan en la hora del aparato. Lo importado
  se interpreta en la zona del aparato que importa.

### 8.2 `entreno-AAAA-MM-v1`: las sesiones terminadas

Un documento por mes: `{ version, mes, sesiones, _sellos? }`. El mes es el del inicio, en hora local (decidido al
terminar, en el aparato que termina). **Medidas**: cada sesión
es un registro con fecha que solo cambia si la persona la edita (`actualizado` dice cuándo).

| Campo de la sesión | Qué es | Tipo y unidad | Si falta | Origen · clase | Para estudios |
|---|---|---|---|---|---|
| `id` | Id de la sesión | `ses_…` | — | Sis | — |
| `nombre` | Nombre (el de la rutina o el que se escriba) | texto libre | puede ir vacío | U · M | Fuera de los estudios |
| `rutinaId` | Rutina de la que salió | `rt_…` | `null` = entreno libre o importado | U · M | Lo que decía entonces, en `plan` |
| `inicio`, `fin` | Comienzo y final | instante ISO (UTC) | nunca; importado sin fin: **`fin` = `inicio`** (duración 0, H4) | Sis/U · M | Con `zona`, la hora local |
| `zona` | Zona horaria del aparato al empezar; en un importado, la del aparato que importa. No cambia aunque se termine en otra zona, salvo si al terminar se escribe otra fecha: entonces, la del aparato donde se escribe | nombre IANA (`Europe/Madrid`) | sin el campo = no se sabe (de antes o de una copia vieja) | Sis · M | Dice por dónde se anda, no dónde: como mucho, el país |
| `plan` | Lo que tocaba (abajo). Se pone al empezar y no cambia | objeto | **`null` = entreno libre; sin el campo = no se sabe** (de antes, importado o de una copia vieja) | A · M | — |
| `pausas[]` | `{ inicio, fin }` del cronómetro | instantes ISO | lista vacía | Sis · M | — |
| `esfuerzo` | «¿Cómo de duro fue?» en los entrenos de antes | entero, 1 a 5 | `null` = no contestado, o contestado en `esfuerzo10` | U · M | Junto con el siguiente: `esfuerzoDe` (`logica/entreno-sesion.js`) |
| `esfuerzo10` | «¿Cómo de duro fue?» | 1 a 10, de 0,25 en 0,25 | sin el campo = no contestado, o de antes (`esfuerzo`, que se lee al doble) | U · M | No es el mismo instrumento que el 1-5: uno de antes, al doble, solo da 2, 4, 6, 8 y 10 |
| `nota` | Nota de la sesión | texto libre | `""` | U · M | Fuera de los estudios |
| `gimnasio` | Dónde se entrenó | texto libre | `null` | U · M | Ubicación aproximada: fuera de los estudios |
| `origen` | `app`, `importado:hevy`, `importado:lyfta` | texto | — | Sis · M | Es el campo de fuente que pide H5: ya está |
| `lote` | Importación de la que vino | `lot_…` | `null` = de la app | Sis · M | — |
| `actualizado` | Última escritura (para fusionar copias) | ms | — | Sis · T | — |
| `ejercicios[]` | Los ejercicios, en orden | lista | — | | |

| Campo de cada ejercicio | Qué es | Tipo y unidad | Si falta |
|---|---|---|---|
| `inst` | Id de esta aparición (el mismo ejercicio puede salir dos veces) | `ei_…` | — |
| `ejercicioId` | Qué ejercicio | `ex_…` o `exp_…` | — |
| `sustituyeA` | El que se cambió «solo hoy». En los entrenos de antes puede ser el mismo que `ejercicioId` (se sustituyó y se volvió al que había): no es una sustitución, y la app y los CSV no la cuentan | id | `null` |
| `nota` | Nota del ejercicio | texto libre | `""` |
| `descansoSeg` | Descanso que tocaba | s | `null` en lo importado |
| `superserie` | Grupo de superserie (los seguidos con el mismo id) | `ss_…` | `null` |
| `series[]` | Las series **hechas** | lista | — |

| Campo de cada serie | Qué es | Tipo y unidad | Si falta | Para estudios |
|---|---|---|---|---|
| `id` | Id de la serie | `sr_…` | — | — |
| `tipo` | `normal`, `calentamiento`, `fallo`, `drop` | texto | — | El calentamiento no cuenta para volumen ni récords |
| `kg` | Peso. **Ojo**: en ejercicios `pareja` (dos mancuernas) es el de **una**; en `asistido_reps` es la **ayuda** (más kg = más fácil); en `lastre_reps`, el lastre | **kg** | `null` = ese tipo no lleva peso | La conversión a carga real depende del ejercicio: va en la exportación |
| `reps` | Repeticiones; en una serie unilateral, las del **lado más débil** | número | `null` = ese tipo no las lleva | — |
| `seg` | Duración | s | `null` | — |
| `km` | Distancia | km | `null` | — |
| `rir` | Repeticiones en reserva | número | `null` = no anotado; **sin la columna activada (`ajustes.mostrarEsfuerzo`) nunca se anota** | `null` no es 0 |
| `hecha` | Siempre `true` en lo guardado | sí/no | — | Las no hechas no están aquí; las previstas, en `plan` |
| `lados`, `repsIzq`, `repsDer` | Serie unilateral con las repeticiones de cada lado | sí/no; número | sin el campo = no dividida | — |

**`plan`**: `{ nombre, precargado, ejercicios[] }`, con los ejercicios y las series de la rutina en su orden.

| Campo del plan | Qué es | Tipo y unidad | Si falta |
|---|---|---|---|
| `nombre` | El de la rutina ese día (el del entreno se puede cambiar) | texto | sin el campo = la rutina no tenía |
| `precargado` | Si la app rellenaba las series al empezar (`ajustes.precargar`) | sí/no | `false` = no había nada escrito en ninguna |
| `ejercicios[].inst`, `ejercicioId` | La aparición y el ejercicio que tocaba. `inst` es el mismo que en `ejercicios[]` de la sesión, también si se sustituyó | `ei_…`; `ex_…` o `exp_…` | — |
| `ejercicios[].descansoSeg`, `superserie` | Su descanso y su grupo al empezar | s; `ss_…` | `null` |
| `ejercicios[].nota` | La nota del ejercicio en la rutina. La de la sesión (`ejercicios[].nota`) sale de ella, pero ese día se puede escribir otra | texto libre | sin el campo = no tenía |
| `ejercicios[].series[].id` | El `id` de la serie en la sesión: si está entre las hechas, se hizo | `sr_…` | — |
| `ejercicios[].series[].tipo`, `kg`, `reps`, `seg`, `km` | Lo que decía la rutina | como en la sesión | sin el campo = la rutina no lo concretaba |
| `ejercicios[].series[].propuesto` | Lo que la app dejó escrito, si era distinto: `kg`, `reps`, `seg`, `km` y, por lados, `lados`, `repsIzq`, `repsDer` | objeto | sin el campo (y con `precargado`) = lo mismo que decía la rutina. **`{}` = nada**: no había última vez que copiar |

Un ejercicio que se quita y se vuelve a añadir tiene otro `inst` y otras series: la app lo une por `ejercicioId` y por orden
(`emparejarPlan`, `logica/entreno-plan.js`), y la tabla `series-previstas` lo dice en `unida_por`. Con una serie suelta que se quita y se vuelve a
añadir no se hace: sale la prevista sin hacer y otra añadida.

### 8.3 `entreno-catalogo-v1`: ejercicios propios, rutinas y ajustes

Todo **decisión** (se sobrescribe; H1).

| Campo | Qué es | Tipo y unidad | Si falta |
|---|---|---|---|
| `propios[]` | Ejercicios propios: `id`, `nombre` (texto libre), `tipo` (`TIPOS_EJERCICIO`), `musculo` y `secundarios` (`GRUPOS_MUSCULARES`), `equipo` (`EQUIPOS`), `pareja`, `unilateral`, `creado` (día local), `archivado`, y si se importaron, `importado` y `lote` | lista | `musculo: null` en los importados sin emparejar |
| `personalizados.<id>` | Lo cambiado de cualquier ejercicio: `favorito`, `notaFija`, `descansoSeg` (s) | objeto | sin personalizar |
| `rutinas[]` | `id`, `nombre`, `carpeta`, `actualizado` (día local) y `ejercicios[]`: `{ ejercicioId, descansoSeg, nota, superserie, series[] }`, con cada serie como plantilla `{ tipo, kg, reps, seg, km }` | lista | `carpeta: null` = sin carpeta |
| `ajustes` | `unidadPeso` (`kg`/`lb`), `unidadDistancia`, `precargar`, `mostrarEsfuerzo`, `descansoSeg`, `descansoCalentamientoSeg` (s), `inicioSemana` (1 lunes, 0 domingo), `sonido`, `vibracion`, `gimnasio` (habitual, texto libre), `paseoDescanso` | objeto | `migrarCatalogo` completa |
| `aviso` | Aviso de «sin entrenar»: `pausa` (`{ desde, hasta }`, días locales), `silenciadoHasta`, `descartadoEl`, `grupos` (por grupo muscular, el día en que se cerró) | objeto | `null` = nada |
| `importaciones[]` | `{ lote, app, fecha, sesiones }` de cada importación | lista | vacía |
| `_sellos` | **Técnico (T)**: la hora del último cambio de cada dato (arriba, en la introducción de esta sección) | objeto | sin el campo = ningún cambio por el motor todavía |

Para estudios: `aviso.pausa` dice cuándo alguien declaró un parón (contexto útil), pero solo el último. Las rutinas
se pisan (H1); lo que decían el día de cada entreno, en su `plan` (8.2).

### 8.4 `entreno-indice-v1`: el índice (caché)

**Calculado** a partir de los meses: se puede reconstruir siempre (Ajustes → «Recalcular récords e historial»). Sirve para
saber qué meses existen sin listar la colección. La exportación no lo necesita para nada salvo para encontrar los
meses.

| Campo | Qué es |
|---|---|
| `version`, `calculo` | Versión del documento y de la regla de los récords (`CALCULO_INDICE`) |
| `meses.<AAAA-MM>` | Sesiones de cada mes |
| `ejercicios.<id>` | `ultima` (`{ sesionId, fecha, inicio, series }`), `records` (por clave: `pesoMax`, `e1rm`, `mejorSerie`, `volumenSesion`, `repsSerie`, `repsSesion`, `segMax`, `kmMax`, cada uno con `valor`, `fecha` y `sesionId`) y `sesiones` |
| `rutinas.<id>` | La última sesión de cada rutina: `{ sesionId, fecha, inicio, ejercicios }` |

Ojo: los récords con peso corporal usan `perfil.peso` de **hoy**, no el de aquel día.

### 8.5 `entreno-borrador-v1` y las copias del aparato

`{ version, sesion, actualizado, cerradas?, _sellos? }`, con `sesion: null` si no hay entreno en curso. `actualizado`
(ms) es cuándo se decidió lo que hay: el último cambio de la sesión o el momento en que se terminó o descartó.
`cerradas` (opcional) lo escribían las copias de la app de antes del motor (S0b): las últimas sesiones (hasta 10)
terminadas o descartadas en el aparato que escribió, con la hora del cierre, `{ <id de la sesión>: <ms> }`. Desde S3b
eso lo dicen los sellos `cerrada.<id>`, y `cerradas` se conserva y sigue valiendo como cierre. Clase T los dos: sirven
para que una sesión cerrada no vuelva a estar en curso y para que un «no hay entreno» que llega tarde no vacíe el
entreno en curso de otro aparato (`entreno.md`, «Reglas de guardado»). La sesión en curso tiene la forma de 8.2 más
`descanso` (`{ inicio, hasta, inst, avisado }`, en ms) y series aún sin hacer (`hecha: false`), que pueden llevar `puesta`,
`apartada` y `delante`: de dónde salen sus números, mientras se entrena; al terminar se quitan (`entreno.md`, «Poner un calentamiento delante»). Lleva
ya `zona` y `plan`, que pasan tal cual al terminar. Lo que aún no ha llegado a la cuenta espera en la cola
del motor del aparato, con los demás cambios (sección 10).

---

## 9. Cuerpo

### 9.1 `cuerpo-diario-v1`: sueño y pasos

`{ version, dias, _sellos? }`, con `version` 2 y `dias.<fecha>` = `{ sueno?, pasos? }`. Un día sin nada no se guarda. **Medidas**, a
mano. Salud: S. Migración `migrarDiario`. Va por el motor de sincronización entre aparatos (R4, `sincronizacion.md`).

| Campo | Qué es | Tipo y unidad | Si falta | Para estudios |
|---|---|---|---|---|
| `<fecha>` | Día. El sueño va en el día en que uno **se despierta** | día local | — | Sin zona (H2) |
| `sueno.horas` | Horas dormidas | h, de cuarto en cuarto, 0-24 | sin `sueno` = sin dato | La pantalla deja elegir de 0 a 14: 0 es una noche en blanco, y **14 quiere decir «14 h o más»** (así lo dice la pantalla). Las de la versión 1 se guardaban **recortadas a 3-11** (H4). Sin fuente (H5) |
| `sueno.sinRecorte` | `true` en una noche de 3 o de 11 h apuntada desde la versión 2: son horas de verdad | sí o nada | en una de 3 u 11, sin el campo = **pudo ser un recorte** (menos de 3 o más de 11), también si después se le cambió solo la cara; en las demás no hace falta | — |
| `sueno.calidad` | Cara elegida | 2, 4, 6, 8 o 10 (escala 1-10) | `null` = no la puso | — |
| `pasos` | Pasos del día (se pueden corregir los de los últimos 7) | entero, 0-100 000 | sin el campo = sin dato; **0 es «no anduve»** | Sin fuente (H5) |
| `_sellos` | **Técnico (T)**: hora del último cambio de cada dato, `{ "dias.<fecha>.sueno" \| "dias.<fecha>.pasos": [ms, id de la operación] }`, para decidir qué cambio gana entre dos aparatos. Se podan los de más de 400 días. Un dato quitado conserva su sello | objeto | sin el campo = ningún cambio por el motor todavía | No es de la persona: **no sale en la exportación** |

### 9.2 `informes-favoritos-v1`

`{ version, lista, _sellos? }`: informes con estrella, `{ id, tipo: pre | cons, spec? }`, con `spec` = `{ pregunta,
huecos, periodo, vista }` en los montados en el constructor. Preferencia (T); sin interés para estudios. Va por el motor
de sincronización; `_sellos` (`{ "lista.<id>": [ms, id] }`) es técnico (T), como en 9.1, y no sale en la exportación.

### 9.3 `periodo-v1`

`{ version, permiso, dias, _sellos? }`. Solo existe si se ha dado el permiso aparte del período (sección 3); al retirarlo quedan `permiso`
y ningún día. Lo que quede en un aparato de antes de que subiera a la cuenta, en la sección 10.

| Campo | Qué es | Tipo y unidad | Si falta | Salud |
|---|---|---|---|---|
| `permiso.activo`, `permiso.version` | Si hay permiso ahora y para qué texto | sí/no; texto `AAAA-MM-DD` | sin permiso | s? |
| `permiso.firma`, `permiso.desde` | La firma más alta del libro que conoce el documento, y con cuál se abrió el permiso actual (1 = nunca se ha retirado) | número entero | 0 = ninguna | Técnico (T) |
| `dias.<día local>.regla` | Día de regla. Objeto vacío; ahí irá el detalle (flujo) | objeto | no se apuntó, que **no es «no hubo»** | **S** |
| `dias.<día local>.relaciones` | Día con relaciones sexuales | objeto | ídem | **VS** |
| `_sellos` | Técnico (T), como en 9.1: `{ "dias.<fecha>.<dato>": [ms, id] }`. **Dice qué día y qué dato aunque ya se haya quitado**; se poda al guardar algo pasados 400 días, no antes. Retirar el permiso los borra todos | objeto | ningún cambio | **VS** |

Para estudios, lo mismo que en la sección 10: la regla, solo con un consentimiento propio; `relaciones`, nunca.

---

## 10. Solo en el aparato (`localStorage`)

No llegan a la nube: una exportación hecha desde otro aparato no los tiene. Las que llevan `:<uid>` son de una
cuenta y se borran con «Eliminar cuenta» en ese aparato.

| Clave | Qué es | Salud | Para estudios |
|---|---|---|---|
| `fooddraft:periodo-v1:<uid>` | Los días del período de antes de que subiera a la cuenta: `{ version, regla, relaciones }`, dos listas de días locales (`migrarPeriodo`). Ya no se escribe: se sube al dar permiso y se quita | **S** (regla) y **VS** (`relaciones`: días con relaciones sexuales) | La regla, solo con un consentimiento propio; `relaciones`, nunca |
| `fooddraft:entreno-borrador:<uid>` | Copia del borrador del entreno de antes de S3b. Ya no se escribe: la primera carga con S3b la pasa a la cola del motor y la borra (también al cerrar sesión) | s? | Copia |
| `fooddraft:entreno-pendientes:<uid>` | Sesiones terminadas sin confirmar en la nube, de antes de S3b (misma forma que 8.2). Se pasan a la cola del motor y se borran, como la de arriba | s? | Copia: lo que haya aquí aún no está en la nube |
| `fooddraft:pendientes:<uid>` (y sus variantes por pestaña e ilegible, `datos.md`) | Cola del motor de sincronización (`sincronizacion.md`): `{ version, ops, tocada }`, cada operación `{ id, op, args, creada, claves, estado, ... }` con sus datos en `args`. Desde S1b lleva el sueño, los pasos y las estrellas mientras no llegan a la cuenta, desde S2 los cambios de los datos principales (perfil, pesadas, comidas hechas, catálogo, listas), desde S3 los del entreno (el entreno en curso, los terminados, rutinas y ajustes), desde S4a los de los menús y desde S4b los de la despensa | **S** (el sueño, los pasos, las pesadas, las comidas hechas, el perfil, los entrenos) | Copia: lo pendiente aún no está en la nube; lo apartado no llegará (la exportación lo saca aparte, `soloEsteAparato.cambiosSinGuardar`) |
| `fooddraft:buzon-avisos:<uid>` | Lo último que este aparato escribió en el buzón | — | Técnica |
| `fooddraft:mas-usado:<uid>` | Cuántas veces se ha abierto cada icono en este aparato, por día local, de los últimos 14: `{ "<AAAA-MM-DD>": { <clave del icono>: n } }`. Para «Lo más usado» del buscador de apps | — (Período no se apunta nunca) | No: es una comodidad, y de un solo aparato |
| `fooddraft:verificacion-enviada:<uid>`, `fooddraft:push-token-v1-borrado:<uid>`, `rueda-de-platos:migrated:<uid>` | Marcas técnicas | — | — |
| `fooddraft:avisos-estrenar-token`, `fooddraft:idioma`, `fooddraft:politica-vista`, `fooddraft:menu-en-uso`, `fooddraft:explicaciones-vistas`, vistas, avisos y juegos | Comodidades del navegador, sin cuenta (lista en `datos.md`) | — | — |

---

## 11. Fuera de este diccionario

Solo se nombran: **Stripe** (cliente, pagos y facturas, en su portal), los **registros de las Cloud Functions**
(Cloud Logging) y las **copias de seguridad** de Firestore. Tampoco la clave retirada `push-token-v1`, que la app
solo borra.

---

## 12. Huecos encontrados

Lo que obliga a cambiar algo **antes del lanzamiento** si se quiere que los datos sirvan para estudios. La columna
§4.3 los enlaza con la tabla de huecos de la auditoría de datos (`local/auditoria-2026-11/04-datos-para-estudios.md`,
§4.3, fuera del repositorio): **1** decisiones sobrescritas · **2** zona horaria · **3** `version` de los menús ·
**4** «sin dato» frente a 0 · **5** fuente de la medida · **6** propios frente a comunes · **7** planificado frente a
hecho · **8** `comidasCompletadas` en `data-v1`. «Nuevo» = no estaba en esa tabla.

| Hueco | Qué pasa hoy | §4.3 |
|---|---|---|
| **H1** Decisiones sin historial | **Resuelto en parte**: las del perfil que cambian los cálculos y los `objetivos` tienen historial (5.7). Se siguen sobrescribiendo: configuración del peso, rutinas, ajustes del entreno, catálogo y reglas del menú, estado premium. Solo `historialCiclos` guarda algo del pasado (las calibraciones aceptadas). | 1 |
| **H2** Sin zona horaria | **Resuelto en parte**: `decisiones.zona` (5.7) dice en qué zona estaba el aparato desde cada día, con un día de precisión. Cada entreno lleva la suya (`zona`, 8.2), también los importados (la del aparato que importa). Los de antes no, y ningún otro dato: ahí solo queda ese historial. | 2 |
| **H3** Menús sin `version` y frágiles | Las cuatro claves de menú se guardan sin `version` ni migración: la app ya sabe leer el sobre con versión, pero no lo escribe hasta el paso 2 de R13. La fecha del menú (`inicio`) está desde diciembre de 2026 en su entrada del historial, y la de cada comida marcada, en `fechaMenu`; los de antes no la tienen. Los huecos nombran los ingredientes por **nombre** (renombrar uno rompe el vínculo). `slotId` apunta a un menú que desaparece tras 8 generaciones. | 3 |
| **H4** «Sin dato» guardado como algo | kcal y macros vacíos de un alimento se guardan como 0; un entreno importado sin hora de fin queda con duración 0; las horas de sueño de la versión 1 fuera de 3-11 quedaron como 3 u 11 (**resuelto** desde la 2: se guardan las de verdad, y las dudosas se distinguen, 9.1). (Bien resueltos: pasos, RIR, esfuerzo, calidad del sueño, `horaEntreno`.) | 4 |
| **H5** Sin fuente de la medida | Pesadas, sueño y pasos no dicen si son a mano, de báscula o de un reloj (hoy todo es a mano). `foods[].fuente` existe, pero es texto libre. El entreno sí la tiene (`origen`). | 5 |
| **H6** Propios sin equivalencia | Un `exp_…` no dice a qué `ex_…` se parece; los importados sin emparejar no tienen músculo. | 6 |
| **H7** Planificado frente a hecho | **Entreno, resuelto**: cada sesión lleva lo que tocaba y lo que la app dejó escrito (`plan`, 8.2). Los de antes no, y sigue sin saberse si alguien tecleó el mismo número que ya estaba. **Nutrición, resuelto**: cada comida marcada guarda lo comido y lo planificado, y existe el «No la hice» con sus dos respuestas (5.4). Las de antes no lo llevan, y una sin marcar sigue siendo «no se sabe». | 7 |
| **H8** Comidas hechas en `data-v1` | **Resuelto** (R4, S5b): las comidas van a un documento por mes (`comidas-AAAA-MM-v1`) y data-v1 se queda en unas decenas de KB. Antes, marcando todas las comidas y con los sellos del motor, el tope de 1 MiB llegaba hacia los 4,9 años de uso. | 8 |
| **H9** Recortes que pierden pasado | `historialCiclos` guarda 12 ciclos; el historial de menús, 8. | Nuevo (relacionado con 1 y 7) |
| **H10** Pesadas solo de hoy y sin hora | No se puede apuntar una pesada de un día pasado ni se sabe a qué hora fue (en ayunas o no). | Nuevo (relacionado con 2) |
| **H11** `data-v1` sin `version` | **Resuelto** (R12): lleva `version: 1`, y una copia de la app que lea una versión mayor que la suya no escribe nada (`datos.md`). | Nuevo (relacionado con 3) |
| **H12** Fórmulas sin versión | `objetivos` no dice con qué versión de las fórmulas se calculó (cambian cuando se recalibran). El historial (5.7) guarda los números que hubo cada día, así que no hace falta volver a calcularlos. | Nuevo (relacionado con 1) |

Lo que **ya está bien** para estudios: el entreno en kg, km y segundos; ids fijos de la semilla de alimentos y
ejercicios; los propios archivados en vez de borrados; las pesadas que nunca se borran; `origen` y `lote` en el
entreno; el texto libre (notas, gimnasio, nombres, motivos de pausa) en campos propios, separado de los números; y
las claves con `version` y migración (datos principales, despensa, entreno, cuerpo, período), que no dejan a una copia
vieja de la app escribir encima de una versión más nueva y conservan los campos que no conocen.

---

## 13. La exportación («Descargar mis datos»)

Ajustes → Privacidad descarga un ZIP con todo lo de este documento (`logica/exportacion.js`; cómo funciona, en
`datos.md`). Es la forma de llevarse los datos, y la misma pieza que algún día alimentaría una base de estudios.

**`datos.json`**: los mismos campos que guarda la app, con estos nombres de primer nivel:

| En `datos.json` | Qué es | Sección |
|---|---|---|
| `formato`, `versionFormato` | `fooddraft-exportacion` y la versión de esta forma (`VERSION_EXPORTACION`: 3 desde el historial de decisiones, con lo planificado de comidas y entrenos; 4 desde que el período va en `cuerpo.periodo`; 5 desde la columna `extras` de `comidas-hechas` y `esfuerzo_sobre_10` en `entrenos`) | — |
| `exportadoEn`, `zonaHorariaDelAparato`, `idioma`, `unidades` | Cuándo (UTC), la zona del aparato **en ese momento** (no la de cada dato), el idioma y las unidades | — |
| `cuenta.autenticacion` | `email`, `proveedor`, `emailVerificado`, `creada`, `ultimoAcceso` (ISO 8601) | 1 |
| `cuenta.ficha` | `users/{uid}` tal cual, o `null` | 2 |
| `cuenta.consentimientos` | Cada firma por el nombre de su documento | 3 |
| `cuenta.avisosPush` | El buzón, o `null` | 4 |
| `datos` | `data-v1` entero, leído del servidor con la migración del motor (sin `_sellos`), **con las comidas de sus meses dentro**: desde R4 · S5b, `comidasCompletadas` son las comidas de los meses (y lo que quede en data-v1) juntas, en el mismo sitio de siempre (data-v1 y sus meses, leídos en la misma transacción). Ojo: `version` dirá 2, pero la forma es la de siempre. `null` si la cuenta no lo tiene | 5 |
| `menus.completo`, `menus.simple` | `{ menu, historial }` de cada uno | 6 |
| `despensa` | `despensa-v1` | 7 |
| `entreno.catalogo` | `entreno-catalogo-v1`, leído del servidor (como `datos`, igual que los meses y el borrador de abajo) con la migración del motor y sin `_sellos` | 8.3 |
| `entreno.sesiones` | Todas las sesiones de todos los meses, más los entrenos terminados en este aparato que no van a llegar a la cuenta (en la cola del motor, apartados o de una versión más nueva), por inicio | 8.2 |
| `entreno.pendientesDeSubir` | Ids de esos entrenos de este aparato que no han llegado a la cuenta (van también en `soloEsteAparato.cambiosSinGuardar`) | 10 |
| `entreno.enCurso` | El entreno a medias (la `sesion` del borrador), o `null`; también `null` si esa sesión ya está en su mes | 8.5 |
| `cuerpo.diario`, `cuerpo.favoritos`, `cuerpo.periodo` | `cuerpo-diario-v1`, `informes-favoritos-v1` y `periodo-v1` (`null` si nunca se ha dado permiso), sin `_sellos` | 9 |
| `soloEsteAparato.periodo` | Los días del período que queden en este aparato sin subir a la cuenta (`regla`, `relaciones`), o `null` | 10 |
| `soloEsteAparato.cambiosSinGuardar` | Cambios de este aparato que no se han podido guardar en la cuenta, tal como se hicieron: `[{ id, operacion, datos, hechoEn (ISO), motivo }]`, del más antiguo al más reciente. `motivo`: el de un cambio apartado por el motor (`rechazada`, `lanza`, `vieja`, `malFormada`), `desconocida` (de una versión más nueva de la app), `parado` (retenido porque el envío se paró por un ritmo anormal) o `copiaVieja` (una copia del entreno de antes de R4 · S3b que no se ha podido pasar a la cola del motor, como una sesión con fecha imposible: `operacion` `terminarSesion` o `ponerBorrador`, `datos` `{ sesion }`, sin `id` ni `hechoEn`). No están en el resto del archivo | 10 |

Las marcas de tiempo de Firestore salen como texto ISO 8601. No van: el índice del entreno (se rehace a partir de
las sesiones), las comodidades del aparato ni los campos técnicos del motor de sincronización (`_sellos`, `_aplicadas`,
`_t`, `_g`, `_e`). Antes de exportar se envía lo pendiente y se espera a que salga (`datos.md`, «Descargar mis datos»).

**Las tablas**, una fila por medida, en dos formatos con los mismos datos (casilla vacía = sin dato; 1 y 0 = sí y
no):
- **`datos.xlsx`**: un libro de Excel con una hoja por tabla (la hoja se llama como el CSV, sin «.csv»), números como
  números y fechas como texto AAAA-MM-DD. Se abre bien en cualquier Excel, LibreOffice o Google Sheets, sea cual sea
  el idioma del ordenador.
- **Un CSV por tabla**, en el formato internacional (RFC 4180), igual en todos los idiomas de la app: separador «,»,
  punto decimal, comillas solo cuando hace falta, BOM y CRLF. Es el formato para los programas; un Excel con Windows
  en español lo abre todo en la columna A (para eso está el `.xlsx`).

| Archivo | Una fila por | Columnas → campo |
|---|---|---|
| `pesadas.csv` | pesada | `fecha`, `peso_kg` (`peso`), `atipica`, `motivo`, `ciclo` (`cerrado` si viene de `historial`, `en_curso` si de `entradas`) |
| `ciclos-peso.csv` | ciclo cerrado | `inicio`, `fin`, `tendencia_pct_semana` (`pctSemana`), `nivel`, `ajuste_kcal_aplicado`, `peso_actualizado` |
| `comidas-hechas.csv` | comida marcada | `fecha`, `comida` (el `mealType`), `hecha`, `kcal`, `prot_g`, `grasa_g`, `carb_g` (`macros`), `con_cambios` (1 también si solo hubo algo de más; vacío si no se hizo), `id_menu` (`slotId`), `respuesta` (`no_comi`, `otra_cosa` o vacío si se hizo), `semana_menu` (`semana`), `dia_menu` (`dia`), `kcal_prevista`, `prot_prevista_g`, `grasa_prevista_g`, `carb_prevista_g` (`planificado`), `extras` (lo de más, en una casilla: «Plátano 120 g + Pan 30 g»; un alimento que ya no está en el catálogo, con su id. Sus kcal ya están en `kcal`) |
| `entrenos.csv` | sesión | `sesion_id`, `inicio_local`, `fin_local`, `inicio_utc`, `fin_utc`, `duracion_seg` (sin pausas), `nombre`, `rutina_id`, `esfuerzo`, `gimnasio`, `origen`, `lote`, `nota`, `zona` (vacío = no se sabe), `con_plan` (1 = de una rutina; 0 = libre; vacío = no se sabe), `esfuerzo_sobre_10` (`esfuerzoDe`: del 1 al 10, los de antes al doble; `esfuerzo` solo lo llevan los de antes, del 1 al 5) |
| `series.csv` | serie hecha | `sesion_id`, `inicio_local`, `orden_ejercicio`, `ejercicio_id`, `ejercicio` (nombre en el idioma de la app), `tipo_ejercicio`, `pareja`, `serie`, `tipo_serie`, `kg`, `reps`, `reps_izq`, `reps_der`, `segundos`, `km`, `rir`, `sustituye_a`, `superserie`, `nota_ejercicio`, `prevista` (1 = estaba en el plan; 0 = se añadió o el entreno era libre; vacío = no se sabe) |
| `series-previstas.csv` | serie del `plan` (8.2) | De la rutina: `sesion_id`, `inicio_local`, `rutina`, `orden_ejercicio`, `ejercicio_id`, `ejercicio`, `tipo_ejercicio`, `superserie`, `descanso_seg`, `nota_rutina`, `serie`, `tipo_serie`, `kg`, `reps`, `segundos`, `km`. Lo que la app dejó en la casilla (vacío = nada): `precargado`, `kg_escrito`, `reps_escrito`, `reps_izq_escrito`, `reps_der_escrito`, `segundos_escrito`, `km_escrito`. Lo que se hizo: `hecha`, `unida_por` (`id` = consta que es esa; `orden` = el ejercicio se quitó y se volvió a añadir), `ejercicio_id_hecho` (otro si se sustituyó), `orden_ejercicio_hecho` y `serie_hecha` (su fila en `series.csv`), `tipo_serie_hecha`, `kg_hecho`, `reps_hecho`, `segundos_hecho`, `km_hecho` |
| `sueno-pasos.csv` | día con algo | `fecha`, `sueno_horas`, `sueno_calidad`, `pasos`, `sueno_posible_recorte` (1 = noche de 3 u 11 h de antes, que pudo ser un recorte; 0 = horas de verdad; vacío = sin noche) |
| `periodo.csv` | día apuntado, en la cuenta o solo en este aparato (sin repetir) | `fecha`, `dato` (`regla` o `relaciones`) |
| `decisiones.csv` | valor que empezó un día (5.7) | `dato` (los objetivos, en cuatro: `objetivos_kcal`, `objetivos_prot_g`, `objetivos_grasa_g`, `objetivos_carb_g`), `desde` (vacío = no se sabe desde cuándo), `valor` (vacío = sin poner; las listas y los objetos, en JSON) |
| `alimentos.csv` | alimento del catálogo | `id`, `nombre`, `categoria`, `kcal_100g`, `prot_100g`, `grasa_100g`, `carb_100g`, `grasa_saturada_100g`, `azucares_100g`, `fibra_100g`, `sal_100g`, `fuente` |

Las horas locales de los entrenos salen en su `zona`: el de las 19:00 de un viaje sale a las 19:00 aunque se descargue de vuelta en casa. Los
que no la llevan (hueco H2), en la del aparato que exporta; igual si el navegador no conoce la zona (una nueva, en un navegador viejo). Cada entreno lleva también su hora en
UTC, que es la que se guarda.

La cifra «14 de 16» del detalle de un entreno sale de `series-previstas.csv`, sin el calentamiento: 16 son las filas con `tipo_serie` distinto
de `calentamiento`; 14, las de ellas con `hecha` = 1 y `tipo_serie_hecha` también distinto.
