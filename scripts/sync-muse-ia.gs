/**
 * RouteIQ's Mensajería — Conector Firestore -> Google Sheets (Muse IA)
 * ====================================================================
 * Sincroniza 4 pestañas limpias para análisis en Google Sheets / Muse IA:
 *   - Vueltas_Operacion
 *   - Productividad_Mensajeros
 *   - Incidencias_y_Quejas
 *   - Auditoria_Uso_Areas
 *
 * INSTALACIÓN (una sola vez)
 *   1. Crea o abre la hoja de Google Sheets destino.
 *   2. Extensiones -> Apps Script. Pega este archivo como Código.gs.
 *   3. Configuración del proyecto -> marca "Mostrar el archivo de manifiesto
 *      appsscript.json" y reemplázalo con el contenido de scripts/appsscript.json
 *      de este repositorio (zona horaria America/Matamoros y permisos).
 *   4. La cuenta de Google que ejecuta el script necesita acceso de lectura
 *      al proyecto de Firebase (IAM: rol "Cloud Datastore Viewer" o
 *      "Firebase Viewer" en link-mensajeria-santander). La lectura usa el
 *      token OAuth de esa cuenta (IAM), no las reglas de seguridad del cliente.
 *   5. Ejecuta `sincronizarTodo` una vez (autoriza los permisos) y luego
 *      `instalarDisparador` para sincronizar cada hora.
 *
 * NO incluye PINs ni lee config/pins o config/areaPins. Las quejas marcadas
 * como confidenciales se exportan sin autor ni texto (solo Coordinación las
 * lee dentro de RouteIQ).
 *
 * Reglas de clasificación (mismas que el panel de Indicadores de la app):
 *   - Tipo de resolución: Autoservicio Área (resolucion = autoservicio_area),
 *     Apoyo Paramédicos (apoyoOperativo o resolucion = apoyo_paramedicos),
 *     Cascada (resolucion = cascada), Mensajero (cualquier otra con mensajero),
 *     Pendiente (en Bolsa sin asignar).
 *   - Incidencias imputables al Área: sin_paquete ("Paquete no listo").
 *     Imputables a Ruta / Externo: cerrado ("Lugar cerrado": banco, proveedor
 *     o paquetería cerrados no dependen del área), reprogramada, otro.
 *   - "Agrupada en circuito": la vuelta estuvo en ruta (58 -> 59) al mismo
 *     tiempo que otra vuelta del mismo mensajero.
 */

const CONFIG = {
  PROJECT_ID: 'link-mensajeria-santander',
  DIAS_HISTORIA: 180,        // vueltas a incluir (por fecha de la vuelta)
  SEMANAS_AUDITORIA: 12,     // semanas en Auditoria_Uso_Areas
  DIAS_HABILES_ALERTA: 5,    // umbral de "Área sin actividad reciente"
  PAGE_SIZE: 300,
};

const UNIDADES = { HES: 'HES', HLF: 'HLF', CYMA: 'CYMA / UNIMED', MMS: 'MMS', MSS: 'MMS', OTROS: 'Otros' };
const UNIDADES_ORDEN = ['HES', 'HLF', 'CYMA', 'MMS', 'OTROS'];
const IMPUTABLE = { sin_paquete: 'Área', cerrado: 'Ruta / Externo', reprogramada: 'Ruta / Externo', otro: 'Ruta / Externo' };
const RESULTADO_LABEL = {
  completada: 'Completada', sin_paquete: 'Paquete no listo', cerrado: 'Lugar cerrado',
  reprogramada: 'Reprogramada', otro: 'Otro', autoservicio_area: 'Autoservicio del área',
};

// ─────────────────────────── Entrada principal ───────────────────────────
function sincronizarTodo() {
  const tz = Session.getScriptTimeZone() || 'America/Matamoros';
  const desde = new Date(Date.now() - CONFIG.DIAS_HISTORIA * 86400000);

  const vivas = leerColeccion_('solicitudes');
  const archivo = leerColeccion_('solicitudes_archivo');
  const porId = {};
  archivo.concat(vivas).forEach(function (s) { porId[s._id] = s; }); // las vivas ganan
  const vueltas = Object.keys(porId).map(function (k) { return porId[k]; })
    .filter(function (s) { const f = fechaVuelta_(s, tz); return f && f >= fmt_(desde, tz, 'yyyy-MM-dd'); });

  const retro = leerColeccion_('retroalimentacion');
  const califs = leerColeccion_('calificaciones');
  const tiempoExtra = leerColeccion_('tiempoExtra');
  const mensajeros = leerColeccion_('mensajeros');

  escribirHoja_('Vueltas_Operacion', hojaVueltas_(vueltas, tz));
  escribirHoja_('Productividad_Mensajeros', hojaProductividad_(vueltas, tiempoExtra, mensajeros, tz));
  escribirHoja_('Incidencias_y_Quejas', hojaIncidencias_(vueltas, retro, califs, tz));
  escribirHoja_('Auditoria_Uso_Areas', hojaAuditoria_(vueltas, tz));
  Logger.log('Sincronizadas %s vueltas', vueltas.length);
}

