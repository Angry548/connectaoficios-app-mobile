import React, { useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useUnreadMessages } from './UnreadMessagesContext';
import { conversacionService } from '../services/conversacionService';
import { conectarChat } from '../services/tiempoRealChat';
import { publicarChat } from '../services/eventosChat';

export default function ChatGlobalProvider({ children }) {
  const { estaAutenticado, usuario } = useAuth();
  const { refrescarNoLeidos } = useUnreadMessages();
  useEffect(() => {
    if (!estaAutenticado || !usuario?.id) return undefined;
    let activo = true, liberar = null, idsActuales = '', consultando = false;
    const actualizar = async () => {
      if (consultando) return;
      consultando = true;
      try {
        let pagina = 0, ultima = false, ids = [];
        while (activo && !ultima) {
          const datos = await conversacionService.obtenerConversacionesPaginadas({ pagina, tamanio: 100 });
          ids.push(...datos.contenido.map(item => String(item.id)).filter(Boolean));
          ultima = datos.ultima || datos.contenido.length === 0;
          pagina++;
        }
        if (!activo) return;
        const clave = [...new Set(ids)].sort().join(',');
        if (clave === idsActuales) return;
        // Registrar primero evita cerrar y reabrir el transporte compartido.
        const anterior = liberar;
        liberar = clave ? conectarChat(clave.split(','), {
          mensaje: mensaje => { publicarChat(mensaje); if (Number(mensaje.remitenteId) !== Number(usuario.id)) void refrescarNoLeidos(); },
          conectado: () => { void refrescarNoLeidos(); },
        }) : null;
        idsActuales = clave;
        anterior?.();
      } catch { /* Se reintenta en el siguiente ciclo sin abandonar las suscripciones válidas. */ }
      finally { consultando = false; }
    };
    void actualizar();
    const intervalo = setInterval(actualizar, 30000);
    return () => { activo = false; clearInterval(intervalo); liberar?.(); };
  }, [estaAutenticado, usuario?.id, refrescarNoLeidos]);
  return children;
}
