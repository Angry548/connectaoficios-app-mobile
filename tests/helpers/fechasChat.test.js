import { claveFechaLocal, etiquetaFechaChat, formatearActividadConversacion, formatearHoraLocal, iniciaGrupoFecha, normalizarFechaApi, ZONA_CHAT } from '../../services/fechasChat';

describe('fechas del chat en America/El_Salvador', () => {
  const ahora = new Date('2026-11-28T04:30:00.000Z'); // 27/11, 10:30 p. m. en El Salvador

  test('interpreta LocalDateTime UTC y convierte fecha y hora cerca de medianoche', () => {
    expect(claveFechaLocal('2026-11-28T04:25:00', ZONA_CHAT)).toBe('2026-11-27');
    expect(formatearHoraLocal('2026-11-28T04:25:00', ZONA_CHAT)).toContain('10:25');
    expect(etiquetaFechaChat('2026-11-28T04:25:00', ahora, ZONA_CHAT)).toBe('Hoy');
  });

  test('muestra ayer y fecha antigua según día local, no fecha UTC', () => {
    expect(etiquetaFechaChat('2026-11-27T05:30:00', ahora, ZONA_CHAT)).toBe('Ayer');
    expect(etiquetaFechaChat('2026-11-25T18:00:00', ahora, ZONA_CHAT)).toBe('25/11/2026');
  });

  test('el primer mensaje del chat y el primer mensaje del nuevo día separan una sola vez', () => {
    const mensajes = [
      { fechaEnvio: '2026-11-27T05:30:00' },
      { fechaEnvio: '2026-11-28T04:20:00' },
      { fechaEnvio: '2026-11-28T04:25:00' },
    ];
    expect(mensajes.map((mensaje, i) => iniciaGrupoFecha(mensaje, mensajes[i - 1], ZONA_CHAT))).toEqual([true, true, false]);
    expect(etiquetaFechaChat(mensajes[1].fechaEnvio, ahora, ZONA_CHAT)).toBe('Hoy');
  });

  test('el primer mensaje recibido tras medianoche local recibe el nuevo separador del día', () => {
    const ultimaNoche = '2026-11-28T05:59:00';
    const primeraMadrugada = '2026-11-28T06:01:00';
    const ahora = new Date('2026-11-28T06:02:00Z');
    expect(claveFechaLocal(ultimaNoche, ZONA_CHAT)).toBe('2026-11-27');
    expect(claveFechaLocal(primeraMadrugada, ZONA_CHAT)).toBe('2026-11-28');
    expect(etiquetaFechaChat(primeraMadrugada, ahora, ZONA_CHAT)).toBe('Hoy');
    expect(iniciaGrupoFecha({ fechaEnvio: primeraMadrugada }, { fechaEnvio: ultimaNoche }, ZONA_CHAT)).toBe(true);
  });

  test('normaliza timestamps con zona explícita sin reemplazarla', () => {
    expect(normalizarFechaApi('2026-11-28T04:25:00Z').toISOString()).toBe('2026-11-28T04:25:00.000Z');
    expect(normalizarFechaApi('2026-11-28T10:25:00-06:00').toISOString()).toBe('2026-11-28T16:25:00.000Z');
  });
});
