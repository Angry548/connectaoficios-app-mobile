import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { VisorImagenesChat } from '../../components/GaleriaImagenesChat';
import { esExpoGo } from '../../services/pushService';
import * as MediaLibrary from 'expo-media-library/next';

jest.mock('../../services/pushService', () => ({ esExpoGo: jest.fn() }));
jest.mock('../../services/descargarAdjuntoChat', () => ({ descargarAdjuntoChat: jest.fn().mockResolvedValue('file:///cache/image.jpg') }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-media-library/next', () => ({ requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }), Asset: { create: jest.fn().mockResolvedValue({}) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

const items = [{ id: 1, mimeType: 'image/jpeg' }, { id: 2, mimeType: 'image/jpeg' }];
beforeEach(() => { jest.clearAllMocks(); jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

test('Expo Go muestra aviso sin invocar MediaLibrary', async () => {
  esExpoGo.mockReturnValue(true);
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  expect(MediaLibrary.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(MediaLibrary.Asset.create).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith('Guardar imagen', expect.stringContaining('Expo Go'));
});

test('build instalada solicita permiso de escritura y guarda', async () => {
  esExpoGo.mockReturnValue(false);
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(MediaLibrary.Asset.create).toHaveBeenCalledWith('file:///cache/image.jpg'));
  expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(true, ['photo']);
  expect(Alert.alert).toHaveBeenCalledWith('Imagen guardada');
  expect(Alert.alert).not.toHaveBeenCalledWith('Guardar imagen', expect.anything());
});

test('reutiliza la imagen ya descargada al guardar', async () => {
  const { descargarAdjuntoChat } = require('../../services/descargarAdjuntoChat');
  esExpoGo.mockReturnValue(false);
  await render(<VisorImagenesChat adjuntos={[items[0]]} indiceInicial={0} onClose={() => {}} />);
  await waitFor(() => expect(descargarAdjuntoChat).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByLabelText('Compartir imagen').props.accessibilityState?.disabled).not.toBe(true));
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(MediaLibrary.Asset.create).toHaveBeenCalledWith('file:///cache/image.jpg'));
  expect(descargarAdjuntoChat).toHaveBeenCalledTimes(1);
});

test('fallo de guardado muestra aviso sin propagar error', async () => {
  esExpoGo.mockReturnValue(false);
  MediaLibrary.Asset.create.mockRejectedValueOnce(new Error('error'));
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo guardar la imagen', expect.any(String)));
});


test('permiso denegado informa sin guardar', async () => {
  esExpoGo.mockReturnValue(false);
  MediaLibrary.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Permiso necesario', expect.any(String)));
  expect(MediaLibrary.Asset.create).not.toHaveBeenCalled();
});

test('rechaza URI remota antes de solicitar permiso o guardar', async () => {
  const { descargarAdjuntoChat } = require('../../services/descargarAdjuntoChat');
  descargarAdjuntoChat.mockResolvedValue('https://example.test/protegida');
  esExpoGo.mockReturnValue(false);
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo guardar la imagen', expect.any(String)));
  expect(MediaLibrary.Asset.create).not.toHaveBeenCalled();
  descargarAdjuntoChat.mockResolvedValue('file:///cache/image.jpg');
});

test('permite reintentar despues de un fallo nativo', async () => {
  esExpoGo.mockReturnValue(false);
  MediaLibrary.Asset.create.mockRejectedValueOnce(new Error('error')).mockResolvedValueOnce({});
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo guardar la imagen', expect.any(String)));
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Imagen guardada'));
  expect(MediaLibrary.Asset.create).toHaveBeenCalledTimes(2);
});
