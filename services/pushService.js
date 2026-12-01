import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import apiJava from './apiJava';

const CLAVE = 'pushDeviceId';
// expoGoConfig can expose the embedded manifest in installed builds on SDK 58.
export const esExpoGo = () => Constants.appOwnership === 'expo';
export const disponible = () => Platform.OS !== 'web' && !esExpoGo();
export async function registrarPush() {
  if (!disponible()) return;
  const Notifications = require('expo-notifications');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Mensajes', importance: Notifications.AndroidImportance.DEFAULT });
  let permiso = await Notifications.getPermissionsAsync();
  if (!permiso.granted) permiso = await Notifications.requestPermissionsAsync();
  if (!permiso.granted) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { data } = await apiJava.post('/api/dispositivos-push', { token, plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' });
  if (data?.id) await SecureStore.setItemAsync(CLAVE, String(data.id));
}
export async function desregistrarPush() {
  if (!disponible()) return;
  const id = await SecureStore.getItemAsync(CLAVE);
  try { if (id && /^\d+$/.test(id)) await apiJava.delete(`/api/dispositivos-push/${id}`); }
  finally { await SecureStore.deleteItemAsync(CLAVE); }
}
