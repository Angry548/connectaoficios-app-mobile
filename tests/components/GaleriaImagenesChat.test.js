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
  expect(Alert.alert).toHaveBeenCalled();
});

test('build instalada solicita permiso de escritura y guarda', async () => {
  esExpoGo.mockReturnValue(false);
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(MediaLibrary.Asset.create).toHaveBeenCalledWith('file:///cache/image.jpg'));
  expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(true);
});

test('fallo de guardado muestra aviso sin propagar error', async () => {
  esExpoGo.mockReturnValue(false);
  MediaLibrary.Asset.create.mockRejectedValueOnce(new Error('error'));
  await render(<VisorImagenesChat adjuntos={items} indiceInicial={0} onClose={() => {}} />);
  await fireEvent.press(screen.getByLabelText(/Guardar imagen/));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('No se pudo guardar la imagen', expect.any(String)));
});