function instalarDisparador() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'sincronizarTodo'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sincronizarTodo').timeBased().everyHours(1).create();
}

// ─────────────────────────── Firestore REST ───────────────────────────
function leerColeccion_(nombre) {
  const base = 'https://firestore.googleapis.com/v1/projects/' + CONFIG.PROJECT_ID +
    '/databases/(default)/documents/' + nombre + '?pageSize=' + CONFIG.PAGE_SIZE;
  const headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const out = [];
  let token = '';
  do {
    const resp = UrlFetchApp.fetch(base + (token ? '&pageToken=' + encodeURIComponent(token) : ''),
      { headers: headers, muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) {
      throw new Error('Firestore ' + nombre + ': HTTP ' + resp.getResponseCode() + ' ' + resp.getContentText().slice(0, 300));
    }
    const json = JSON.parse(resp.getContentText());
    (json.documents || []).forEach(function (d) {
      const obj = decodificarCampos_(d.fields || {});
      obj._id = d.name.split('/').pop();
      out.push(obj);
    });
    token = json.nextPageToken || '';
  } while (token);
  return out;
}

function decodificarCampos_(fields) {
  const o = {};
  Object.keys(fields).forEach(function (k) { o[k] = decodificarValor_(fields[k]); });
  return o;
}
function decodificarValor_(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return new Date(v.timestampValue);
  if ('mapValue' in v) return decodificarCampos_(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodificarValor_);
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('referenceValue' in v) return v.referenceValue;
  return null;
}

// ─────────────────────────── Utilidades ───────────────────────────
function aFecha_(v) {
  if (!v) return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
function fmt_(d, tz, p) { return d ? Utilities.formatDate(d, tz, p) : ''; }
function fechaVuelta_(s, tz) {
  if (s.fechaProgramada) return String(s.fechaProgramada);
  const d = aFecha_(s.hitos && s.hitos.solicitada) || aFecha_(s.tiempoCreado) || aFecha_(s.timestamp);
  return d ? fmt_(d, tz, 'yyyy-MM-dd') : '';
}
function tCreacion_(s) { return aFecha_(s.hitos && s.hitos.solicitada) || aFecha_(s.tiempoCreado) || aFecha_(s.timestamp); }
function t52_(s) { return aFecha_(s.hitos && s.hitos.c52); }
function t58_(s) { return aFecha_(s.hitos && s.hitos.c58); }
function t59_(s) { return aFecha_(s.hitos && s.hitos.c59) || aFecha_(s.horaTerminada); }
function unidadId_(s) {
  const u = String(s.unidadNegocio || s.areaGroup || '').toUpperCase();
  return u === 'MSS' ? 'MMS' : (UNIDADES[u] ? u : '');
}
function unidadLabel_(s) {
  const u = unidadId_(s);
  if (!u) return 'Sin unidad';
  return u === 'OTROS' && s.unidadNegocioOtro ? 'Otros: ' + s.unidadNegocioOtro : UNIDADES[u];
}
function tipoResolucion_(s) {
  if (s.resolucion === 'autoservicio_area') return 'Autoservicio Área';
  if (s.apoyoOperativo || s.resolucion === 'apoyo_paramedicos') return 'Apoyo Paramédicos';
  if (s.resolucion === 'cascada') return 'Cascada';
  if (s.mensajeroId && s.mensajeroId !== 'admin') return 'Mensajero';
  return 'Pendiente';
}
function nombreMensajero_(s) {
  if (s.resolucion === 'autoservicio_area') return '';
  if (s.apoyoOperativo) return 'Apoyo Operativo / Paramédicos';
  return s.mensajeroNombre && s.mensajeroNombre !== 'PENDIENTE DE ASIGNAR' ? s.mensajeroNombre : (s.mensajeroId || '');
}
function minutos_(a, b) { return a && b ? Math.round((b - a) / 60000) : ''; }
function promedio_(arr) {
  const v = arr.filter(function (x) { return typeof x === 'number' && x >= 0; });
  return v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length) : '';
}
function esServicioMensajero_(s) {
  return !s.cancelada && s.resolucion !== 'autoservicio_area' && !s.apoyoOperativo &&
    s.mensajeroId && s.mensajeroId !== 'admin' && s.mensajeroId !== 'apoyo_operativo';
}
// Vuelta en ruta al mismo tiempo que otra del mismo mensajero
function marcarCircuitos_(vueltas) {
  const porM = {};
  vueltas.forEach(function (s) {
    if (!esServicioMensajero_(s)) return;
    const a = t58_(s), b = t59_(s);
    if (!a) return;
    (porM[s.mensajeroId] = porM[s.mensajeroId] || []).push({ s: s, a: a.getTime(), b: (b || a).getTime() });
  });
  const ids = {};
  Object.keys(porM).forEach(function (m) {
    const l = porM[m];
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      if (l[i].a <= l[j].b && l[j].a <= l[i].b) { ids[l[i].s._id] = true; ids[l[j].s._id] = true; }
    }
  });
  return ids;
}
function lunesDe_(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dia = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dia);
  return x;
}
function diasHabilesEntre_(desde, hasta) {
  let n = 0;
  const d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  while (d < fin) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
function escribirHoja_(nombre, filas) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  sh.clearContents();
  if (!filas.length) return;
  sh.getRange(1, 1, filas.length, filas[0].length).setValues(filas);
  sh.getRange(1, 1, 1, filas[0].length).setFontWeight('bold').setBackground('#ECFDF5');
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote('Sincronizado: ' + new Date().toISOString());
}

