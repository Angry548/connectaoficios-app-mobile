import * as Location from 'expo-location';

const normalizar = (valor) => String(valor ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim()
  .replace(/^(?:departamento|municipio|distrito|ciudad) de /, '');

const equivalencias = {
  'nueva san salvador': 'santa tecla',
  'centro historico de san salvador': 'centro historico',
};
const clave = (valor) => {
  const nombre = normalizar(valor);
  return equivalencias[nombre] ?? nombre;
};
const departamentos = new Set([
  'ahuachapan', 'cabanas', 'chalatenango', 'cuscatlan', 'la libertad', 'la paz',
  'la union', 'morazan', 'san miguel', 'san salvador', 'san vicente', 'santa ana',
  'sonsonate', 'usulutan',
]);

function fallo(estado, mensaje) {
  return Object.assign(new Error(mensaje), { estado });
}

function conTiempo(promesa, ms, mensaje) {
  let timer;
  return Promise.race([
    promesa,
    new Promise((_, reject) => { timer = setTimeout(() => reject(fallo('tiempo', mensaje)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

export async function obtenerUbicacionBusqueda(vigente, permitirSoloCoordenadas = false) {
  let permiso;
  try {
    permiso = await conTiempo(Location.getForegroundPermissionsAsync(), 5000, 'No se pudo comprobar el permiso de ubicación a tiempo.');
    if (!vigente()) return null;
    if (permiso.status === 'undetermined' && permiso.canAskAgain) {
      console.info('[Buscar con foto] permisos: solicitando acceso en primer plano');
      permiso = await conTiempo(Location.requestForegroundPermissionsAsync(), 45000, 'No se confirmó el permiso de ubicación a tiempo.');
    }
  } catch (error) {
    throw fallo('permisos-error', error.estado === 'tiempo' ? error.message : 'No se pudo consultar el permiso de ubicación.');
  }
  if (!vigente()) return null;
  if (!permiso.granted) {
    throw fallo('permiso-denegado', 'Permiso de ubicación denegado. Habilítalo en Ajustes o elige una zona manualmente.');
  }
  console.info('[Buscar con foto] permisos: acceso concedido');
  let posicion;
  try {
    const activo = await conTiempo(Location.hasServicesEnabledAsync(), 5000, 'No se pudo comprobar el GPS a tiempo.');
    if (!vigente()) return null;
    if (!activo) throw fallo('gps-desactivado', 'GPS desactivado. Actívalo o elige una zona manualmente.');
    console.info('[Buscar con foto] GPS: obteniendo posición');
    posicion = await conTiempo(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false }),
      15000,
      'La ubicación tardó demasiado.',
    );
    if (!Number.isFinite(posicion?.coords?.latitude) || !Number.isFinite(posicion?.coords?.longitude)) {
      throw new Error('La posición del dispositivo no es válida.');
    }
  } catch (error) {
    if (error.estado === 'gps-desactivado') throw error;
    throw fallo('gps-error', error.estado === 'tiempo' ? error.message : 'No se pudo obtener la ubicación actual.');
  }
  if (!vigente()) return null;
  const coordenadas = { latitude: posicion.coords.latitude, longitude: posicion.coords.longitude };
  let direccion;
  try {
    console.info('[Buscar con foto] GPS: posición obtenida; iniciando geocodificación');
    [direccion] = await conTiempo(Location.reverseGeocodeAsync({
      latitude: posicion.coords.latitude,
      longitude: posicion.coords.longitude,
    }), 10000, 'La búsqueda de la dirección tardó demasiado.');
  } catch (error) {
    if (permitirSoloCoordenadas) return vigente() ? { direccion: null, coordenadas } : null;
    throw fallo('geocodificacion-error', error.estado === 'tiempo'
      ? error.message : 'No se pudo identificar la localidad. Elige una zona manualmente.');
  }
  if (!vigente()) return null;
  if (!direccion || ![direccion.region, direccion.subregion, direccion.city, direccion.district].some(Boolean)) {
    if (permitirSoloCoordenadas) return { direccion: null, coordenadas };
    throw fallo('geocodificacion-sin-datos', 'No se identificó una localidad o municipio. Elige una zona manualmente.');
  }
  console.info('[Buscar con foto] geocodificación: datos administrativos recibidos');
  const { isoCountryCode, country, region, subregion, city, district } = direccion;
  const administrativa = { isoCountryCode, country, region, subregion, city, district };
  return permitirSoloCoordenadas ? { direccion: administrativa, coordenadas } : administrativa;
}

export async function obtenerReferenciaZona(zona, exigirLocalidad = false) {
  const partes = [zona.localidad, zona.municipio, zona.departamento, 'El Salvador']
    .filter((valor, indice, lista) => valor && lista.findIndex((otra) => clave(otra) === clave(valor)) === indice);
  if (!clave(zona.departamento) || !clave(zona.municipio)) return null;
  const ubicaciones = await conTiempo(Location.geocodeAsync(partes.join(', ')), 5000,
    'La geocodificación de la zona tardó demasiado.');
  const unicas = ubicaciones.filter((item, indice) =>
    ubicaciones.findIndex((otro) => otro.latitude === item.latitude && otro.longitude === item.longitude) === indice);
  if (unicas.length !== 1) return null;
  const { latitude, longitude } = unicas[0];
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const [direccion] = await conTiempo(Location.reverseGeocodeAsync({ latitude, longitude }), 5000,
    'La comprobación de la zona tardó demasiado.');
  // El geocodificador puede devolver un municipio homónimo o un centro aproximado.
  if (!direccion || !compararZonasUbicacion(direccion, [zona]).zona) return null;
  if (exigirLocalidad && clave(zona.localidad) && clave(zona.localidad) !== clave(zona.municipio) &&
      ![direccion.district, direccion.city].map(clave).includes(clave(zona.localidad))) return null;
  return { latitude, longitude };
}

export async function obtenerDireccionCobertura(punto) {
  const [direccion] = await conTiempo(Location.reverseGeocodeAsync(punto), 5000,
    'La consulta de localidad tardó demasiado.');
  return direccion ?? null;
}

export async function describirCoordenadas(punto) {
  const direccion = await obtenerDireccionCobertura(punto);
  return direccion ? describirUbicacion(direccion) : '';
}

export async function buscarReferenciasCobertura(texto) {
  const resultados = await conTiempo(Location.geocodeAsync(texto + ', El Salvador'), 7000,
    'El geocodificador tardó demasiado.');
  const seleccion = new Map();
  for (const { latitude, longitude } of resultados) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    seleccion.set(latitude.toFixed(5) + ',' + longitude.toFixed(5), { latitude, longitude });
    if (seleccion.size === 3) break;
  }
  const ubicaciones = [];
  for (const punto of seleccion.values()) {
    const [direccion] = await conTiempo(Location.reverseGeocodeAsync(punto), 5000,
      'No se pudo comprobar la localidad a tiempo.');
    if (direccion?.isoCountryCode?.toUpperCase() !== 'SV' && clave(direccion?.country) !== 'el salvador') continue;
    const localidad = describirUbicacion(direccion);
    if (localidad) ubicaciones.push({ punto, localidad });
  }
  return ubicaciones;
}

export function describirUbicacion({ district, city, subregion, region }) {
  const nombres = [district, city || subregion, region].filter(Boolean);
  return nombres.filter((nombre, i) => nombres.findIndex((otro) => clave(otro) === clave(nombre)) === i).join(', ');
}

export function compararZonasUbicacion(ubicacion, zonas) {
  const { isoCountryCode, country, region, subregion, city, district } = ubicacion;
  if ((isoCountryCode && isoCountryCode.toUpperCase() !== 'SV') ||
      (!isoCountryCode && country && clave(country) !== 'el salvador')) {
    return { zona: null, candidatas: [] };
  }
  const departamento = [region, subregion].map(clave).find((nombre) => departamentos.has(nombre));
  const municipios = new Set([city, district].map(clave).filter(Boolean));
  if (clave(subregion) && clave(subregion) !== departamento) municipios.add(clave(subregion));
  const localidades = new Set([district, city].map(clave).filter(Boolean));
  const compatibles = zonas.filter((zona) => !departamento || clave(zona.departamento) === departamento);
  const porMunicipio = compatibles.filter((zona) => municipios.has(clave(zona.municipio)));
  const porDistrito = porMunicipio.filter((zona) => clave(district) && clave(zona.localidad) === clave(district));
  const exactas = porDistrito.length ? porDistrito
    : porMunicipio.filter((zona) => localidades.has(clave(zona.localidad)));
  if (exactas.length) {
    const municipioYLocalidad = clave(city) && clave(district) && clave(city) !== clave(district);
    const fiable = departamento || (isoCountryCode?.toUpperCase() === 'SV' && municipioYLocalidad &&
      clave(exactas[0].municipio) === clave(city) && clave(exactas[0].localidad) === clave(district));
    return { zona: exactas.length === 1 && fiable ? exactas[0] : null, candidatas: exactas };
  }
  const generales = porMunicipio.filter((zona) => !clave(zona.localidad));
  if (generales.length === 1 && porMunicipio.length === 1 && departamento) {
    return { zona: generales[0], candidatas: generales };
  }
  return { zona: null, candidatas: porMunicipio };
}
