// ---------- ui/ajustes/que-hay.js ----------
// Qué ajustes, de los que no están siempre, hay ahora mismo: es el `hay` de `indiceEn` (ui/ajustes/indice.js). Lo preguntan los dos buscadores que los
// encuentran, el de Ajustes y el de apps (ui/inicio/panel-buscar.jsx), para no ofrecer lo que no está. `periodo`: el de `useCuerpo`.
import { avisoDeEsteAparato } from "./notificaciones.jsx";
import { hayPeriodoQueRetirar } from "./periodo.jsx";

export const ajustesQueHay = (perfil, periodo) => ({ avisosSinLlegar: !!avisoDeEsteAparato(perfil), periodo: hayPeriodoQueRetirar(periodo), perfil: !!perfil });
