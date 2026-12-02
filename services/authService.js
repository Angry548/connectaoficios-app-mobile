import { jwtDecode } from 'jwt-decode';
import apiDotNet from './apiDotNet';
import { secureStorage } from '../storage/secureStorage';
import { renovarSesionCompartida, cerrarSesionRemota, invalidarRenovaciones } from './renovacionSesion';

const ROLES_MOVIL = ['CLIENTE', 'TRABAJADOR'];

const obtenerPayloadToken = (token) => {
  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
};

const normalizarRol = (rol) => {
  if (Array.isArray(rol)) {
    rol = rol.length > 0 ? rol[0] : null;
  }

  return rol
    ? String(rol).trim().toUpperCase()
    : null;
};

const obtenerRolPayload = (payload) => {
  if (!payload) {
    return null;
  }

  const rol =
    payload?.role ||
    payload?.Role ||
    payload?.roles ||
    payload?.[
      'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'
    ];

  return normalizarRol(rol);
};

const obtenerRolToken = (token) => {
  const payload = obtenerPayloadToken(token);

  return obtenerRolPayload(payload);
};

const esRolMovil = (rol) => {
  return ROLES_MOVIL.includes(rol);
};

const validarTokenMovil = (token) => {
  const payload = obtenerPayloadToken(token);

  if (!payload) {
    throw new Error(
      'El token de autenticación no es válido.'
    );
  }

  const rol = obtenerRolPayload(payload);

  if (!rol) {
    throw new Error(
      'No fue posible identificar el rol de la cuenta.'
    );
  }

  if (!esRolMovil(rol)) {
    throw new Error(
      'Esta cuenta pertenece al portal administrativo. La aplicación móvil está disponible únicamente para clientes y trabajadores.'
    );
  }

  if (payload.exp) {
    const tiempoActual = Math.floor(Date.now() / 1000);

    if (payload.exp <= tiempoActual) {
      const error = new Error('La sesión ha expirado.');
      error.codigo = 'TOKEN_EXPIRADO';
      throw error;
    }
  }

  return {
    payload,
    rol,
  };
};

const construirUsuarioDesdeToken = (token) => {
  const { payload, rol } = validarTokenMovil(token);

  const id =
    payload?.nameid ||
    payload?.sub ||
    payload?.id ||
    payload?.userId ||
    payload?.usuarioId ||
    payload?.[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'
    ] ||
    null;

  const nombre =
    payload?.unique_name ||
    payload?.name ||
    payload?.nombre ||
    payload?.[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'
    ] ||
    null;

  const correo =
    payload?.email ||
    payload?.correo ||
    payload?.[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'
    ] ||
    null;

  return {
    id: id !== null ? String(id) : null,
    nombre: nombre ? String(nombre) : null,
    correo: correo ? String(correo) : null,
    rol,
  };
};

export const authService = {
  login: async (correo, password) => {
    const response = await apiDotNet.post('/api/users/login', {
      correo,
      password,
    }, { skipAuthRefresh: true });

    const data = response.data;

    if (!data?.token) {
      throw new Error(
        'El servidor no devolvió un token de autenticación.'
      );
    }

    if (!data.refreshToken || typeof data.refreshToken !== 'string' || !data.refreshToken.trim()) {
      throw new Error('El servidor no devolvió un token de renovación.');
    }
    const usuario = construirUsuarioDesdeToken(data.token);
    invalidarRenovaciones();
    await secureStorage.guardarSesion({ token: data.token, refreshToken: data.refreshToken });

    return {
      ...data,
      usuario,
      rol: usuario.rol,
    };
  },

  renovarSesion: renovarSesionCompartida,
  validarSesionRenovada: (token) => construirUsuarioDesdeToken(token),
  logout: async () => {
    invalidarRenovaciones();
    try { await cerrarSesionRemota(); } catch {}
    finally { await secureStorage.eliminarSesion(); }
  },

  obtenerToken: async () => {
    return await secureStorage.obtenerToken();
  },

  obtenerUsuario: async () => {
    const token = await secureStorage.obtenerToken();

    if (!token) {
      return null;
    }

    let usuario;
    try {
      usuario = construirUsuarioDesdeToken(token);
    } catch (error) {
      if (error.codigo === 'TOKEN_EXPIRADO') {
        await renovarSesionCompartida();
        return authService.obtenerUsuario();
      }
      await secureStorage.eliminarSesion();
      return null;
    }
    const confirmada = await secureStorage.obtenerIdentidadConfirmada();
    return confirmada && String(confirmada.id) === usuario.id
      ? { ...usuario, nombre: confirmada.nombre, correo: confirmada.correo }
      : usuario;
  },

  obtenerRol: async () => {
    const token = await secureStorage.obtenerToken();

    if (!token) {
      return null;
    }

    return obtenerRolToken(token);
  },

  estaAutenticado: async () => Boolean(await authService.obtenerUsuario()),
};
