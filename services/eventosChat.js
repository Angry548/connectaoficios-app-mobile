const observadores = new Set();
export function observarChat(callback) { observadores.add(callback); return () => observadores.delete(callback); }
export function publicarChat(mensaje) { observadores.forEach(callback => callback(mensaje)); }
