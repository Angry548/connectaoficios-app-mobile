import { EMOJIS_CHAT, insertarEmoji, estiloDocumento } from '../../services/emojisChat';

test('inserta varios emojis en la posición/cursor seleccionada como texto normal', () => {
  const primero = insertarEmoji('hola mundo', '🙂', { start: 4, end: 4 });
  expect(primero).toEqual({ texto: 'hola🙂 mundo', cursor: 6 });
  const segundo = insertarEmoji(primero.texto, '❤️', { start: primero.cursor, end: primero.cursor });
  expect(segundo.texto).toBe('hola🙂❤️ mundo');
  expect(EMOJIS_CHAT).toContain('❤️');
});

test('identifica tipos comunes para el diseño de tarjetas sin habilitarlos en la API', () => {
  expect(estiloDocumento('', 'contrato.pdf').etiqueta).toBe('PDF');
  expect(estiloDocumento('', 'reporte.xlsx').etiqueta).toBe('Excel');
});
