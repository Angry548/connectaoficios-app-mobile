import { resumenMensaje } from '../../services/resumenMensaje';

test.each([
  [{ tipo: 'TEXT', remitenteId: 1, contenido: 'Hola' }, 'Tú: Hola'],
  [{ tipo: 'IMAGE', remitenteId: 2 }, 'Foto'],
  [{ tipo: 'IMAGE', remitenteId: 2, adjuntos: [{}, {}] }, '2 fotos'],
  [{ tipo: 'TEXT', remitenteId: 2, eliminadoParaTodos: true, contenido: 'secreto' }, 'Mensaje eliminado'],
  [{ tipo: 'DOCUMENT', remitenteId: 2, adjuntos: [{ nombre: 'plan.pdf' }] }, 'plan.pdf'],
  [{ tipo: 'STICKER', remitenteId: 2 }, 'Sticker'],
])('resume el tipo de mensaje', (mensaje, esperado) => expect(resumenMensaje(mensaje, 1)).toBe(esperado));
