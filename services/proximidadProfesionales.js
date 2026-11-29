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

export async function recomendarPorProximidad(filtros, zonas, ubicacion, vigente, buscandoAlternativas) {
  const servicios = await listarServiciosRecomendables(filtros, vigente);
  const zonaDirecta = ubicacion.direccion && compararZonasUbicacion(ubicacion.direccion, zonas).zona;
  const cobertura = await evaluarCobertura(servicios, ubicacion.coordenadas,
    zonaDirecta ? [Number(zonaDirecta.id)] : [], vigente);
  if (!vigente()) return { lista: [], sinReferencia: false };
  const directos = servicios.filter(({ id }) => cobertura.get(Number(id))?.coberturaDirecta);
  const esDirecta = directos.length > 0;
  if (!esDirecta && servicios.length && vigente()) buscandoAlternativas();
  const candidatos = esDirecta ? directos : servicios.filter(({ id }) => cobertura.has(Number(id)));

  const ids = new Set(candidatos.filter(({ id }) => !cobertura.get(Number(id)).origenDistancia)
    .flatMap(zonasServicio));
  const cubiertas = zonas.filter(({ id }) => ids.has(String(id)));
  const distancias = new Map();
  for (let inicio = 0; inicio < cubiertas.length && vigente(); inicio += 2) {
    await Promise.all(cubiertas.slice(inicio, inicio + 2).map(async (zona) => {
      const punto = await referencia(zona);
      if (punto && vigente()) {
        distancias.set(String(zona.id), {
          distanciaKm: haversine(ubicacion.coordenadas, punto),
          zonaReferencia: zonaCoberturaService.obtenerNombreZona(zona),
          origenDistancia: 'REFERENCIA_ZONA',
        });
      }
    }));
  }
  if (!vigente()) return { lista: [], sinReferencia: false };

  let sinReferencia = false;
  const evaluados = candidatos.flatMap((servicio) => {
    const dato = cobertura.get(Number(servicio.id));
    const cercanas = zonasServicio(servicio).map((id) => distancias.get(id)).filter(Boolean);
    const cercana = cercanas.reduce((mejor, actual) =>
      !mejor || actual.distanciaKm < mejor.distanciaKm ? actual : mejor, null);
    if (!esDirecta && !dato.alternativaCercana && !cercana) {
      sinReferencia = true;
      return [];
    }
    if (!esDirecta && !dato.alternativaCercana && radio(cercana.distanciaKm) === Infinity) return [];
    return [{ ...servicio, ...dato, ...(!dato.origenDistancia && cercana ? cercana : {}) }];
  });
  const comparar = (a, b) => {
    const radioA = radio(a.distanciaKm ?? Infinity);
    const radioB = radio(b.distanciaKm ?? Infinity);
    if (radioA !== radioB) return radioA < radioB ? -1 : 1;
    // Se desempata con reputación dentro del mismo kilómetro aproximado.
    return (Math.round(a.distanciaKm ?? Infinity) - Math.round(b.distanciaKm ?? Infinity)) || 0;
  };
  const compararServicio = (a, b) => (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity) || 0;
  return {
    lista: await ordenarProfesionales(evaluados, filtros.economico, vigente, comparar, compararServicio),
    sinReferencia,
  };
}
