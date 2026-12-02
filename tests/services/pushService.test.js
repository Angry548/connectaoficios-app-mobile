const mockNotifications = {
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'ExponentPushToken[test]' }),
};
const mockSecureGet = jest.fn().mockResolvedValue('15');
const mockSecureDelete = jest.fn().mockResolvedValue(undefined);
const mockPost = jest.fn().mockResolvedValue({ data: { id: 15 } });
const mockDelete = jest.fn().mockResolvedValue(undefined);

function cargarServicio(constants) {
  jest.resetModules();
  jest.clearAllMocks();
  jest.doMock('expo-constants', () => ({ __esModule: true, default: constants }));
  jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
  jest.doMock('expo-secure-store', () => ({
    getItemAsync: mockSecureGet,
    setItemAsync: jest.fn().mockResolvedValue(undefined),
    deleteItemAsync: mockSecureDelete,
  }));
  jest.doMock('../../services/apiJava', () => ({
    __esModule: true,
    default: { post: mockPost, delete: mockDelete },
  }));
  jest.doMock('expo-notifications', () => mockNotifications);
  return require('../../services/pushService');
}

const expoGoConstants = {
  expoGoConfig: { name: 'Expo Go' },
  appOwnership: 'expo',
  executionEnvironment: 'storeClient',
  expoConfig: { extra: { eas: { projectId: 'project-id' } } },
};
const developmentBuildConstants = {
  expoGoConfig: null,
  appOwnership: null,
  executionEnvironment: 'standalone',
  expoConfig: { extra: { eas: { projectId: 'project-id' } } },
};

test('Expo Go se detecta por appOwnership expo', async () => {
  const service = cargarServicio(expoGoConstants);

  expect(service.esExpoGo()).toBe(true);
  expect(service.disponible()).toBe(false);
  await service.registrarPush();
  await service.desregistrarPush();

  expect(mockNotifications.getPermissionsAsync).not.toHaveBeenCalled();
  expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(mockNotifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  expect(mockPost).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
  expect(mockSecureGet).not.toHaveBeenCalled();
});

test('Development Build conserva el permiso, token y registro autenticado del dispositivo', async () => {
  const service = cargarServicio(developmentBuildConstants);

  expect(service.esExpoGo()).toBe(false);
  expect(service.disponible()).toBe(true);
  await service.registrarPush();

  expect(mockNotifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', expect.any(Object));
  expect(mockNotifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(mockNotifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'project-id' });
  expect(mockPost).toHaveBeenCalledWith('/api/dispositivos-push', {
    token: 'ExponentPushToken[test]', plataforma: 'ANDROID',
  });
});

test('Development Build permite desregistrar su dispositivo al cerrar sesión', async () => {
  const service = cargarServicio(developmentBuildConstants);

  await service.desregistrarPush();

  expect(mockDelete).toHaveBeenCalledWith('/api/dispositivos-push/15');
  expect(mockSecureDelete).toHaveBeenCalledWith('pushDeviceId');
});


test.each(['standalone', 'storeClient'])('permite modulos nativos en %s sin senales de Expo Go', environment => {
  const service = cargarServicio({ ...developmentBuildConstants, executionEnvironment: environment });
  expect(service.esExpoGo()).toBe(false);
  expect(service.disponible()).toBe(true);
});

test('appOwnership expo identifica Expo Go', () => {
  const service = cargarServicio({ ...developmentBuildConstants, appOwnership: 'expo' });
  expect(service.esExpoGo()).toBe(true);
});


test('manifiesto incorporado en APK no implica Expo Go', () => {
  const service = cargarServicio({ ...developmentBuildConstants, expoGoConfig: { name: 'ConnectaOficios' } });
  expect(service.esExpoGo()).toBe(false);
  expect(service.disponible()).toBe(true);
});
