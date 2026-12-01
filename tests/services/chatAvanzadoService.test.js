jest.mock('../../services/apiJava', () => ({
  put: jest.fn().mockResolvedValue({ data: { usuarioId: 3, emojiCodigo: 'LOVE' } }),
  delete: jest.fn().mockResolvedValue({ status: 204 }),
  post: jest.fn().mockResolvedValue({ data: { id: 88, tipo: 'TEXT' } }),
  get: jest.fn().mockResolvedValue({ data: { contenido: [] } }),
}));

import apiJava from '../../services/apiJava';
import { actualizarReacciones, chatAvanzadoService } from '../../services/chatAvanzadoService';

test('usa las rutas V005 de reacción y reenvío', async () => {
  await chatAvanzadoService.reaccionar(12, 'LOVE');
  expect(apiJava.put).toHaveBeenCalledWith('/api/mensajes/12/reacciones', { emojiCodigo: 'LOVE' });
  await chatAvanzadoService.reenviar(12, 22);
  expect(apiJava.post).toHaveBeenCalledWith('/api/mensajes/12/reenvios', { conversacionDestinoId: 22 });
});

test('usa ocultar, eliminar global, vaciar y recursos paginados del contrato', async () => {
  await chatAvanzadoService.ocultarMensaje(12);
  await chatAvanzadoService.eliminarParaTodos(12);
  await chatAvanzadoService.vaciarConversacion(7);
  await chatAvanzadoService.listarRecursos(7, { tipo: 'DOCUMENTO', page: 1, size: 20 });
  expect(apiJava.delete.mock.calls).toEqual([
    ['/api/mensajes/12/para-mi'], ['/api/mensajes/12/para-todos'], ['/api/conversaciones/7/mensajes'],
  ]);
  expect(apiJava.get).toHaveBeenCalledWith('/api/conversaciones/7/recursos', { params: { tipo: 'DOCUMENTO', page: 1, size: 20 } });
});

test('reemplaza una reacción propia y permite quitarla', () => {
  const mensaje = { reacciones: [{ usuarioId: 1, emojiCodigo: 'WOW' }, { usuarioId: 2, emojiCodigo: 'SAD' }] };
  expect(actualizarReacciones(mensaje, { usuarioId: 1, emojiCodigo: 'LOVE' }, 1).reacciones).toEqual([{ usuarioId: 2, emojiCodigo: 'SAD' }, { usuarioId: 1, emojiCodigo: 'LOVE' }]);
  expect(actualizarReacciones(mensaje, null, 1).reacciones).toEqual([{ usuarioId: 2, emojiCodigo: 'SAD' }]);
});
