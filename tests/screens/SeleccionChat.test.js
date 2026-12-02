import React from 'react';
import { Alert, Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ChatScreen from '../../screens/shared/ChatScreen';
import { conversacionService } from '../../services/conversacionService';
import { mensajeService } from '../../services/mensajeService';
import { userService } from '../../services/userService';
import { chatAvanzadoService } from '../../services/chatAvanzadoService';
import { abrirDocumentoChat } from '../../services/abrirDocumentoChat';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: callback => require('react').useEffect(callback, [callback]) }));
jest.mock('react-native-safe-area-context', () => {
  const real = jest.requireActual('react-native-safe-area-context');
  return { ...real, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('../../services/tiempoRealChat', () => ({ conectarChat: jest.fn(() => () => {}) }));
jest.mock('../../context/UnreadMessagesContext', () => {
  const refrescarNoLeidos = jest.fn().mockResolvedValue(undefined);
  return { useUnreadMessages: () => ({ refrescarNoLeidos }) };
});
jest.mock('../../storage/secureStorage', () => ({ secureStorage: { obtenerToken: jest.fn().mockResolvedValue('token') } }));
jest.mock('jwt-decode', () => ({ jwtDecode: () => ({ sub: '1' }) }));
jest.mock('../../services/conversacionService', () => ({ conversacionService: { obtenerConversacionPorId: jest.fn(), obtenerPresencia: jest.fn().mockResolvedValue({ online: false }), obtenerConversacionesPaginadas: jest.fn() } }));
jest.mock('../../services/mensajeService', () => ({ mensajeService: { obtenerMensajesPaginados: jest.fn(), marcarMensajesRecibidosComoLeidos: jest.fn(), MAXIMO_CARACTERES: 500 } }));
jest.mock('../../services/userService', () => ({ userService: { obtenerUsuarioPorId: jest.fn() } }));
jest.mock('../../services/abrirDocumentoChat', () => ({ abrirDocumentoChat: jest.fn().mockResolvedValue(undefined), compartirDocumentoChat: jest.fn() }));
jest.mock('../../services/descargarAdjuntoChat', () => ({ descargarAdjuntoChat: jest.fn().mockResolvedValue('file:///imagen.jpg') }));
jest.mock('../../services/chatAvanzadoService', () => {
  const real = jest.requireActual('../../services/chatAvanzadoService');
  return { ...real, chatAvanzadoService: { reaccionar: jest.fn(), eliminarReaccion: jest.fn(), ocultarMensaje: jest.fn(), eliminarParaTodos: jest.fn(), reenviar: jest.fn() } };
});

const base = { id: 21, remitenteId: 1, fechaEnvio: '2026-10-01T12:00:00Z', reacciones: [], contenido: 'Hola', tipo: 'TEXT' };
const navegacion = () => ({ goBack: jest.fn(), navigate: jest.fn(), push: jest.fn(), addListener: jest.fn(() => jest.fn()) });

async function abrir(mensaje = base, navigation = navegacion()) {
  conversacionService.obtenerConversacionPorId.mockResolvedValue({ id: 11, clienteId: 1, trabajadorId: 2 });
  userService.obtenerUsuarioPorId.mockResolvedValue({ nombre: 'Trabajador' });
  const contenido = Array.isArray(mensaje) ? mensaje : [mensaje];
  mensajeService.obtenerMensajesPaginados.mockResolvedValue({ contenido, totalElementos: contenido.length });
  await render(<ChatScreen navigation={navigation} route={{ params: { conversacionId: 11 } }} />);
  await screen.findByLabelText('Mensaje 21');
  return navigation;
}

const varios = [base, { ...base, id: 22, contenido: 'Segundo', fechaEnvio: '2026-10-01T12:01:00Z' }, { ...base, id: 23, contenido: 'Tercero', fechaEnvio: '2026-10-01T12:02:00Z' }];

test('selección múltiple alterna mensajes, contador y barra en capa superior', async () => {
  await abrir(varios);
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  const overlay = screen.getByTestId('overlay-reacciones');
  expect(overlay.parent).toBe(screen.getByTestId('fondo-chat'));
  expect(screen.getByLabelText('1 mensaje seleccionado')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  expect(screen.getByLabelText('2 mensajes seleccionados')).toBeOnTheScreen();
  expect(screen.queryByTestId('overlay-reacciones')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 23'));
  expect(screen.getByLabelText('3 mensajes seleccionados')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  expect(screen.getByLabelText('2 mensajes seleccionados')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 23'));
  expect(screen.getByTestId('overlay-reacciones')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 21'));
  expect(screen.queryByLabelText('Cancelar selección')).toBeNull();
});

test.each([
  ['imagen', { ...base, id: 22, tipo: 'IMAGE', adjuntos: [{ id: 8, mimeType: 'image/jpeg' }] }],
  ['documento', { ...base, id: 22, tipo: 'DOCUMENT', adjuntos: [{ id: 9, nombre: 'archivo.pdf', mimeType: 'application/pdf' }] }],
  ['enlace', { ...base, id: 22, contenido: 'https://example.com' }],
  ['reenviado', { ...base, id: 22, reenviado: true }],
])('selecciona %s con un toque sin abrir el recurso', async (_tipo, item) => {
  const abrirUrl = jest.spyOn(Linking, 'openURL');
  await abrir([base, item]);
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  expect(screen.getByLabelText('2 mensajes seleccionados')).toBeOnTheScreen();
  expect(abrirDocumentoChat).not.toHaveBeenCalled();
  expect(abrirUrl).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Cerrar visor')).toBeNull();
  abrirUrl.mockRestore();
});

test('reenvía varios una sola vez en orden cronológico', async () => {
  conversacionService.obtenerConversacionesPaginadas.mockResolvedValue({ contenido: [{ id: 12, servicioTitulo: 'Destino' }], ultima: true });
  chatAvanzadoService.reenviar.mockResolvedValue({ id: 30 });
  const nav = await abrir(varios);
  await fireEvent(screen.getByLabelText('Mensaje 23'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 21'));
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  await fireEvent.press(screen.getByLabelText('Reenviar mensaje seleccionado'));
  await fireEvent.press(await screen.findByText('Destino'));
  await waitFor(() => expect(nav.push).toHaveBeenCalled());
  expect(chatAvanzadoService.reenviar.mock.calls).toEqual([[21, 12], [22, 12], [23, 12]]);
  expect(screen.queryByLabelText('Cancelar selección')).toBeNull();
});

test('un fallo parcial conserva pendientes y no repite los ya reenviados', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  conversacionService.obtenerConversacionesPaginadas.mockResolvedValue({ contenido: [{ id: 12, servicioTitulo: 'Destino' }], ultima: true });
  chatAvanzadoService.reenviar.mockReset().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('red')).mockResolvedValue({});
  const nav = await abrir(varios);
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent(screen.getByLabelText('Seleccionar mensaje 22'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 23'));
  await fireEvent.press(screen.getByLabelText('Reenviar mensaje seleccionado'));
  await fireEvent.press(await screen.findByText('Destino'));
  await waitFor(() => expect(alerta).toHaveBeenCalledWith('No se pudieron reenviar algunos mensajes', expect.any(String)));
  expect(chatAvanzadoService.reenviar.mock.calls).toEqual([[21, 12], [22, 12]]);
  await fireEvent.press(screen.getByText('Destino'));
  await waitFor(() => expect(nav.push).toHaveBeenCalled());
  expect(chatAvanzadoService.reenviar.mock.calls).toEqual([[21, 12], [22, 12], [22, 12], [23, 12]]);
  alerta.mockRestore();
});

test.each([['Eliminar para mí', 'ocultarMensaje'], ['Eliminar para todos', 'eliminarParaTodos']])('%s elimina todos los propios', async (accion, metodo) => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_titulo, _mensaje, opciones) => opciones.find(item => item.text === accion).onPress());
  chatAvanzadoService[metodo].mockResolvedValue(undefined);
  await abrir(varios);
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  await fireEvent.press(screen.getByLabelText('Eliminar mensaje seleccionado'));
  await waitFor(() => expect(chatAvanzadoService[metodo]).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByLabelText('Cancelar selección')).toBeNull());
  alerta.mockRestore();
});

test('selección mixta no ofrece eliminar para todos', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await abrir([base, { ...base, id: 22, remitenteId: 2 }]);
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Seleccionar mensaje 22'));
  await fireEvent.press(screen.getByLabelText('Eliminar mensaje seleccionado'));
  expect(alerta.mock.calls[0][2].map(item => item.text)).not.toContain('Eliminar para todos');
  alerta.mockRestore();
});

test.each([
  ['texto', base, 'Mensaje 21'],
  ['imagen', { ...base, tipo: 'IMAGE', adjuntos: [{ id: 8, mimeType: 'image/jpeg' }] }, 'Abrir imagen'],
  ['grupo de imágenes', { ...base, tipo: 'IMAGE', adjuntos: [{ id: 8, mimeType: 'image/jpeg' }, { id: 9, mimeType: 'image/jpeg' }] }, 'Mensaje 21'],
  ['documento', { ...base, tipo: 'DOCUMENT', adjuntos: [{ id: 8, nombre: 'archivo.pdf', mimeType: 'application/pdf' }] }, 'Abrir archivo.pdf'],
  ['enlace', { ...base, contenido: 'https://example.com' }, 'Mensaje 21'],
])('pulsación larga en %s selecciona el mensaje', async (_tipo, mensaje, etiqueta) => {
  await abrir(mensaje);
  await fireEvent(screen.getByLabelText(etiqueta), 'longPress', { nativeEvent: { pageY: 300 } });
  expect(screen.getByLabelText('1 mensaje seleccionado')).toBeOnTheScreen();
  expect(screen.getByLabelText('Reacción LOVE')).toBeOnTheScreen();
  expect(abrirDocumentoChat).not.toHaveBeenCalled();
});

test.each([['sin reacción', [], 'LOVE'], ['cambia reacción', [{ usuarioId: 1, emojiCodigo: 'LOVE' }], 'LAUGH']])('%s y cierra selección', async (_nombre, reacciones, codigo) => {
  chatAvanzadoService.reaccionar.mockResolvedValue({ usuarioId: 1, emojiCodigo: codigo });
  await abrir({ ...base, reacciones });
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText(`Reacción ${codigo}`));
  await waitFor(() => expect(chatAvanzadoService.reaccionar).toHaveBeenCalledWith(21, codigo));
  await waitFor(() => expect(screen.queryByLabelText('Cancelar selección')).toBeNull());
});

test('pulsar la reacción propia la elimina y cierra la selección', async () => {
  chatAvanzadoService.eliminarReaccion.mockResolvedValue(undefined);
  await abrir({ ...base, reacciones: [{ usuarioId: 1, emojiCodigo: 'LOVE' }] });
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  expect(screen.getByLabelText('Reacción LOVE').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByLabelText('Reacción LOVE'));
  await waitFor(() => expect(chatAvanzadoService.eliminarReaccion).toHaveBeenCalledWith(21));
  await waitFor(() => expect(screen.queryByLabelText('Cancelar selección')).toBeNull());
});

test('si falla la reacción se restaura la anterior y se muestra el error', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  chatAvanzadoService.reaccionar.mockRejectedValueOnce(new Error('sin conexión'));
  await abrir({ ...base, reacciones: [{ usuarioId: 1, emojiCodigo: 'LOVE' }] });
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Reacción LAUGH'));
  await waitFor(() => expect(alerta).toHaveBeenCalledWith('No se pudo reaccionar', expect.any(String)));
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  expect(screen.getByLabelText('Reacción LOVE').props.accessibilityState.selected).toBe(true);
  alerta.mockRestore();
});

test('eliminar para mí cierra el modo selección', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_titulo, _mensaje, acciones) => acciones.find(item => item.text === 'Eliminar para mí').onPress());
  chatAvanzadoService.ocultarMensaje.mockResolvedValue(undefined);
  await abrir();
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Eliminar mensaje seleccionado'));
  await waitFor(() => expect(screen.queryByLabelText('Cancelar selección')).toBeNull());
  expect(chatAvanzadoService.ocultarMensaje).toHaveBeenCalledWith(21);
  alerta.mockRestore();
});