// ─────────────────────────── Pestañas ───────────────────────────
function hojaVueltas_(vueltas, tz) {
  const circ = marcarCircuitos_(vueltas);
  const filas = [['Folio', 'Fecha', 'Hora creación', 'Hora 52', 'Hora 58', 'Hora 59', 'Unidad de negocio',
    'Área', 'Destino', 'Mensajero', 'Tipo de resolución', 'Prioridad', 'Estatus', 'Resultado',
    'Recolección y regreso', 'Agrupada en circuito', 'Min. atención (creación-52)', 'Min. entrega (58-59)', 'Cancelada',
    'Resolución (código)', 'Creada por', 'Vehículo autoservicio', 'Trazabilidad', 'Archivada sin cerrar']];
  vueltas.sort(function (a, b) { return (tCreacion_(a) || 0) - (tCreacion_(b) || 0); }).forEach(function (s) {
    const c = tCreacion_(s), a = t52_(s), r = t58_(s), e = t59_(s);
    filas.push([
      s.folio || s._id, fechaVuelta_(s, tz), fmt_(c, tz, 'HH:mm'), fmt_(a, tz, 'HH:mm'), fmt_(r, tz, 'HH:mm'), fmt_(e, tz, 'HH:mm'),
      unidadLabel_(s), s.area || '', s.destino || '', nombreMensajero_(s), tipoResolucion_(s),
      s.prioridad || '', s.cancelada ? 'cancelada' : (s.status || ''), RESULTADO_LABEL[s.resultado] || s.resultado || '',
      s.recoleccion ? 'Sí' : 'No', circ[s._id] ? 'Sí' : 'No', minutos_(c, a || r), minutos_(r, e), s.cancelada ? 'Sí' : 'No',
      s.resolucion || '', s.creadaPorRol === 'coordinacion' ? 'Coordinación' : 'Área solicitante',
      s.vehiculoAutoservicio || '', timelineTexto_(s, tz), s.archivadaSinCerrar ? 'Sí' : 'No',
    ]);
  });
  return filas;
}

