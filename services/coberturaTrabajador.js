import apiJava from './apiJava';

const propia = '/api/cobertura-trabajadores/mi-ubicacion';
const serviciosPropios = '/api/cobertura-trabajadores/mis-servicios';

export const leerUbicacionBase = async () => (await apiJava.get(propia)).data;
export const leerCoberturaServicio = async (id) => (await apiJava.get(serviciosPropios + '/' + id)).data;
export const leerCoberturasPropias = async () => (await apiJava.get(serviciosPropios)).data;
export const guardarCoberturaServicio = async (id, cobertura) =>
  (await apiJava.put(serviciosPropios + '/' + id, cobertura)).data;
export const eliminarCoberturaServicio = (id) => apiJava.delete(serviciosPropios + '/' + id);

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
