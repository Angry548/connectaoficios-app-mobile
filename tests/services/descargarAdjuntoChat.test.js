jest.mock('../../services/renovacionSesion', () => ({ renovarSesionCompartida: jest.fn(), expirarSesion: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  getInfoAsync: jest.fn().mockResolvedValue({ exists: false }),
  downloadAsync: jest.fn(),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../storage/secureStorage', () => ({ secureStorage: { obtenerToken: jest.fn().mockResolvedValue('jwt-test-no-log') } }));
jest.mock('../../config/apiConfig', () => ({ API_CONFIG: { JAVA_URL: 'https://api.test' } }));

import * as FileSystem from 'expo-file-system/legacy';
import { descargarAdjuntoChat, limpiarDescargasEnMemoria } from '../../services/descargarAdjuntoChat';

beforeEach(() => { jest.clearAllMocks(); limpiarDescargasEnMemoria(); FileSystem.getInfoAsync.mockResolvedValue({ exists: false }); });

test('descarga con Bearer en header y entrega una URI local sin filtrar el token a la URL', async () => {
  FileSystem.downloadAsync.mockImplementation(async (url, uri, options) => {
    expect(url).toBe('https://api.test/api/adjuntos/22/contenido');
    expect(url).not.toContain('jwt-test-no-log');
    expect(options.headers.Authorization).toBe('Bearer jwt-test-no-log');
    return { status: 200, uri };
  });
  FileSystem.getInfoAsync.mockResolvedValueOnce({ exists: false }).mockResolvedValueOnce({ exists: true, size: 120 });
  await expect(descargarAdjuntoChat({ id: 22, mimeType: 'image/png' })).resolves.toMatch(/^file:\/\/\/cache\/chat-media-/);
});

test('rechaza MIME no permitido y respuesta HTTP fallida sin presentar URL externa', async () => {
  await expect(descargarAdjuntoChat({ id: 1, mimeType: 'application/pdf' })).rejects.toThrow(/formato/);
  FileSystem.downloadAsync.mockResolvedValue({ status: 403, uri: 'file:///cache/fail' });
  await expect(descargarAdjuntoChat({ id: 2, mimeType: 'image/jpeg' })).rejects.toThrow(/No se pudo cargar/);
});

test('reutiliza el archivo local de caché', async () => {
  FileSystem.getInfoAsync.mockResolvedValue({ exists: true, size: 20 });
  await expect(descargarAdjuntoChat({ id: 3, mimeType: 'image/webp' })).resolves.toMatch(/chat-media-/);
  expect(FileSystem.downloadAsync).not.toHaveBeenCalled();
});

test('rechaza MIME de respuesta distinto al adjunto y limpia el archivo temporal', async () => {
  FileSystem.downloadAsync.mockResolvedValue({ status: 200, uri: 'file:///cache/x', headers: { 'Content-Type': 'text/html' } });
  FileSystem.getInfoAsync.mockResolvedValueOnce({ exists: false });
  await expect(descargarAdjuntoChat({ id: 4, mimeType: 'image/png' })).rejects.toThrow(/formato/);
  expect(FileSystem.deleteAsync).toHaveBeenCalledWith(expect.stringContaining('chat-media-'), { idempotent: true });
});


test('renueva tras un 401 y reintenta con el token actual', async () => {
  const { secureStorage } = require('../../storage/secureStorage');
  const { renovarSesionCompartida } = require('../../services/renovacionSesion');
  secureStorage.obtenerToken.mockResolvedValueOnce('vencido').mockResolvedValueOnce('vencido').mockResolvedValueOnce('nuevo');
  renovarSesionCompartida.mockResolvedValue({});
  FileSystem.downloadAsync.mockResolvedValueOnce({status:401}).mockImplementationOnce(async (url, uri) => ({status:200,uri}));
  FileSystem.getInfoAsync.mockResolvedValueOnce({exists:false}).mockResolvedValueOnce({exists:true,size:10});
  await descargarAdjuntoChat({id:33,mimeType:'image/png'});
  expect(renovarSesionCompartida).toHaveBeenCalledTimes(1);
  expect(FileSystem.downloadAsync).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), {headers:{Authorization:'Bearer nuevo'}});
});
