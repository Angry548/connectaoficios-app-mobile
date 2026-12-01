import React, { useCallback, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View, Text, Pressable } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';
import { disponible, registrarPush } from '../services/pushService';
import { useUnreadMessages } from '../context/UnreadMessagesContext';

export default function AppNavigator() {
  const { estaAutenticado, verificandoSesion, errorConexionSesion, comprobarSesion, usuario } = useAuth();
  const navigationRef = useNavigationContainerRef();
  const { refrescarNoLeidos } = useUnreadMessages();
  const abrirPush = useCallback(response => {
    const data = response?.notification?.request?.content?.data;
    const id = Number(data?.conversacionId);
    if (estaAutenticado && navigationRef.isReady() && data?.type === 'CHAT_MESSAGE' && Number.isSafeInteger(id) && id > 0) {
      navigationRef.navigate('MensajesTab', { screen: 'Chat', params: { conversacionId: id }, initial: false });
    }
  }, [estaAutenticado, navigationRef]);

  const abrirUltimaNotificacion = useCallback(async () => {
    if (!estaAutenticado || !disponible() || !navigationRef.isReady()) return;
    const Notifications = require('expo-notifications');
    abrirPush(await Notifications.getLastNotificationResponseAsync());
  }, [abrirPush, estaAutenticado, navigationRef]);

  useEffect(() => {
    if (!estaAutenticado || !disponible()) return undefined;
    const suscripciones = [];
    const limpiar = () => suscripciones.forEach(suscripcion => suscripcion.remove());

    try {
      const Notifications = require('expo-notifications');
      Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }) });
      suscripciones.push(Notifications.addNotificationReceivedListener(() => { void refrescarNoLeidos(); }));
      suscripciones.push(Notifications.addNotificationResponseReceivedListener(abrirPush));
      suscripciones.push(Notifications.addPushTokenListener(() => { void registrarPush().catch(() => {}); }));
      void registrarPush().catch(() => {});
      void abrirUltimaNotificacion().catch(() => {});
    } catch {
      limpiar();
      console.warn('No se pudieron inicializar las notificaciones push.');
      return undefined;
    }

    return limpiar;
  }, [estaAutenticado, usuario?.id, abrirPush, abrirUltimaNotificacion, refrescarNoLeidos]);

  if (verificandoSesion) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (errorConexionSesion) {
    return <View style={styles.container}>
      <Text>No se pudo conectar para restaurar tu sesión.</Text>
      <Pressable accessibilityRole="button" onPress={comprobarSesion} style={{ padding: 16 }}><Text>Reintentar</Text></Pressable>
    </View>;
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={() => { void abrirUltimaNotificacion().catch(() => {}); }}>
      {estaAutenticado ? <MainNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