test('reenvía y navega sin alerta de éxito', async () => {
  const alerta = jest.spyOn(Alert, 'alert');
  conversacionService.obtenerConversacionesPaginadas.mockResolvedValue({ contenido: [{ id: 12, servicioTitulo: 'Destino' }], ultima: true });
  chatAvanzadoService.reenviar.mockResolvedValue({ id: 30 });
  const nav = await abrir();
  await fireEvent(screen.getByLabelText('Mensaje 21'), 'longPress', { nativeEvent: { pageY: 300 } });
  await fireEvent.press(screen.getByLabelText('Reenviar mensaje seleccionado'));
  await fireEvent.press(await screen.findByText('Destino'));
  await waitFor(() => expect(nav.push).toHaveBeenCalledWith('Chat', expect.objectContaining({ conversacionId: 12 })));
  expect(alerta).not.toHaveBeenCalled();
  alerta.mockRestore();
});

test('tap normal en documento conserva su acción', async () => {
  await abrir({ ...base, tipo: 'DOCUMENT', adjuntos: [{ id: 8, nombre: 'archivo.pdf', mimeType: 'application/pdf' }] });
  await fireEvent.press(screen.getByLabelText('Abrir archivo.pdf'));
  expect(abrirDocumentoChat).toHaveBeenCalled();
});

