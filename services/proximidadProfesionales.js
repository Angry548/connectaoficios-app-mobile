import { listarServiciosRecomendables, ordenarProfesionales } from './busquedaFoto';
import { compararZonasUbicacion, obtenerReferenciaZona } from './ubicacionBusquedaFoto';
import { zonaCoberturaService } from './zonaCoberturaService';
import { evaluarCobertura } from './coberturaTrabajador';

const RADIOS_KM = [5, 10, 25, 50];
const referencias = new Map();
const REFS_MAX = 256;
const TTL_REFERENCIA = 24 * 60 * 60_000;
const TTL_SIN_REFERENCIA = 2 * 60_000;

function referencia(zona) {
  const clave = JSON.stringify([zona.departamento, zona.municipio, zona.localidad]);
  const guardada = referencias.get(clave);
  if (guardada && guardada.hasta > Date.now()) return guardada.resultado;
  if (referencias.size >= REFS_MAX) referencias.delete(referencias.keys().next().value);
  const entrada = { hasta: Date.now() + TTL_REFERENCIA };
  entrada.resultado = obtenerReferenciaZona(zona).catch(() => null).then((punto) => {
    entrada.hasta = Date.now() + (punto ? TTL_REFERENCIA : TTL_SIN_REFERENCIA);
    return punto;
  });
  referencias.set(clave, entrada);
  return entrada.resultado;
}

function haversine(origen, destino) {
  const rad = (grados) => grados * Math.PI / 180;
  const lat = rad(destino.latitude - origen.latitude);
  const lon = rad(destino.longitude - origen.longitude);
  const a = Math.sin(lat / 2) ** 2
    + Math.cos(rad(origen.latitude)) * Math.cos(rad(destino.latitude)) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

const zonasServicio = (servicio) => Array.isArray(servicio.zonasCoberturaIds)
  ? servicio.zonasCoberturaIds.map(String) : [];
const radio = (distancia) => RADIOS_KM.find((limite) => distancia <= limite) ?? Infinity;

export async function recomendarPorProximidad(filtros, zonas, ubicacion, vigente, alcance = 'automatico') {
  const servicios = await listarServiciosRecomendables(filtros, vigente);
  if (!vigente()) return { lista: [], sinReferencia: false };
  const zonaDirecta = ubicacion.zona ?? (ubicacion.direccion && compararZonasUbicacion(ubicacion.direccion, zonas).zona);
  const puntoCliente = ubicacion.coordenadas;
  const cobertura = puntoCliente ? await evaluarCobertura(servicios, puntoCliente,
    zonaDirecta ? [Number(zonaDirecta.id)] : [], vigente) : null;
  if (!vigente()) return { lista: [], sinReferencia: false };

  const candidatos = servicios.flatMap((servicio) => {
    if (cobertura) {
      const dato = cobertura.get(Number(servicio.id));
      return dato ? [{ ...servicio, ...dato }] : [];
    }
    const porZona = Boolean(zonaDirecta && zonasServicio(servicio).includes(String(zonaDirecta.id)));
    return [{ ...servicio, coberturaDirecta: porZona, porZona }];
  });
  const relevantes = alcance === 'directos' ? candidatos.filter((item) => item.coberturaDirecta) : candidatos;
  const ids = new Set(relevantes.filter((item) => !item.origenDistancia).flatMap(zonasServicio));
  const distancias = new Map();
  if (puntoCliente) {
    const cubiertas = zonas.filter(({ id }) => ids.has(String(id)));
    for (let inicio = 0; inicio < cubiertas.length && vigente(); inicio += 2) {
      await Promise.all(cubiertas.slice(inicio, inicio + 2).map(async (zona) => {
        const punto = await referencia(zona);
        if (punto && vigente()) distancias.set(String(zona.id), {
          distanciaKm: haversine(puntoCliente, punto),
          zonaReferencia: zonaCoberturaService.obtenerNombreZona(zona),
          origenDistancia: 'REFERENCIA_ZONA',
        });
      }));
    }
  }
  if (!vigente()) return { lista: [], sinReferencia: false };

  let sinReferencia = false;
  const evaluados = relevantes.flatMap((servicio) => {
    const cercana = zonasServicio(servicio).reduce((mejor, id) => {
      const dato = distancias.get(id);
      return dato && (!mejor || dato.distanciaKm < mejor.distanciaKm) ? dato : mejor;
    }, null);
    const evaluado = { ...servicio, ...(!servicio.origenDistancia && cercana ? cercana : {}) };
    if (!servicio.coberturaDirecta) {
      if (!Number.isFinite(evaluado.distanciaKm)) sinReferencia = true;
      if (alcance !== 'externos' && !servicio.alternativaCercana &&
          radio(evaluado.distanciaKm ?? Infinity) === Infinity) return [];
    }
    return [evaluado];
  });
  const comparar = (a, b) => Number(b.coberturaDirecta) - Number(a.coberturaDirecta)
    || (Math.round(a.distanciaKm ?? Infinity) - Math.round(b.distanciaKm ?? Infinity)) || 0;
  return {
    lista: await ordenarProfesionales(evaluados, filtros.economico, vigente, comparar),
    sinReferencia,
  };
}
