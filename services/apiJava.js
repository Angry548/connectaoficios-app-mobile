import { prepararError } from './mensajesError';
import axios from 'axios';
import { API_CONFIG } from '../config/apiConfig';
import { secureStorage } from '../storage/secureStorage';
import { manejar401 } from './renovacionSesion';

const apiJava = axios.create({
  baseURL: API_CONFIG.JAVA_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiJava.interceptors.request.use(
  async (config) => {
    const token = await secureStorage.obtenerToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(prepararError(error));
  }
);

apiJava.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => manejar401(apiJava, error)
);

export default apiJava;