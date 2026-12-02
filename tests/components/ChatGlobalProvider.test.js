import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import ChatGlobalProvider from '../../context/ChatGlobalProvider';
import { conectarChat } from '../../services/tiempoRealChat';
import { conversacionService } from '../../services/conversacionService';

const mockRefrescar = jest.fn();
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ estaAutenticado: true, usuario: { id: 1 } }) }));
jest.mock('../../context/UnreadMessagesContext', () => ({ useUnreadMessages: () => ({ refrescarNoLeidos: mockRefrescar }) }));
jest.mock('../../services/conversacionService', () => ({ conversacionService: { obtenerConversacionesPaginadas: jest.fn() } }));
jest.mock('../../services/tiempoRealChat', () => ({ conectarChat: jest.fn(() => () => {}) }));

test('escucha fuera del chat y actualiza el contador solo para mensajes recibidos', async () => {
  conversacionService.obtenerConversacionesPaginadas.mockResolvedValue({ contenido: [{ id: 10 }], ultima: true });
  await render(<ChatGlobalProvider>{null}</ChatGlobalProvider>);
  await waitFor(() => expect(conectarChat).toHaveBeenCalled());
  const handlers = conectarChat.mock.calls[0][1];
  handlers.mensaje({ id: 1, remitenteId: 1 });
  expect(mockRefrescar).not.toHaveBeenCalled();
  handlers.mensaje({ id: 2, remitenteId: 2 });
  expect(mockRefrescar).toHaveBeenCalledTimes(1);
});
