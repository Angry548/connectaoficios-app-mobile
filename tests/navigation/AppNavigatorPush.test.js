import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

const mockNavigationRef = { isReady: jest.fn(() => true), navigate: jest.fn() };
const mockDisponible = jest.fn();
const mockRegistrarPush = jest.fn().mockResolvedValue(undefined);
const mockRefrescarNoLeidos = jest.fn();
const mockNotificaciones = {
  setNotificationHandler: jest.fn(),
  getLastNotificationResponseAsync: jest.fn().mockResolvedValue(null),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
};

jest.mock('@react-navigation/native', () => {
  const ReactNative = require('react');
  return {
    NavigationContainer: ({ children, onReady }) => {
      ReactNative.useEffect(() => { onReady?.(); }, []);
      return ReactNative.createElement(ReactNative.Fragment, null, children);
    },
    useNavigationContainerRef: () => mockNavigationRef,
  };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ estaAutenticado: true, verificandoSesion: false, usuario: { id: 4 } }),
}));
jest.mock('../../context/UnreadMessagesContext', () => ({
  useUnreadMessages: () => ({ refrescarNoLeidos: mockRefrescarNoLeidos }),
}));
jest.mock('../../navigation/AuthNavigator', () => {
  const ReactNative = require('react');
  const { Text } = require('react-native');
  return () => ReactNative.createElement(Text, null, 'Login');
});
jest.mock('../../navigation/MainNavigator', () => {
  const ReactNative = require('react');
  const { Text } = require('react-native');
  return () => ReactNative.createElement(Text, null, 'Inicio autenticado');
});
jest.mock('../../services/pushService', () => ({ disponible: mockDisponible, registrarPush: mockRegistrarPush }));
jest.mock('expo-notifications', () => mockNotificaciones);

const AppNavigator = require('../../navigation/AppNavigator').default;

beforeEach(() => {
  jest.clearAllMocks();
  mockNavigationRef.isReady.mockReturnValue(true);
  mockDisponible.mockReturnValue(false);
});

test('Expo Go conserva login y navegación sin inicializar ninguna API de push', async () => {
  const view = await render(<AppNavigator />);

  expect(view.getByText('Inicio autenticado')).toBeTruthy();
  expect(mockRegistrarPush).not.toHaveBeenCalled();
  expect(mockNotificaciones.setNotificationHandler).not.toHaveBeenCalled();
  expect(mockNotificaciones.addNotificationReceivedListener).not.toHaveBeenCalled();
  expect(mockNotificaciones.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  expect(mockNotificaciones.addPushTokenListener).not.toHaveBeenCalled();
  expect(mockNotificaciones.getLastNotificationResponseAsync).not.toHaveBeenCalled();
});

test('la build nativa mantiene listeners, registro y navegación desde una push', async () => {
  mockDisponible.mockReturnValue(true);
  const view = await render(<AppNavigator />);

  await waitFor(() => expect(mockRegistrarPush).toHaveBeenCalledTimes(1));
  expect(mockNotificaciones.addNotificationReceivedListener).toHaveBeenCalledTimes(1);
  expect(mockNotificaciones.addNotificationResponseReceivedListener).toHaveBeenCalledTimes(1);
  expect(mockNotificaciones.addPushTokenListener).toHaveBeenCalledTimes(1);

  const abrirPush = mockNotificaciones.addNotificationResponseReceivedListener.mock.calls[0][0];
  abrirPush({ notification: { request: { content: { data: { type: 'CHAT_MESSAGE', conversacionId: 29 } } } } });
  expect(mockNavigationRef.navigate).toHaveBeenCalledWith('MensajesTab', {
    screen: 'Chat', params: { conversacionId: 29 }, initial: false,
  });

  view.unmount();
  await waitFor(() => {
    expect(mockNotificaciones.addNotificationReceivedListener.mock.results[0].value.remove).toHaveBeenCalledTimes(1);
    expect(mockNotificaciones.addNotificationResponseReceivedListener.mock.results[0].value.remove).toHaveBeenCalledTimes(1);
    expect(mockNotificaciones.addPushTokenListener.mock.results[0].value.remove).toHaveBeenCalledTimes(1);
  });
});
