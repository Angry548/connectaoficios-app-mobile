import { Client } from '@stomp/stompjs';
import { secureStorage } from '../storage/secureStorage';
import { API_CONFIG } from '../config/apiConfig';

let cliente = null;
const escuchas = new Set();
const suscripciones = new Map();

const ajustar = () => {
  if (!cliente?.connected) return;
  const ids = new Set([...escuchas].flatMap(item => item.ids));
  for (const [id, subs] of suscripciones) if (!ids.has(id)) { subs.forEach(s => s.unsubscribe()); suscripciones.delete(id); }
  ids.forEach(id => {
    if (suscripciones.has(id)) return;
    const base = `/topic/conversaciones/${id}`;
    const distribuir = (tipo, frame) => {
      let evento;
      try { evento = JSON.parse(frame.body); } catch { return; }
      escuchas.forEach(item => { if (item.ids.includes(id)) { if (tipo === 'mensaje') item.handlers.mensaje?.(evento); else if (tipo === 'reaccion') item.handlers.reaccion?.(evento); else item.handlers.presencia?.(id, evento); } });
    };
    suscripciones.set(id, [cliente.subscribe(base, frame => distribuir('mensaje', frame)), cliente.subscribe(`${base}/presencia`, frame => distribuir('presencia', frame)), cliente.subscribe(`${base}/reacciones`, frame => distribuir('reaccion', frame))]);
  });
};

export function conectarChat(ids, handlers) {
  const escucha = { ids: [...new Set(ids.map(String))], handlers };
  escuchas.add(escucha);
  if (!cliente) {
    const nuevo = new Client({
      brokerURL: `${API_CONFIG.JAVA_URL.replace(/^http/, 'ws')}/ws`, reconnectDelay: 5000,
      beforeConnect: async () => { const token = await secureStorage.obtenerToken(); if (!token) throw new Error('Sesión no disponible'); nuevo.connectHeaders = { Authorization: `Bearer ${token}` }; },
      onConnect: () => { if (cliente !== nuevo) return; suscripciones.clear(); ajustar(); escuchas.forEach(item => item.handlers.conectado?.()); },
      onWebSocketClose: () => { if (cliente === nuevo) { suscripciones.clear(); escuchas.forEach(item => item.handlers.desconectado?.()); } },
    });
    cliente = nuevo;
    nuevo.activate();
  } else { ajustar(); if (cliente.connected) handlers.conectado?.(); }
  return () => {
    escuchas.delete(escucha);
    if (!escuchas.size && cliente) { const anterior = cliente; cliente = null; suscripciones.clear(); void anterior.deactivate(); }
    else ajustar();
  };
}
