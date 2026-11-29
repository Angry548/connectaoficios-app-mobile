jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-file-system/legacy', () => ({ getContentUriAsync: jest.fn().mockResolvedValue('content://chat/doc'), StorageAccessFramework: {} }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(true), shareAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../services/descargarAdjuntoChat', () => ({ descargarAdjuntoChat: jest.fn().mockResolvedValue('file:///cache/doc.docx') }));

import * as Sharing from 'expo-sharing';
import { descargarAdjuntoChat } from '../../services/descargarAdjuntoChat';
import { abrirDocumentoChat } from '../../services/abrirDocumentoChat';

test('descarga documentos aceptados por el contrato mediante el endpoint autenticado y abre compartir del sistema', async () => {
  await abrirDocumentoChat({ id: 9, nombre: 'contrato.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  expect(descargarAdjuntoChat).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }), { permitirDocumento: true });
  expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/doc.docx', expect.objectContaining({ dialogTitle: 'contrato.docx' }));
});

test('rechaza formatos fuera del allowlist sin descargar', async () => {
  await expect(abrirDocumentoChat({ id: 10, nombre: 'script.exe', mimeType: 'application/octet-stream' })).rejects.toThrow(/no válido/);
  expect(descargarAdjuntoChat).not.toHaveBeenCalled();
});


test('Android abre un documento con MIME y permiso temporal de lectura', async () => {
  const { Platform } = require('react-native');
  const Intent = require('expo-intent-launcher');
  const anterior = Platform.OS;
  Platform.OS = 'android';
  try {
    await abrirDocumentoChat({ id: 9, nombre: 'contrato.docx' });
    expect(Intent.startActivityAsync).toHaveBeenCalledWith('android.intent.action.VIEW', expect.objectContaining({ data: 'content://chat/doc', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', flags: 1 }));
  } finally { Platform.OS = anterior; }
});

test('Android ofrece alternativas si no hay lector', async () => {
  const { Platform, Alert } = require('react-native');
  const Intent = require('expo-intent-launcher');
  const anterior = Platform.OS;
  Platform.OS = 'android';
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  Intent.startActivityAsync.mockRejectedValueOnce(new Error('no activity'));
  try {
    await abrirDocumentoChat({ id: 9, nombre: 'contrato.pdf' });
    expect(alerta).toHaveBeenCalledWith(expect.any(String), '', expect.arrayContaining([expect.objectContaining({ text: 'Compartir' }), expect.objectContaining({ text: 'Guardar' })]));
  } finally { Platform.OS = anterior; alerta.mockRestore(); }
});
