export const EMOJIS_CHAT = ['😀','😃','😄','😁','😆','😅','😂','🤣','🥲','😊','😍','🥰','😘','😉','😎','🤔','🙌','👏','👍','👎','🙏','🤝','💪','🎉','❤️','🧡','💛','💚','💙','💜','✨','🔥','✅','⭐','🌹','☀️','👋','🙂','😢','😮','😴','💯'];

export function insertarEmoji(texto, emoji, seleccion) {
  const inicio = Math.max(0, Math.min(seleccion?.start ?? texto.length, texto.length));
  const fin = Math.max(inicio, Math.min(seleccion?.end ?? inicio, texto.length));
  return { texto: `${texto.slice(0, inicio)}${emoji}${texto.slice(fin)}`, cursor: inicio + emoji.length };
}

export function estiloDocumento(mimeType = '', nombre = '') {
  const extension = String(nombre).split('.').pop()?.toLowerCase();
  if (mimeType === 'application/pdf' || extension === 'pdf') return { etiqueta: 'PDF', icono: 'document-text', color: '#D92D20' };
  if (['doc', 'docx'].includes(extension)) return { etiqueta: 'Word', icono: 'document-text', color: '#175CD3' };
  if (['xls', 'xlsx'].includes(extension)) return { etiqueta: 'Excel', icono: 'grid', color: '#039855' };
  if (['ppt', 'pptx'].includes(extension)) return { etiqueta: 'PowerPoint', icono: 'easel', color: '#DC6803' };
  if (['txt', 'csv', 'rtf'].includes(extension)) return { etiqueta: extension.toUpperCase(), icono: 'document', color: '#667085' };
  if (['odt', 'ods', 'odp'].includes(extension)) return { etiqueta: extension.toUpperCase(), icono: 'document-text', color: '#7A5AF8' };
  return { etiqueta: 'Documento', icono: 'document', color: '#667085' };
}
