import { reconciliarMensajeTemporal, unirMensajes } from '../../services/historialChat';

test('la confirmación HTTP y el evento STOMP reconcilian el optimista sin duplicar ids', () => {
  const pendiente = { id: 'local-1', temporal: true, tipo: 'TEXT', remitenteId: 7, contenido: 'Hola', fechaEnvio: '2026-11-28T12:00:00Z' };
  const confirmado = { id: 42, tipo: 'TEXT', remitenteId: 7, contenido: 'Hola', fechaEnvio: '2026-11-28T12:00:01Z' };
  const respuesta = reconciliarMensajeTemporal([pendiente], confirmado);
  expect(respuesta).toHaveLength(1);
  expect(respuesta[0].id).toBe(42);
  expect(unirMensajes(respuesta, [confirmado])).toHaveLength(1);
});
