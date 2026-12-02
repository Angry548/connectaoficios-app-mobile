import metadata from '../assets/ai/metadata.json';
import { listadosPaginados } from './listadosPaginados';
import { normalizarPagina } from './paginacion';
import { reputacionService } from './reputacionService';
import { servicioService } from './servicioService';

export const UMBRAL_CONFIANZA_FOTO = 0.50;
export const PROFESIONALES_POR_PAGINA = 5;

const normalizar = (texto) => String(texto ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^test_local_/i, '')
  .replace(/[^a-z0-9]/g, '');

const equivalencias = {
  fontaneria: 'plomeria',
  fontanero: 'plomeria',
  fontanera: 'plomeria',
  plomero: 'plomeria',
  plomera: 'plomeria',
  electricista: 'electricidad',
  instalacioneselectricas: 'electricidad',
  carpintero: 'carpinteria',
  carpintera: 'carpinteria',
  reparaciondemuebles: 'carpinteria',
  albanil: 'albanileria',
  mamposteria: 'albanileria',
  trabajosdemamposteria: 'albanileria',
};
const claveCategoria = (nombre) => {
  const clave = normalizar(nombre);
  return equivalencias[clave] ?? clave;
};

export function identificarSugerencia(predicciones, categorias = []) {
  const prediccion = predicciones
    .filter(({ className, probability }) => metadata.labels.includes(className) &&
      Number.isFinite(probability) && probability >= 0 && probability <= 1)
    .sort((a, b) => b.probability - a.probability)[0];
  if (!prediccion) throw new Error('El modelo no devolvió una clasificación válida.');
  const clave = claveCategoria(prediccion.className);
  const categoria = clave === 'noreconocido' ? null : categorias.find(
    ({ nombre }) => claveCategoria(nombre) === clave,
  );
  return { ...prediccion, categoria };
}

async function todasLasPaginas(cargar, vigente) {
  const elementos = [];
  let pagina = 0;
  let totalPaginas;
  do {
    const resultado = normalizarPagina(await cargar(pagina), pagina);
    if (!vigente()) return [];
    elementos.push(...resultado.contenido);
    totalPaginas = resultado.totalPaginas;
    pagina++;
  } while (pagina < totalPaginas);
  return elementos;
}

export async function cargarCatalogosFoto(vigente) {
  const [categorias, zonas] = await Promise.all([
    todasLasPaginas(listadosPaginados.categorias, vigente),
    todasLasPaginas((pagina) => listadosPaginados.zonas(pagina), vigente),
  ]);
  return {
    categorias: categorias.filter(({ activo }) => activo !== false),
    zonas: zonas.filter(({ activo }) => activo !== false),
  };
}

export function listarServiciosRecomendables({ categoria, zona, diaSemana, tarifaMaxima }, vigente) {
  return todasLasPaginas((page) => servicioService.listar({
    categoriaId: categoria.id, zonaId: zona?.id, diaSemana, tarifaMaxima, estado: 'ACTIVO', page,
  }), vigente);
}

export async function recomendarProfesionales(filtros, vigente) {
  const servicios = await listarServiciosRecomendables(filtros, vigente);
  return ordenarProfesionales(servicios, filtros.economico, vigente);
}

export async function ordenarProfesionales(servicios, economico, vigente, compararCobertura = () => 0,
  compararServicio = compararCobertura) {
  const compararTarifa = (a, b) => economico ? Number(a.tarifaMinima) - Number(b.tarifaMinima) : 0;
  const porPerfil = new Map();
  for (const servicio of servicios) {
    const id = Number(servicio.perfilTrabajadorId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const anterior = porPerfil.get(id);
    if (!anterior || (compararServicio(servicio, anterior) || compararTarifa(servicio, anterior)) < 0) {
      porPerfil.set(id, servicio);
    }
  }
  const candidatos = [...porPerfil.values()];
  const resultados = [];
  // Se consulta una reputación por profesional y se limita la concurrencia.
  for (let inicio = 0; inicio < candidatos.length && vigente(); inicio += 8) {
    const grupo = await Promise.all(candidatos.slice(inicio, inicio + 8).map(async (servicio) => {
      if (servicio.reputacion !== undefined) return servicio;
      const reputacion = await reputacionService.obtenerPorPerfilTrabajador(servicio.perfilTrabajadorId)
        .catch((error) => {
          if (error.response?.status === 404) return null;
          throw error;
        });
      return { ...servicio, reputacion };
    }));
    resultados.push(...grupo);
  }
  return resultados.sort((a, b) =>
    compararCobertura(a, b) || compararTarifa(a, b) ||
    (b.reputacion?.promedioCalificacion ?? 0) - (a.reputacion?.promedioCalificacion ?? 0) ||
    (b.reputacion?.totalResenas ?? 0) - (a.reputacion?.totalResenas ?? 0) ||
    Number(a.id) - Number(b.id));
}
