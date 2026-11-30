import apiJava from './apiJava';

const propia = '/api/cobertura-trabajadores/mi-ubicacion';
const serviciosPropios = '/api/cobertura-trabajadores/mis-servicios';

export const leerUbicacionBase = async () => (await apiJava.get(propia)).data;
export const guardarUbicacionBase = async (ubicacion, zonaPrincipalId, localidad) => {
  const datos = { ...ubicacion, localidad,
    ...(zonaPrincipalId === undefined ? {} : { zonaPrincipalId, sincronizarZonaPrincipal: true }) };
  return (await apiJava.put(propia, datos)).data;
};
export const leerCoberturaServicio = async (id) => (await apiJava.get(serviciosPropios + '/' + id)).data;
export const leerCoberturasPropias = async () => (await apiJava.get(serviciosPropios)).data;
export const guardarCoberturaServicio = async (id, cobertura) =>
  (await apiJava.put(serviciosPropios + '/' + id, cobertura)).data;
export const eliminarCoberturaServicio = (id) => apiJava.delete(serviciosPropios + '/' + id);

export const puntoDeCobertura = (datos) => {
  const { latitud, longitud, radioKm } = datos?.ubicacion ?? {};
  return Number.isFinite(latitud) && Math.abs(latitud) <= 90 &&
    Number.isFinite(longitud) && Math.abs(longitud) <= 180 &&
    Number.isInteger(radioKm) && radioKm >= 5 && radioKm <= 50
    ? { latitude: latitud, longitude: longitud } : null;
};

export async function evaluarCobertura(servicios, punto, zonaIds, vigente) {
  const ids = [...new Set(servicios.map(({ id }) => Number(id)))];
  const resultados = new Map();
  for (let inicio = 0; inicio < ids.length && vigente(); inicio += 200) {
    const { data } = await apiJava.post('/api/cobertura-trabajadores/evaluar', {
      latitud: punto.latitude, longitud: punto.longitude,
      servicioIds: ids.slice(inicio, inicio + 200), zonaIds,
    });
    for (const resultado of data) resultados.set(Number(resultado.servicioId), resultado);
  }
  return resultados;
}
