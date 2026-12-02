import { Alert, Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { descargarAdjuntoChat } from './descargarAdjuntoChat';
import { FORMATOS_ADJUNTO } from './adjuntosChat';

export async function compartirDocumentoChat(adjunto) {
  const uri = await descargarAdjuntoChat(adjunto, { permitirDocumento: true });
  if (!(await Sharing.isAvailableAsync())) throw new Error('No se puede compartir este documento.');
  const extension = String(adjunto?.nombre || '').split('.').pop()?.toLowerCase();
  await Sharing.shareAsync(uri, { mimeType: FORMATOS_ADJUNTO[extension] || adjunto.mimeType, dialogTitle: adjunto.nombre || 'Documento', UTI: 'public.data' });
}

async function guardarDocumento(adjunto, uri, mime) {
  if (Platform.OS !== 'android') return compartirDocumentoChat(adjunto);
  const acceso = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!acceso.granted) return;
  const destino = await FileSystem.StorageAccessFramework.createFileAsync(acceso.directoryUri, adjunto.nombre || 'documento', mime);
  const contenido = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  await FileSystem.writeAsStringAsync(destino, contenido, { encoding: FileSystem.EncodingType.Base64 });
  Alert.alert('Documento guardado');
}

export async function abrirDocumentoChat(adjunto) {
  const nombre = String(adjunto?.nombre || 'documento');
  const extension = nombre.split('.').pop()?.toLowerCase();
  const mime = FORMATOS_ADJUNTO[extension];
  if (!mime || ['jpg', 'jpeg', 'png', 'webp'].includes(extension)) throw new Error('Documento no válido.');
  const uri = await descargarAdjuntoChat(adjunto, { permitirDocumento: true });
  if (Platform.OS !== 'android') return compartirDocumentoChat(adjunto);
  const contentUri = await FileSystem.getContentUriAsync(uri);
  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: contentUri, type: mime, flags: 1 });
  } catch {
    Alert.alert('No encontramos una aplicación instalada para abrir este archivo.', '', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Compartir', onPress: () => void compartirDocumentoChat(adjunto).catch(() => Alert.alert('No se pudo compartir el documento.')) },
      { text: 'Guardar', onPress: () => void guardarDocumento(adjunto, uri, mime).catch(() => Alert.alert('No se pudo guardar el documento.')) },
    ]);
  }
}
