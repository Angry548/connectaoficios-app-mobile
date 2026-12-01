import { conectarChat } from '../../services/tiempoRealChat';
import { Client } from '@stomp/stompjs';

jest.mock('@stomp/stompjs', () => ({ Client: jest.fn().mockImplementation(config => ({
  ...config, connected: true, activate: jest.fn(), deactivate: jest.fn(),
  subscribe: jest.fn(() => ({ unsubscribe: jest.fn() })),
})) }));

test('comparte una sola conexión y evita duplicar suscripciones', () => {
  const primero = conectarChat([1], {});
  const segundo = conectarChat([1], {});
  expect(Client).toHaveBeenCalledTimes(1);
  const instancia = Client.mock.results[0].value;
  expect(instancia.subscribe).toHaveBeenCalledTimes(3);
  expect(instancia.subscribe).toHaveBeenCalledWith('/topic/conversaciones/1/reacciones', expect.any(Function));
  primero();
  expect(instancia.deactivate).not.toHaveBeenCalled();
  segundo();
  expect(instancia.deactivate).toHaveBeenCalledTimes(1);
});
