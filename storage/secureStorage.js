import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'userToken';
const REFRESH_TOKEN_KEY = 'refreshToken';
const IDENTITY_KEY = 'confirmedAccountIdentity';

export const secureStorage = {
  guardarIdentidadConfirmada: async (identidad) => {
    await SecureStore.setItemAsync(IDENTITY_KEY, JSON.stringify(identidad));
  },

  obtenerIdentidadConfirmada: async () => {
    const valor = await SecureStore.getItemAsync(IDENTITY_KEY);
    try { return valor ? JSON.parse(valor) : null; } catch { return null; }
  },

  guardarToken: async (token) => {
    if (!token) {
      return;
    }

    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.deleteItemAsync(IDENTITY_KEY);
  },

  obtenerToken: async () => {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  },

  eliminarToken: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(IDENTITY_KEY);
  },

  guardarRefreshToken: async (token) => SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token),
  obtenerRefreshToken: async () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  eliminarRefreshToken: async () => SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  guardarSesion: async ({ token, refreshToken }, conservarIdentidad = false) => {
    try {
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      if (!conservarIdentidad) await SecureStore.deleteItemAsync(IDENTITY_KEY);
    } catch (error) {
      await Promise.allSettled([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY), SecureStore.deleteItemAsync(IDENTITY_KEY)]);
      throw error;
    }
  },
  eliminarSesion: async () => {
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY), SecureStore.deleteItemAsync(IDENTITY_KEY)]);
  },

  existeToken: async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    return Boolean(token);
  },
};