test('tap normal en imagen abre el visor', async () => {
  await abrir({ ...base, tipo: 'IMAGE', adjuntos: [{ id: 8, mimeType: 'image/jpeg' }] });
  await fireEvent.press(screen.getByLabelText('Abrir imagen'));
  expect(await screen.findByLabelText('Cerrar visor')).toBeOnTheScreen();
});

test('tap y pulsación larga en tarjeta de enlace tienen acciones distintas', async () => {
  const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await abrir({ ...base, contenido: 'https://example.com' });
  const tarjeta = screen.getByText('example.com').parent.parent;
  await fireEvent(tarjeta, 'longPress', { nativeEvent: { pageY: 300 } });
  expect(screen.getByLabelText('Cancelar selección')).toBeOnTheScreen();
  expect(abrirUrl).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Cancelar selección'));
  await fireEvent.press(tarjeta);
  expect(abrirUrl).toHaveBeenCalledWith('https://example.com/');
  abrirUrl.mockRestore();
});

test('cancelar la previsualización no guarda el estilo', async () => {
  await abrir();
  await fireEvent.press(screen.getByLabelText('Opciones del chat'));
  await fireEvent.press(screen.getByText('Estilo de chat'));
  await fireEvent.press(screen.getByLabelText('Previsualizar estilo Arena'));
  await fireEvent(screen.getByText('Estilo del chat').parent.parent, 'press');
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});

