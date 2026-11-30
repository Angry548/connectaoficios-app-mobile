import axios from 'axios';
import { API_CONFIG } from '../config/apiConfig';
import { secureStorage } from '../storage/secureStorage';
import { authEvents } from './authEvents';
import { authService } from './authService';

// Cliente aislado: sus respuestas no pasan por los interceptores de autenticacion.
const clienteSesion = axios.create({ baseURL: API_CONFIG.DOTNET_URL, timeout: API_CONFIG.TIMEOUT, headers: { 'Content-Type': 'application/json' } });
let renovacion = null;
let generacion = 0;

export const invalidarRenovaciones = () => { generacion += 1; renovacion = null; };
const errorSesion = () => { const error = new Error('La sesion ya no es valida.'); error.sesionInvalida = true; return error; };
export const esRechazoSesion = error => error?.sesionInvalida || [400, 401, 403].includes(error?.response?.status);

export const expirarSesion = async () => {
  invalidarRenovaciones();
  await secureStorage.eliminarSesion();
  authEvents.notificarSesionExpirada();
};

export const renovarSesionCompartida = () => {
  if (renovacion) return renovacion;
  const version = generacion;
  const proceso = (async () => {
    try {
      const refreshToken = await secureStorage.obtenerRefreshToken();
      if (!refreshToken) throw errorSesion();
      const { data } = await clienteSesion.post('/api/users/refresh', { refreshToken });
      if (!data?.token || typeof data.refreshToken !== 'string' || !data.refreshToken.trim()) throw errorSesion();
      let usuario;
      try { usuario = authService.validarSesionRenovada(data.token); } catch { throw errorSesion(); }
      if (version !== generacion) throw errorSesion();
      await secureStorage.guardarSesion({ token: data.token, refreshToken: data.refreshToken }, true);
      if (version !== generacion) { await secureStorage.eliminarSesion(); throw errorSesion(); }
      return { token: data.token, refreshToken: data.refreshToken, usuario };
    } catch (error) {
      if (version === generacion && esRechazoSesion(error)) await expirarSesion();
      throw error;
    }
  })();
  renovacion = proceso;
  proceso.finally(() => { if (renovacion === proceso) renovacion = null; }).catch(() => {});
  return proceso;
};

export const cerrarSesionRemota = async () => {
  const refreshToken = await secureStorage.obtenerRefreshToken();
  if (refreshToken) await clienteSesion.post('/api/users/logout', { refreshToken });
};

export const manejar401 = async (cliente, error) => {
  const config = error.config;
  if (error.response?.status !== 401 || !config || config.skipAuthRefresh) throw error;
  if (config._retry) { await expirarSesion(); throw error; }
  config._retry = true;
  const anterior = config.headers?.Authorization;
  const actual = await secureStorage.obtenerToken();
  if (!actual || anterior === `Bearer ${actual}`) await renovarSesionCompartida();
  const nuevo = await secureStorage.obtenerToken();
  if (!nuevo) throw errorSesion();
  config.headers = config.headers || {};
  config.headers.Authorization = `Bearer ${nuevo}`;
  return cliente(config);
};
