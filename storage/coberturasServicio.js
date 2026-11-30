import AsyncStorage from '@react-native-async-storage/async-storage';

const escrituras = new Map();
function clave(usuarioId) {
  const id = String(usuarioId ?? '').trim();
  if (!/^\d+$/.test(id) || Number(id) <= 0) throw new Error('No hay una cuenta autenticada.');
  return 'coberturas-servicio:v1:' + id;
}

async function leer(claveLocal) {
  const texto = await AsyncStorage.getItem(claveLocal);
  if (texto === null) return { ultima: null, plantillas: [] };
  const datos = JSON.parse(texto);
  if (!Array.isArray(datos?.plantillas) ||
      datos.plantillas.some((item) => typeof item?.id !== 'string' || typeof item?.nombre !== 'string')) {
    throw new Error('Formato de coberturas inválido.');
  }
  return datos;
}

export async function leerCoberturasLocales(usuarioId) {
  const key = clave(usuarioId);
  await escrituras.get(key)?.catch(() => {});
  return leer(key);
}

export async function actualizarCoberturasLocales(usuarioId, actualizar) {
  const key = clave(usuarioId);
  const anterior = escrituras.get(key);
  const escritura = (async () => {
    await anterior?.catch(() => {});
    const datos = actualizar(await leer(key));
    await AsyncStorage.setItem(key, JSON.stringify(datos));
    return datos;
  })();
  escrituras.set(key, escritura);
  try { return await escritura; }
  finally { if (escrituras.get(key) === escritura) escrituras.delete(key); }
}