test('aplicar estilo global elimina overrides y actualiza el chat actual', async () => {
  AsyncStorage.getAllKeys.mockResolvedValueOnce(['chat-theme:11', 'chat-theme:12']);
  await abrir();
  await fireEvent.press(screen.getByLabelText('Opciones del chat'));
  await fireEvent.press(screen.getByText('Estilo de chat'));
  await fireEvent.press(screen.getByLabelText('Previsualizar estilo Arena'));
  await fireEvent.press(screen.getByText('Aplicar a todos los chats'));
  await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith('chat-theme:all', '#F4F0E8'));
  await waitFor(() => expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['chat-theme:11', 'chat-theme:12']));
  await waitFor(() => expect(screen.getByTestId('fondo-chat')).toHaveStyle({ backgroundColor: '#F4F0E8' }));
});

test('aplicar a este chat escribe únicamente la clave de la conversación', async () => {
  await abrir();
  await fireEvent.press(screen.getByLabelText('Opciones del chat'));
  await fireEvent.press(screen.getByText('Estilo de chat'));
  await fireEvent.press(screen.getByLabelText('Previsualizar estilo Arena'));
  await fireEvent.press(screen.getByText('Aplicar a este chat'));
  await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith('chat-theme:11', '#F4F0E8'));
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
  expect(screen.getByTestId('fondo-chat')).toHaveStyle({ backgroundColor: '#F4F0E8' });
});

test('al abrir un chat sin override se recupera el estilo global', async () => {
  AsyncStorage.getItem.mockImplementation(async clave => clave === 'chat-theme:all' ? '#F4F0E8' : null);
  try {
    await abrir();
    await waitFor(() => expect(screen.getByTestId('fondo-chat')).toHaveStyle({ backgroundColor: '#F4F0E8' }));
  } finally { AsyncStorage.getItem.mockResolvedValue(null); }
});