// Fase 4: trazabilidad del folio (solicitudes.timeline) en una celda:
// "08:10 Creada (Ana · Área solicitante) | 08:15 Asignada: Pedro (Diana · Coordinación) | ..."
const TIMELINE_LABEL = {
  creada: 'Creada', asignada: 'Asignada', reasignada: 'Reasignada', bolsa: 'Enviada a Bolsa', tomada: 'Tomada de la Bolsa',
  apoyo: 'Apoyo Operativo / Paramédicos', autoservicio: 'Autoservicio del área', c52: '52 Enterado', c58: '58 En ruta',
  recolectada: 'Recolectada', c59: '59 Entregada', cancelada: 'Cancelada', archivada: 'Archivada (más de 14 días)',
};
const ROL_LABEL = { coordinacion: 'Coordinación', mensajero: 'Mensajero', area: 'Área solicitante' };
function timelineTexto_(s, tz) {
  const tl = Array.isArray(s.timeline) ? s.timeline.slice() : [];
  tl.sort(function (a, b) { return String(a.hora || '').localeCompare(String(b.hora || '')); });
  return tl.map(function (e) {
    const t = aFecha_(e.hora);
    const quien = [e.actor, ROL_LABEL[e.rol]].filter(function (x) { return x; }).join(' · ');
    return (t ? fmt_(t, tz, 'dd/MM HH:mm') + ' ' : '') + (TIMELINE_LABEL[e.evento] || e.evento)
      + (e.detalle ? ': ' + e.detalle : '') + (quien ? ' (' + quien + ')' : '');
  }).join(' | ').slice(0, 45000);
}

function hojaProductividad_(vueltas, tiempoExtra, mensajeros, tz) {
  const circ = marcarCircuitos_(vueltas);
  const tipoPorId = {};
  mensajeros.forEach(function (m) { tipoPorId[m._id] = m.tipo === 'temporal' ? 'Apoyo temporal' : 'Fijo'; });
  const agg = {};
  function fila(mid, nombre, periodo) {
    const k = mid + '|' + periodo;
    if (!agg[k]) agg[k] = { mid: mid, nombre: nombre, periodo: periodo, asignadas: 0, comp: 0, circ: 0, aten: [], entr: [], inc: 0, area: 0, ruta: 0, teMin: 0 };
    return agg[k];
  }
  vueltas.forEach(function (s) {
    if (!esServicioMensajero_(s)) return;
    const per = fechaVuelta_(s, tz).slice(0, 7);
    const f = fila(s.mensajeroId, s.mensajeroNombre || s.mensajeroId, per);
    f.asignadas++;
    if (s.status === 'completada') f.comp++;
    if (circ[s._id]) f.circ++;
    const c = tCreacion_(s), a = t52_(s), r = t58_(s), e = t59_(s);
    if (c && (a || r)) f.aten.push(minutos_(c, a || r));
    if (r && e) f.entr.push(minutos_(r, e));
    if (s.resultado && s.resultado !== 'completada') {
      f.inc++;
      if (IMPUTABLE[s.resultado] === 'Área') f.area++; else f.ruta++;
    }
  });
  tiempoExtra.forEach(function (t) {
    if (!t.mensajeroId || t.status === 'rechazado' || t.status === 'rechazada') return;
    const per = String(t.fecha || '').slice(0, 7);
    if (!per) return;
    fila(t.mensajeroId, t.mensajeroNombre || t.mensajeroId, per).teMin += Number(t.minutos) || 0;
  });
  const filas = [['Periodo', 'Mensajero', 'Tipo', 'Vueltas asignadas', 'Vueltas completadas', 'Agrupadas en circuito',
    'Prom. min atención', 'Prom. min entrega', 'Incidencias reportadas', 'Imputables al área', 'Imputables a ruta / externo', 'Horas de tiempo extra']];
  Object.keys(agg).sort().forEach(function (k) {
    const f = agg[k];
    filas.push([f.periodo, f.nombre, tipoPorId[f.mid] || 'Fijo', f.asignadas, f.comp, f.circ,
      promedio_(f.aten), promedio_(f.entr), f.inc, f.area, f.ruta, Math.round(f.teMin / 6) / 10]);
  });
  return filas;
}

