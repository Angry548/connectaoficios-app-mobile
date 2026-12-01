import { MAXIMO_ADJUNTO, validarAdjunto, validarImagenesChat } from '../../services/adjuntosChat';

test('valida extensión, MIME, tamaño y formatos ofimáticos reales del backend', () => {
  expect(validarAdjunto({ uri: 'file://a', name: 'a.pdf', mimeType: 'application/pdf', size: 42 }, { tipo: 'DOCUMENT' })).toBeNull();
  expect(validarAdjunto({ uri: 'file://a', name: 'a.exe', mimeType: 'application/pdf', size: 42 })).toMatch(/permitido/);
  expect(validarAdjunto({ uri: 'file://a', name: 'a.pdf', mimeType: 'image/png', size: 42 })).toMatch(/permitido/);
  expect(validarAdjunto({ uri: 'file://a', name: 'presupuesto.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 42 }, { tipo: 'DOCUMENT' })).toBeNull();
  expect(validarAdjunto({ uri: 'file://a', name: 'datos.csv', mimeType: 'text/csv', size: 42 }, { tipo: 'DOCUMENT' })).toBeNull();
  expect(validarAdjunto({ uri: 'file://a', name: 'vacio.pdf', mimeType: 'application/pdf', size: 0 }, { tipo: 'DOCUMENT' })).toMatch(/verificar/);
  expect(validarAdjunto({ uri: 'file://a', name: 'a.pdf', mimeType: 'application/pdf', size: MAXIMO_ADJUNTO }, { tipo: 'DOCUMENT' })).toBeNull();
  expect(validarAdjunto({ uri: 'file://a', name: 'a.pdf', mimeType: 'application/pdf', size: MAXIMO_ADJUNTO + 1 }, { tipo: 'DOCUMENT' })).toMatch(/máximo/);
});

test('limita colección de imágenes al máximo de V005', () => {
  const imagenes = count => Array.from({ length: count }, (_, i) => ({ uri: `file://${i}`, name: `${i}.jpg`, mimeType: 'image/jpeg', size: 12 }));
  expect(validarImagenesChat(imagenes(10))).toBeNull();
  expect(validarImagenesChat(imagenes(11))).toMatch(/hasta 10/);
});
