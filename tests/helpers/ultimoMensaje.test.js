import apiJava from '../../services/apiJava';
import { mensajeService } from '../../services/mensajeService';

test('consulta la última página real del historial ascendente', async () => {
  apiJava.get.mockResolvedValueOnce({ data: { contenido: [{ id: 1 }], totalElementos: 3 } })
    .mockResolvedValueOnce({ data: { contenido: [{ id: 3, contenido: 'Último' }], totalElementos: 3 } });
  expect((await mensajeService.obtenerUltimoMensaje(8)).contenido).toBe('Último');
  expect(apiJava.get.mock.calls[1][1].params).toMatchObject({ page: 2, size: 1 });
});