function hojaIncidencias_(vueltas, retro, califs, tz) {
  const porFolio = {};
  vueltas.forEach(function (s) { porFolio[s.folio || s._id] = s; });
  const filas = [['Fecha', 'Folio', 'Dirección', 'Tipo', 'Imputable a', 'Área', 'Unidad de negocio', 'Mensajero',
    'Detalle', 'Estado', 'Respuesta de Coordinación', 'Confidencial']];
  vueltas.forEach(function (s) {
    if (!s.resultado || s.resultado === 'completada' || s.resultado === 'autoservicio_area' || s.cancelada) return;
    filas.push([fmt_(t59_(s) || tCreacion_(s), tz, 'yyyy-MM-dd HH:mm'), s.folio || s._id, 'Mensajero -> Área',
      RESULTADO_LABEL[s.resultado] || s.resultado, IMPUTABLE[s.resultado] || 'Ruta / Externo', s.area || '', unidadLabel_(s),
      nombreMensajero_(s), s.resultadoNota || '', 'Registrada', '', 'No']);
  });
  retro.forEach(function (r) {
    const s = r.folio ? porFolio[r.folio] : null;
    const conf = r.confidencial === true;
    const resp = (r.respuestas || []).map(function (x) { return x.texto; }).join(' | ');
    const dir = r.tipo === 'queja' && s && s.mensajeroId ? 'Área -> Mensajero' : 'Área -> Coordinación';
    filas.push([fmt_(aFecha_(r.creadoEn), tz, 'yyyy-MM-dd HH:mm'), r.folio || '', dir,
      ({ sugerencia: 'Sugerencia', queja: 'Queja de servicio', reconocimiento: 'Reconocimiento', falla: 'Falla técnica' })[r.tipo] || r.tipo,
      r.tipo === 'queja' ? 'Servicio' : '', r.area || '', s ? unidadLabel_(s) : '', s ? nombreMensajero_(s) : '',
      conf ? '[Confidencial — ver en RouteIQ]' : (r.mensaje || ''),
      ({ nuevo: 'Nuevo', en_revision: 'En revisión', resuelto: 'Resuelto' })[r.estado] || r.estado || '',
      conf ? '' : resp, conf ? 'Sí' : 'No']);
  });
  califs.forEach(function (c) {
    if (!(Number(c.rating) <= 3) && !c.observacion) return;
    const s = porFolio[c.folio];
    filas.push([fmt_(aFecha_(c.fecha), tz, 'yyyy-MM-dd HH:mm'), c.folio || c._id, 'Área -> Mensajero',
      'Calificación ' + (c.rating || '') + '/5', Number(c.rating) <= 2 ? 'Servicio' : '', c.area || '',
      s ? unidadLabel_(s) : '', s ? nombreMensajero_(s) : '', c.observacion || '', '', '', 'No']);
  });
  return [filas[0]].concat(filas.slice(1).sort(function (a, b) { return String(b[0]).localeCompare(String(a[0])); }));
}

function hojaAuditoria_(vueltas, tz) {
  const hoy = new Date();
  const lunesActual = lunesDe_(hoy);
  const semanas = [];
  for (let i = CONFIG.SEMANAS_AUDITORIA - 1; i >= 0; i--) {
    const d = new Date(lunesActual); d.setDate(d.getDate() - 7 * i); semanas.push(fmt_(d, tz, 'yyyy-MM-dd'));
  }
  const areas = {}; const ultima = {}; const celdas = {};
  vueltas.forEach(function (s) {
    if (s.cancelada) return;
    const area = s.area || s.areaId || 'Sin área';
    areas[area] = true;
    const c = tCreacion_(s);
    if (c && (!ultima[area] || c > ultima[area])) ultima[area] = c;
    const sem = fmt_(lunesDe_(c || new Date(fechaVuelta_(s, tz) + 'T12:00:00')), tz, 'yyyy-MM-dd');
    const k = sem + '|' + area;
    const cel = celdas[k] = celdas[k] || { HES: 0, HLF: 0, CYMA: 0, MMS: 0, OTROS: 0, total: 0, auto: 0 };
    const u = unidadId_(s);
    if (cel[u] !== undefined) cel[u]++;
    cel.total++;
    if (s.resolucion === 'autoservicio_area') cel.auto++;
  });
  const filas = [['Semana (lunes)', 'Área', 'HES', 'HLF', 'CYMA / UNIMED', 'MMS', 'Otros', 'Total vueltas',
    'Autoservicio', 'Última vuelta del área', 'Días hábiles sin actividad', 'Alerta']];
  Object.keys(areas).sort().forEach(function (area) {
    const dh = ultima[area] ? diasHabilesEntre_(ultima[area], hoy) : '';
    const alerta = dh !== '' && dh > CONFIG.DIAS_HABILES_ALERTA ? 'Sin actividad > ' + CONFIG.DIAS_HABILES_ALERTA + ' días hábiles' : '';
    semanas.forEach(function (sem) {
      const c = celdas[sem + '|' + area] || { HES: 0, HLF: 0, CYMA: 0, MMS: 0, OTROS: 0, total: 0, auto: 0 };
      filas.push([sem, area, c.HES, c.HLF, c.CYMA, c.MMS, c.OTROS, c.total, c.auto,
        fmt_(ultima[area], tz, 'yyyy-MM-dd'), dh, alerta]);
    });
  });
  return filas;
}
