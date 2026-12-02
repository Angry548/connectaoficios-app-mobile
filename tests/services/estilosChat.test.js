import AsyncStorage from '@react-native-async-storage/async-storage';
import { guardarEstiloChat } from '../../services/estilosChat';

test('aplicar a todos sustituye el global y elimina únicamente overrides de chat', async () => {
  AsyncStorage.getAllKeys.mockResolvedValueOnce(['chat-theme:all', 'chat-theme:11', 'chat-theme:12', 'otra-clave']);
  await guardarEstiloChat(11, '#F4F0E8', true);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('chat-theme:all', '#F4F0E8');
  expect(AsyncStorage.multiRemove).toHaveBeenCalledWith(['chat-theme:11', 'chat-theme:12']);
});

test('aplicar a una conversación solo escribe su clave', async () => {
  await guardarEstiloChat(11, '#E6F4F1');
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('chat-theme:11', '#E6F4F1');
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
});
