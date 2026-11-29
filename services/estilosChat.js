import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIJO = 'chat-theme:';
const GLOBAL = `${PREFIJO}all`;

export async function guardarEstiloChat(id, color, todos = false) {
  if (todos) {
    const claves = await AsyncStorage.getAllKeys();
    const particulares = claves.filter(clave => clave.startsWith(PREFIJO) && clave !== GLOBAL);
    await AsyncStorage.setItem(GLOBAL, color);
    if (particulares.length) await AsyncStorage.multiRemove(particulares);
  } else {
    if (!id) throw new Error('Conversación no disponible');
    await AsyncStorage.setItem(`${PREFIJO}${id}`, color);
  }
}
