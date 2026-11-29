import { actualizarConversacion } from '../../services/ordenConversaciones';

test('mueve la conversación actualizada y no duplica el mensaje', () => {
  const lista = [{ id: 1, fechaCreacion: '2026-11-26T12:00:00Z' }, { id: 2, fechaCreacion: '2026-11-25T12:00:00Z' }, { id: 3, fechaCreacion: '2026-11-24T12:00:00Z' }];
  const mensaje = { id: 9, conversacionId: 3, fechaEnvio: '2026-11-27T12:00:00Z' };
  const actualizada = actualizarConversacion(lista, mensaje);
  expect(actualizada.map(item => item.id)).toEqual([3, 1, 2]);
  expect(actualizarConversacion(actualizada, mensaje)).toBe(actualizada);
  const siguiente = actualizarConversacion(actualizada, { id: 10, conversacionId: 2, fechaEnvio: '2026-11-27T12:01:00Z' });
  expect(siguiente.map(item => item.id)).toEqual([2, 3, 1]);
});

test('ordena actividad LocalDateTime con la zona normalizada usada por el chat', () => {
  const lista = [{ id: 1, ultimaActividad: '2026-11-28T04:20:00' }, { id: 2, ultimaActividad: '2026-11-28T04:10:00' }];
  const actualizada = actualizarConversacion(lista, { id: 12, conversacionId: 2, fechaEnvio: '2026-11-28T04:25:00' });
  expect(actualizada.map(item => item.id)).toEqual([2, 1]);
});
