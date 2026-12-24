/* RouteIQ's Mensajería — Guía interactiva del solicitante.
   JavaScript vanilla. Motor de audio dual:
   1) audio/paso-N.mp3 (ElevenLabs) si el archivo existe;
   2) respaldo inmediato con window.speechSynthesis (es-MX);
   3) sin voz disponible o "Ver sin audio": reloj silencioso con el mismo ritmo.
   Las animaciones del simulador se sincronizan con la frase que se está narrando. */
(function () {
  'use strict';

  var TOTAL = 5;
  var CPS = 14;            // caracteres por segundo estimados para la voz (reloj silencioso y TTS)
  var PAUSA_ENTRE_PASOS = 1200;

  // Pronunciación para la voz del navegador (el texto en pantalla no cambia)
  var PRON = [
    [/RouteIQ's/g, 'Ráut ai kiús'],
    [/\bHLF\b/g, 'hache ele efe']
  ];

  var IC = function (n) { return '<svg class="ic"><use href="#i-' + n + '"></use></svg>'; };

  var PRIO_LEY = {
    alta: 'Urgente dentro del mismo día (menos de 2 horas). No aplica para vueltas programadas.',
    media: 'Dentro del mismo día, con 2 a 4 horas de anticipación.',
    baja: 'Puede esperar (más de 4 horas o programada para otro día).'
  };

  function cabecera(conCampana) {
    return '<div class="s-head"><span class="s-logo">RouteIQ\'s Mensajería</span>' +
      '<span style="display:flex;align-items:center;gap:8px"><span class="s-badge" data-k="badge">COMPRAS · HLF</span>' +
      (conCampana ? '<span class="s-bell" data-k="bell">' + IC('bell') + '<b data-k="bellN">2</b></span>' : '') +
      '</span></div>';
  }
  function navInferior(activa, punto) {
    var it = [['plus', 'Nueva solicitud', 'nueva'], ['list', 'Activas hoy', 'activas'], ['inbox', 'Buzón', 'buzon']];
    return '<div class="s-nav">' + it.map(function (x) {
      return '<span class="' + (x[2] === activa ? 'act' : '') + '">' + IC(x[0]) + x[1] +
        (x[2] === 'activas' && punto ? '<i class="s-dot" data-k="navDot"></i>' : '') + '</span>';
    }).join('') + '</div>';
  }

  /* ===================== PASOS ===================== */
  var STEPS = [
    {
      title: 'Acceso rápido y tu unidad automática',
      text: 'Entra con tu correo o teléfono y tu contraseña. Tu área y tu unidad aparecen fijas en la cabecera.',
      tipHead: 'Tip',
      tip: 'Agrega la app a la pantalla de inicio: en Safari, Compartir y "Agregar a inicio"; en Chrome, Menú e "Instalar app".',
      voz: [
        "Bienvenido a RouteIQ's Mensajería.",
        'Entra con tu correo o tu número de teléfono y tu contraseña; toca el ojo para verla y confirmar que está bien escrita.',
        'Tu área y tu unidad se toman directo de tu cuenta y aparecen fijas arriba, por ejemplo: Compras, HLF.',
        'Para entrar más rápido, agrega la app a la pantalla de inicio de tu celular desde Safari o Chrome.'
      ],
      scene: function () {
        return '<div class="s-wrap" data-k="login"><div class="s-login">' +
          '<div class="lg"><i>' + IC('pin') + '</i><b>RouteIQ\'s Mensajería</b></div>' +
          '<div><p class="s-label">Correo o teléfono</p><div class="s-input" data-k="user"><span class="ph">Tu correo o 10 dígitos</span></div></div>' +
          '<div><p class="s-label">Contraseña</p><div class="s-input" data-k="pass"><span class="ph">Contraseña</span></div>' +
          '</div><div class="s-btn" data-k="entrar">Entrar</div>' +
          '<p class="s-legend">¿Primera vez? Usa "Registro por primera vez" y espera la aprobación de Coordinación.</p>' +
          '</div></div>' +
          '<div class="s-sheet" data-k="sheet"><h4>' + IC('share') + 'Agregar a pantalla de inicio</h4>' +
          '<p><b>iPhone (Safari):</b> Compartir, luego "Agregar a inicio".</p>' +
          '<p><b>Android (Chrome):</b> Menú, luego "Instalar app".</p></div>';
      },
      cues: [
        [1, 0.02, function (a) { a.tapType('user', '55 1234 5678'); }],
        [1, 0.40, function (a) { a.tapType('pass', '••••••••'); }],
        [1, 0.75, function (a) { a.tap('eye', function () { a.verClave(); }); }],
        [2, 0.00, function (a) { a.tap('entrar', function () { a.irInicio(); }); }],
        [2, 0.35, function (a) { a.hl('badge'); }],
        [3, 0.05, function (a) { a.unhl(); a.cursorOff(); a.on('sheet'); }],
        [3, 0.35, function (a) { a.hl('sheet'); }]
      ]
    },
    {
      title: 'Revisa Disponibilidad y el circuito de salida',
      text: 'Consulta el calendario privado de tu unidad y cuántas vueltas esperan salida con tu mensajero.',
      tipHead: 'Regla clave',
      tip: 'Espera máxima de 15 min: el mensajero puede juntar hasta 3 vueltas (30 min c/u), pero si solo hay 1 espera máximo 15 min y sale.',
      voz: [
        'Antes de pedir, revisa Disponibilidad.',
        'Es un calendario privado de tu unidad: solo ves la hora, el área, el mensajero y si la vuelta está registrada o agendada.',
        'Si tu mensajero también cubre otra sede, verás un bloque gris que dice: horario ocupado.',
        'La tarjeta del circuito te dice cuántas vueltas esperan salida; por ejemplo, una de tres.',
        'Cada vuelta toma aproximadamente treinta minutos, y el mensajero junta hasta tres antes de salir.',
        'Ojo con esta regla: aunque el mensajero puede juntar hasta tres vueltas antes de salir, si solo hay una vuelta en espera no se queda parado. Aguarda máximo quince minutos y sale a hacerla.'
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(false) + '<div class="s-body">' +
          '<div data-k="tit"><p class="s-title">Disponibilidad</p><p class="s-sub" style="margin-top:2px">Hoy · Solo tu unidad (HLF)</p></div>' +
          '<div class="cal-day">' +
          '<div class="cal-it own" data-k="r1"><span class="h">09:00</span><span class="c"><b>Compras</b>Humberto<br><span class="tag">Vuelta registrada</span></span></div>' +
          '<div class="cal-it busy" data-k="r2"><span class="h">10:30</span><span class="c">Horario ocupado</span></div>' +
          '<div class="cal-it own" data-k="r3"><span class="h">12:00</span><span class="c"><b>Laboratorio</b>Humberto<br><span class="tag ag">Vuelta agendada</span></span></div>' +
          '</div>' +
          '<div class="s-card cola" data-k="cola"><div class="t"><span>Humberto</span><span style="color:#047a43">En turno</span></div>' +
          '<div class="bar"><i class="on"></i><i></i><i></i></div>' +
          '<span class="n"><b style="color:#0f172a">1 de 3</b> vueltas en espera de salida</span></div>' +
          '<p class="s-note" data-k="ley">Cada vuelta toma aprox. 30 min. El mensajero junta hasta 3 vueltas antes de salir (circuito).</p>' +
          '<p class="s-note amber" data-k="ley15">' + IC('clock') + ' Espera máxima de 15 min: con 1 sola vuelta en espera, el mensajero sale.</p>' +
          '</div>' + navInferior('nueva') + '</div>';
      },
      cues: [
        [0, 0.20, function (a) { a.hl('tit'); }],
        [1, 0.10, function (a) { a.move('r1'); a.hl('r1'); }],
        [1, 0.62, function (a) { a.move('r3'); a.hl('r3'); }],
        [2, 0.10, function (a) { a.move('r2'); a.hl('r2'); }],
        [3, 0.05, function (a) { a.move('cola'); a.hl('cola'); }],
        [3, 0.55, function (a) { a.pulse('cola'); }],
        [4, 0.05, function (a) { a.cursorOff(); a.hl('ley'); }],
        [5, 0.05, function (a) { a.hl('ley15'); }],
        [5, 0.55, function (a) { a.pulse('cola'); a.hl('cola'); }],
        [5, 0.85, function (a) { a.hl('ley15'); }]
      ]
    },
    {
      title: 'Llena tu solicitud: Hoy o Fecha futura',
      text: 'Elige la prioridad, escribe qué necesitas y el destino exacto; luego marca Hoy y la hora.',
      tipHead: 'Regla clave',
      tip: 'Si es para otro día o traslado foráneo, elige Fecha futura: pasa por autorización de Coordinación (y Alta se desactiva).',
      voz: [
        'Ahora llena tu solicitud.',
        'Elige la prioridad: alta, media o baja; debajo verás qué significa cada una.',
        'Escribe qué necesitas y el destino exacto.',
        'Si es para hoy, toca Hoy y elige la hora.',
        'Si es para otro día o es un traslado foráneo, elige Fecha futura: pasa por autorización de Coordinación y la prioridad alta se desactiva.'
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(false) + '<div class="s-body">' +
          '<p class="s-title">Nueva solicitud</p>' +
          '<div><p class="s-label">Prioridad</p><div class="s-row">' +
          '<span class="s-seg p-alta" data-k="alta">Alta</span><span class="s-seg p-media" data-k="media">Media</span><span class="s-seg p-baja" data-k="baja">Baja</span>' +
          '</div><p class="s-legend" data-k="ley">Elige una prioridad para ver su criterio.</p></div>' +
          '<div><p class="s-label">¿Qué necesitas?</p><div class="s-input" data-k="nec"><span class="ph">Describe la vuelta</span></div></div>' +
          '<div><p class="s-label">Destino exacto</p><div class="s-input" data-k="dest"><span class="ph">Lugar, banco, paquetería o dirección...</span></div></div>' +
          '<div><p class="s-label">Cuándo</p><div class="s-row">' +
          '<span class="s-seg" data-k="hoy">Hoy</span><span class="s-seg" data-k="fut">Fecha futura</span>' +
          '<span class="s-input" data-k="hora" style="justify-content:center"><span class="ph">--:--</span></span></div></div>' +
          '<div data-k="futBox" hidden style="display:flex;flex-direction:column;gap:6px">' +
          '<span class="s-check"><i data-k="chk"></i>Es traslado foráneo</span>' +
          '<span class="s-note">Requiere autorización previa de Coordinación (mensajero y vehículo).</span></div>' +
          '<div class="s-btn" data-k="btn">Ver mensajeros</div>' +
          '</div></div>';
      },
      cues: [
        [1, 0.22, function (a) { a.tap('alta', function () { a.prio('alta'); }); }],
        [1, 0.62, function (a) { a.tap('media', function () { a.prio('media'); }); }],
        [2, 0.00, function (a) { a.tapType('nec', 'Entregar facturas firmadas'); }],
        [2, 0.55, function (a) { a.tapType('dest', 'Paquetería, sucursal Centro'); }],
        [3, 0.05, function (a) { a.tap('hoy', function () { a.cls('hoy', 'sel', true); }); }],
        [3, 0.55, function (a) { a.tap('hora', function () { a.setInput('hora', '11:30'); }); }],
        [4, 0.20, function (a) { a.tap('fut', function () { a.futura(); }); }],
        [4, 0.62, function (a) { a.hl('alta'); }],
        [4, 0.86, function (a) { a.hl('btn'); }]
      ]
    },
    {
      title: 'Si la agenda está llena',
      text: 'Te mostramos el próximo horario disponible dentro del turno para que agendes con un toque.',
      tipHead: 'Regla clave',
      tip: 'Media o Baja: próximo horario o Autoservicio Vehicular. Alta urgente o sin mensajero en turno: Bolsa de Vueltas.',
      voz: [
        '¿Y si la agenda está llena?',
        'Cuando el mensajero ya está ocupado a esa hora, el sistema te muestra el próximo horario disponible dentro de su turno, y puedes agendar ahí con un solo toque.',
        'Si tu vuelta es media o baja, también puedes usar Autoservicio Vehicular.',
        'Si es alta y urgente, o no hay mensajero en turno, envíala a la Bolsa de Vueltas y Coordinación la asigna.'
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(false) + '<div class="s-body">' +
          '<p class="s-title">Nueva solicitud</p>' +
          '<div class="s-row" style="flex:none"><span class="s-seg p-media sel" data-k="pMedia">Media</span><span class="s-seg p-alta" data-k="pAlta">Alta</span>' +
          '<span class="s-input" style="justify-content:center">Hoy 11:30</span></div>' +
          '<div class="s-card" data-k="sat" style="display:flex;flex-direction:column;gap:8px;border-color:#f3d48a;background:#fffbeb">' +
          '<span class="sat-h">' + IC('clock') + 'Agenda llena en ese horario</span>' +
          '<span style="font-size:11px;color:#7c2d12;line-height:1.4">Humberto tiene su bloque ocupado a las 11:30. El espacio se libera cuando cierra su vuelta (59).</span>' +
          '<div class="prox" data-k="prox">Próximo horario disponible dentro de su turno:<br><b>12:30</b> con Humberto</div>' +
          '<div class="s-btn" data-k="agendar">Agendar en el próximo horario disponible (12:30)</div>' +
          '<div class="s-btn out" data-k="auto">' + IC('truck') + 'Autoservicio Vehicular</div>' +
          '<div class="s-btn navy" data-k="bolsa" hidden>Enviar a Bolsa de Vueltas (avisa a Coordinación)</div>' +
          '</div>' +
          '<p class="s-legend" data-k="ley2">Media / Baja: próximo horario o Autoservicio Vehicular.</p>' +
          '</div></div>';
      },
      cues: [
        [0, 0.30, function (a) { a.hl('sat'); }],
        [1, 0.30, function (a) { a.move('prox'); a.hl('prox'); }],
        [1, 0.78, function (a) { a.tap('agendar', function () { a.pulse('agendar'); }); }],
        [2, 0.10, function (a) { a.move('auto'); a.hl('auto'); }],
        [3, 0.00, function (a) { a.unhl(); a.tap('pAlta', function () { a.modoAlta(); }); }],
        [3, 0.45, function (a) { a.move('bolsa'); a.hl('bolsa'); }]
      ]
    },
    {
      title: 'Seguimiento en vivo, chat y notificaciones',
      text: 'Sigue cada vuelta en Activas hoy: 52 Enterado, 58 En ruta y 59 Terminada.',
      tipHead: 'Tip',
      tip: 'El punto rojo en Chat directo indica un mensaje nuevo. La campana guarda tus notificaciones y se limpia cada 15 días.',
      voz: [
        'Sigue tu vuelta en Activas hoy.',
        'Verás: cincuenta y dos, enterado; cincuenta y ocho, en ruta; y cincuenta y nueve, terminada.',
        'Usa el chat directo; el punto rojo indica un mensaje nuevo.',
        'La campana guarda tus notificaciones, que se limpian cada quince días.',
        'Por el momento el sistema estará en etapa de prueba, de dos a tres semanas.',
        'Mantente al pendiente de tus vueltas y del chat dentro de la plataforma.'
      ],
      scene: function () {
        var h = function (k, cod, tx, sub, on) {
          return '<div class="hito' + (on ? ' on' : '') + '" data-k="' + k + '"><i></i><span class="tx"><b>' + cod + '</b> ' + tx + '<small>' + sub + '</small></span></div>';
        };
        return '<div class="s-wrap">' + cabecera(true) + '<div class="s-body">' +
          '<p class="s-title">Activas hoy</p>' +
          '<div class="act-card" data-k="card">' +
          '<div class="act-top"><b>MSJ-231226-004</b><span>HLF</span></div>' +
          '<div class="act-m">Humberto · Nissan Urban<br>Destino: Paquetería, sucursal Centro</div>' +
          '<div class="hitos">' +
          h('h0', '', 'Solicitada', '11:02', true) +
          h('h52', '52', 'Enterado', 'Tu mensajero ya la vio', false) +
          h('h58', '58', 'En ruta', 'Salió con tu vuelta', false) +
          h('h59', '59', 'Terminada', 'Entregada', false) +
          '</div>' +
          '<div class="s-btn out chat-b" data-k="chat">' + IC('chat') + 'Chat directo<i class="s-dot" data-k="chatDot"></i></div>' +
          '</div>' +
          '<div class="fin-card" data-k="fin" hidden><b>Etapa de prueba (2 a 3 semanas).</b> Mantente al pendiente de tus vueltas y del chat dentro de la plataforma.</div>' +
          '</div>' + navInferior('activas', true) +
          '<div class="notif" data-k="notif"><h5>Notificaciones (últimos 15 días)</h5>' +
          '<p>Tu vuelta MSJ-231226-004 fue asignada a Humberto.</p>' +
          '<p>Nuevo mensaje en el chat de MSJ-231226-004.</p>' +
          '<small>Marcar todas como leídas</small></div>' +
          '</div>';
      },
      cues: [
        [0, 0.20, function (a) { a.hl('card'); }],
        [1, 0.08, function (a) { a.unhl(); a.cls('h52', 'on', true); }],
        [1, 0.40, function (a) { a.cls('h58', 'on', true); }],
        [1, 0.74, function (a) { a.cls('h59', 'on', true); }],
        [2, 0.00, function (a) { a.cls('chatDot', 'on', true); a.cls('navDot', 'on', true); a.move('chat'); }],
        [2, 0.35, function (a) { a.hl('chat'); a.tap('chat'); }],
        [3, 0.00, function (a) { a.unhl(); a.cls('bellN', 'on', true); }],
        [3, 0.20, function (a) { a.tap('bell', function () { a.on('notif'); }); }],
        [4, 0.00, function (a) { a.cursorOff(); a.show('fin'); a.finalCTA(); a.after(900, function () { a.off('notif'); a.hl('fin'); }); }]
      ]
    }
  ];

  /* ===================== DOM ===================== */
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    welcome: $('welcome'), player: $('player'), segs: $('segs'), stepLabel: $('stepLabel'),
    prev: $('btnPrev'), play: $('btnPlay'), next: $('btnNext'), replay: $('btnReplay'), mute: $('btnMute'),
    explain: $('explain'), exNum: $('exNum'), exTitle: $('exTitle'), exText: $('exText'), tipHead: $('tipHead'), exTip: $('exTip'),
    exFinal: $('exFinal'), voiceState: $('voiceState'),
    phone: $('phone'), screen: $('screen'), cursor: $('cursor'), hlBox: $('hl')
  };

  // Precalcula frases, posiciones y cues globales (0..1) por paso
  STEPS.forEach(function (st) {
    var acc = 0;
    st.starts = st.voz.map(function (s) { var a = acc; acc += s.length + 1; return a; });
    st.lens = st.voz.map(function (s) { return s.length + 1; });
    st.total = acc;
    st.est = acc / CPS;
    st.gcues = st.cues.map(function (c) {
      return { at: (st.starts[c[0]] + c[1] * st.lens[c[0]]) / st.total, fn: c[2] };
    }).sort(function (x, y) { return x.at - y.at; });
  });

  /* ===================== ESTADO ===================== */
  var S = {
    i: 0, playing: false, muted: false, p: 0, ci: 0,
    src: null, audio: null, timer: null, tok: 0, autoT: null,
    t0: 0, pBase: 0, ttsK: 0, ttsStart: 0, ttsChar: 0, ttsGot: false,
    fx: [], hlK: null
  };
  var MP3 = [null, null, null, null, null];   // null = desconocido, true/false
  var TTS_OK = ('speechSynthesis' in window) && ('SpeechSynthesisUtterance' in window);
  var voz = null;

  // Sondeo silencioso de los MP3 (no reproduce nada)
  for (var k = 0; k < TOTAL; k++) {
    (function (i) {
      try {
        var a = new Audio();
        a.preload = 'metadata';
        a.addEventListener('loadedmetadata', function () { MP3[i] = true; });
        a.addEventListener('error', function () { MP3[i] = false; });
        a.src = 'audio/paso-' + (i + 1) + '.mp3';
      } catch (e) { MP3[i] = false; }
    })(k);
  }

  function elegirVoz() {
    if (!TTS_OK) return;
    var vs = window.speechSynthesis.getVoices() || [];
    var por = function (re) { return vs.filter(function (v) { return re.test(v.lang); }); };
    var mx = por(/^es[-_]MX/i), us = por(/^es[-_](US|419)/i), es = por(/^es/i);
    var lista = mx.length ? mx : (us.length ? us : es);
    // Prefiere voces naturales / en línea si existen
    voz = lista.filter(function (v) { return /natural|online|google/i.test(v.name); })[0] || lista[0] || null;
  }
  if (TTS_OK) {
    elegirVoz();
    window.speechSynthesis.addEventListener && window.speechSynthesis.addEventListener('voiceschanged', elegirVoz);
  }

  /* ===================== SIMULADOR (API de escena) ===================== */
  function q(k) { return el.screen.querySelector('[data-k="' + k + '"]'); }
  function later(fn, ms) { var t = setTimeout(fn, ms); S.fx.push(t); return t; }
  function clearFx() {
    S.fx.forEach(function (t) { clearTimeout(t); clearInterval(t); });
    S.fx = [];
  }
  function asegurarVisible(n) {
    var body = n.closest('.s-body');
    if (!body) return;
    var br = body.getBoundingClientRect(), er = n.getBoundingClientRect();
    if (er.bottom > br.bottom - 8) body.scrollTop += (er.bottom - br.bottom) + 12;
    else if (er.top < br.top) body.scrollTop -= (br.top - er.top) + 8;
  }
  function relRect(n) {
    var pr = el.phone.getBoundingClientRect(), r = n.getBoundingClientRect();
    return { x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height };
  }
  function moverCursor(n) {
    asegurarVisible(n);
    var r = relRect(n);
    el.cursor.classList.add('on');
    el.cursor.style.left = (r.x + r.w / 2 - 5) + 'px';
    el.cursor.style.top = (r.y + r.h / 2 - 3) + 'px';
  }
  function pintarHl() {
    var n = S.hlK && q(S.hlK);
    if (!n || n.hidden) { el.hlBox.classList.remove('on'); return; }
    asegurarVisible(n);
    var r = relRect(n), pad = 4;
    el.hlBox.style.left = (r.x - pad) + 'px';
    el.hlBox.style.top = (r.y - pad) + 'px';
    el.hlBox.style.width = (r.w + pad * 2) + 'px';
    el.hlBox.style.height = (r.h + pad * 2) + 'px';
    el.hlBox.classList.add('on');
  }

  var api = {
    move: function (k) { var n = q(k); if (n) moverCursor(n); },
    tap: function (k, fn) {
      var n = q(k); if (!n) return;
      moverCursor(n);
      later(function () {
        el.cursor.classList.remove('tap'); void el.cursor.offsetWidth; el.cursor.classList.add('tap');
        if (fn) fn();
      }, 720);
    },
    after: function (ms, fn) { later(fn, ms); },
    tapType: function (k, txt) { api.tap(k, function () { api.type(k, txt); }); },
    type: function (k, txt) {
      var n = q(k); if (!n) return;
      el.screen.querySelectorAll('.s-input.focus').forEach(function (x) { x.classList.remove('focus'); });
      n.classList.add('focus');
      var eye = n.querySelector('.s-eye');
      var i = 0, span = document.createElement('span');
      n.innerHTML = ''; n.appendChild(span);
      var caret = document.createElement('span'); caret.className = 'caret'; n.appendChild(caret);
      if (eye) n.appendChild(eye);
      var t = setInterval(function () {
        i++; span.textContent = txt.slice(0, i);
        if (i >= txt.length) { clearInterval(t); later(function () { n.classList.remove('focus'); caret.remove(); }, 500); }
      }, 55);
      S.fx.push(t);
    },
    setInput: function (k, txt) { var n = q(k); if (n) n.textContent = txt; },
    hl: function (k) { S.hlK = k; pintarHl(); },
    unhl: function () { S.hlK = null; el.hlBox.classList.remove('on'); },
    cursorOff: function () { el.cursor.classList.remove('on'); },
    cls: function (k, c, on) { var n = q(k); if (n) n.classList.toggle(c, !!on); },
    on: function (k) { api.cls(k, 'on', true); },
    off: function (k) { api.cls(k, 'on', false); },
    show: function (k) { var n = q(k); if (n) n.hidden = false; },
    hide: function (k) { var n = q(k); if (n) n.hidden = true; },
    pulse: function (k) { var n = q(k); if (!n) return; n.classList.remove('pulse'); void n.offsetWidth; n.classList.add('pulse'); },
    // --- acciones propias de cada escena ---
    verClave: function () {
      var n = q('pass'); if (!n) return;
      n.innerHTML = '<span>Clave2026</span>' + ojo(true);
    },
    irInicio: function () {
      api.unhl();
      var sheet = q('sheet');
      var w = document.createElement('div');
      w.className = 's-wrap';
      w.innerHTML = cabecera(false) + '<div class="s-body">' +
        '<p class="s-title">Hola, Compras</p><p class="s-sub" style="margin-top:2px">Tu área y unidad vienen de tu cuenta.</p>' +
        '<div class="s-card" style="display:flex;gap:10px;align-items:center">' + IC('cal') +
        '<span><b>Disponibilidad</b><br><span style="color:#5b6678;font-size:11px">Consulta la agenda de tu unidad</span></span></div>' +
        '<div class="s-btn">' + IC('plus') + 'Nueva solicitud</div>' +
        '</div>' + navInferior('nueva');
      var login = q('login');
      if (login) login.replaceWith(w);
      if (sheet) el.screen.appendChild(sheet);
    },
    prio: function (p) {
      ['alta', 'media', 'baja'].forEach(function (x) { api.cls(x, 'sel', x === p); });
      var l = q('ley'); if (l) l.textContent = PRIO_LEY[p];
    },
    futura: function () {
      api.cls('hoy', 'sel', false); api.cls('fut', 'sel', true);
      api.cls('alta', 'off', true);
      api.setInput('hora', '10:00');
      api.show('futBox'); api.cls('chk', 'on', true);
      var b = q('btn'); if (b) { b.textContent = 'Enviar a autorización de Coordinación'; b.classList.add('navy'); }
      var l = q('ley'); if (l) l.textContent = 'Alta no aplica en Fecha futura. ' + PRIO_LEY.media;
    },
    modoAlta: function () {
      api.cls('pMedia', 'sel', false); api.cls('pAlta', 'sel', true);
      api.hide('auto'); api.show('bolsa');
      var l = q('ley2'); if (l) l.textContent = 'Alta urgente o sin mensajero en turno: Bolsa de Vueltas.';
    },
    finalCTA: function () { mostrarFinal(true); }
  };
  function ojo(abierto) {
    return '<span class="s-eye" data-k="eye">' + IC(abierto ? 'eye-off' : 'eye') + '</span>';
  }

  /* ===================== RENDER DEL PASO ===================== */
  function mostrarFinal(v) {
    if (v && el.exFinal.hidden) { el.exFinal.hidden = false; }
    if (!v) el.exFinal.hidden = true;
  }
  function renderSegs() {
    var hs = el.segs.children;
    for (var j = 0; j < hs.length; j++) {
      var b = hs[j].querySelector('b');
      var w = j < S.i ? 100 : (j === S.i ? Math.round(S.p * 100) : 0);
      b.style.width = w + '%';
      hs[j].setAttribute('aria-selected', j === S.i ? 'true' : 'false');
    }
  }
  function renderPaso() {
    var st = STEPS[S.i];
    el.stepLabel.textContent = 'Paso ' + (S.i + 1) + ' de ' + TOTAL;
    el.exNum.textContent = 'Paso ' + (S.i + 1);
    el.exTitle.textContent = st.title;
    el.exText.textContent = st.text;
    el.tipHead.textContent = st.tipHead;
    el.exTip.textContent = st.tip;
    el.explain.style.animation = 'none'; void el.explain.offsetWidth; el.explain.style.animation = '';
    mostrarFinal(false);
    el.prev.disabled = S.i === 0;
    el.next.disabled = S.i === TOTAL - 1;
    clearFx();
    S.hlK = null;
    el.hlBox.classList.remove('on');
    el.cursor.classList.remove('on', 'tap');
    el.screen.innerHTML = st.scene();
    // El ojo de contraseña vive dentro del campo
    var pass = q('pass'); if (pass) pass.insertAdjacentHTML('beforeend', ojo(false));
    renderSegs();
  }

  /* ===================== MOTOR DE REPRODUCCIÓN ===================== */
  function estado(txt) { el.voiceState.textContent = txt || ''; }
  function pintarBotonPlay() {
    var on = S.playing;
    el.play.innerHTML = IC(on ? 'pause' : 'play') + '<span>' + (on ? 'Pausar' : (S.p >= 1 && S.i === TOTAL - 1 ? 'Repetir guía' : 'Reanudar')) + '</span>';
    el.play.setAttribute('aria-label', on ? 'Pausar' : 'Reanudar');
  }
  function pintarBotonMute() {
    el.mute.setAttribute('aria-pressed', S.muted ? 'true' : 'false');
    el.mute.innerHTML = IC(S.muted ? 'mute' : 'vol') + '<span>' + (S.muted ? 'Activar voz' : 'Silenciar') + '</span>';
    el.mute.setAttribute('aria-label', S.muted ? 'Activar voz' : 'Silenciar');
  }
  function dispararCues() {
    var g = STEPS[S.i].gcues;
    while (S.ci < g.length && g[S.ci].at <= S.p + 1e-6) {
      try { g[S.ci].fn(api); } catch (e) { /* una animación nunca detiene la guía */ }
      S.ci++;
    }
  }
  function detenerFuentes() {
    S.tok++;
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    if (S.audio) { try { S.audio.pause(); } catch (e) {} }
    if (TTS_OK) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }
  function tick() {
    var st = STEPS[S.i], p = S.p, now = Date.now();
    if (S.src === 'mp3' && S.audio) {
      if (S.audio.duration > 0 && isFinite(S.audio.duration)) p = S.audio.currentTime / S.audio.duration;
    } else if (S.src === 'tts') {
      var len = st.lens[S.ttsK];
      var dentro = S.ttsGot ? Math.min(len * 0.97, Math.max(S.ttsChar, (now - S.ttsStart) / 1000 * CPS)) : 0;
      p = (st.starts[S.ttsK] + dentro) / st.total;
    } else if (S.src === 'silent') {
      p = S.pBase + (now - S.t0) / 1000 / st.est;
      if (p >= 1) { finPaso(); return; }
    }
    S.p = Math.max(S.p, Math.min(p, 0.999));
    dispararCues();
    renderSegs();
  }
  function frasePara(p) {
    var st = STEPS[S.i], c = p * st.total, k = 0;
    for (var j = 0; j < st.starts.length; j++) if (st.starts[j] <= c + 0.5) k = j;
    return k;
  }
  function enrutar() {
    if (S.timer) clearInterval(S.timer);
    var i = S.i;
    if (!S.muted && MP3[i] === true) iniciarMp3();
    else if (!S.muted && TTS_OK) iniciarTts(frasePara(S.p));
    else iniciarSilencio();
    S.timer = setInterval(tick, 100);
  }
  function iniciarSilencio() {
    S.src = 'silent'; S.t0 = Date.now(); S.pBase = S.p;
    estado(S.muted ? 'Modo sin audio: la guía avanza sola al ritmo de la narración.' : '');
  }
  function iniciarMp3() {
    var i = S.i;
    S.src = 'mp3';
    if (!S.audio || S.audio._paso !== i) {
      var a = new Audio('audio/paso-' + (i + 1) + '.mp3');
      a._paso = i;
      a.addEventListener('ended', function () { if (S.audio === a && S.src === 'mp3') finPaso(); });
      a.addEventListener('error', function () {
        MP3[i] = false;
        if (S.audio === a && S.playing && S.src === 'mp3') { S.audio = null; detenerFuentes(); enrutar(); }
      });
      if (S.p > 0) a.addEventListener('loadedmetadata', function () { try { a.currentTime = S.p * a.duration; } catch (e) {} }, { once: true });
      S.audio = a;
    }
    var aud = S.audio;
    aud.muted = false;
    estado('Narración con voz profesional.');
    var pr = aud.play();
    if (pr && pr.catch) pr.catch(function () {
      if (S.audio === aud && S.playing && S.src === 'mp3') { MP3[i] = false; S.audio = null; detenerFuentes(); enrutar(); }
    });
  }
  function textoTts(t) { PRON.forEach(function (r) { t = t.replace(r[0], r[1]); }); return t; }
  function iniciarTts(k) {
    var st = STEPS[S.i], tok = ++S.tok;
    var synth = window.speechSynthesis;
    S.src = 'tts'; S.ttsK = k; S.ttsGot = false; S.ttsChar = 0;
    S.p = Math.min(S.p, st.starts[k] / st.total) || st.starts[k] / st.total;
    var txt = textoTts(st.voz[k]);
    var u = new SpeechSynthesisUtterance(txt);
    u.lang = (voz && voz.lang) || 'es-MX';
    if (voz) u.voice = voz;
    u.rate = 1.02; u.pitch = 1;
    u.onstart = function () { if (tok !== S.tok) return; S.ttsGot = true; S.ttsStart = Date.now(); estado(voz ? 'Narración con la voz de tu navegador (' + voz.lang + ').' : 'Narración con la voz de tu navegador.'); };
    u.onboundary = function (e) { if (tok !== S.tok || !e || typeof e.charIndex !== 'number') return; S.ttsChar = e.charIndex / txt.length * st.lens[k]; };
    u.onend = function () {
      if (tok !== S.tok) return;
      if (k + 1 < st.voz.length) { S.p = Math.max(S.p, st.starts[k + 1] / st.total); iniciarTts(k + 1); }
      else finPaso();
    };
    u.onerror = function (e) {
      if (tok !== S.tok) return;
      if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
      sinVoz();
    };
    var hablar = function () { if (tok !== S.tok) return; try { synth.speak(u); } catch (e) { sinVoz(); } };
    if (synth.speaking || synth.pending) { synth.cancel(); later(hablar, 60); } else hablar();
    // Vigilante: si la voz no arranca, la guía sigue sin audio (nunca se queda congelada)
    later(function () { if (tok === S.tok && !S.ttsGot && S.src === 'tts') sinVoz(); }, 3500);
  }
  function sinVoz() {
    TTS_OK = false;
    S.tok++;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    iniciarSilencio();
    estado('Tu navegador no tiene voz disponible; la guía continúa sin audio.');
  }
  function finPaso() {
    detenerFuentes();
    S.p = 1;
    dispararCues();
    renderSegs();
    if (S.i < TOTAL - 1) {
      if (S.playing) S.autoT = setTimeout(function () { irPaso(S.i + 1); }, PAUSA_ENTRE_PASOS);
    } else {
      S.playing = false;
      mostrarFinal(true);
    }
    pintarBotonPlay();
  }
  function irPaso(i) {
    if (i < 0 || i >= TOTAL) return;
    clearTimeout(S.autoT);
    detenerFuentes();
    S.audio = null;
    S.i = i; S.p = 0; S.ci = 0; S.src = null;
    renderPaso();
    if (S.playing) enrutar();
    else if (i === TOTAL - 1) mostrarFinal(true);
    pintarBotonPlay();
  }
  function reproducir() {
    if (S.playing) return;
    if (S.p >= 1) { S.playing = true; irPaso(S.i === TOTAL - 1 ? 0 : S.i + 1); return; }
    S.playing = true;
    enrutar();
    pintarBotonPlay();
  }
  function pausar() {
    if (!S.playing) return;
    S.playing = false;
    clearTimeout(S.autoT);
    detenerFuentes();
    pintarBotonPlay();
    estado('En pausa.');
  }

  /* ===================== EVENTOS ===================== */
  for (var s = 0; s < TOTAL; s++) {
    (function (j) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pseg'; b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', 'Ir al paso ' + (j + 1));
      b.innerHTML = '<i><b></b></i>';
      b.addEventListener('click', function () { irPaso(j); });
      el.segs.appendChild(b);
    })(s);
  }

  function comenzar(conVoz) {
    S.muted = !conVoz;
    el.welcome.hidden = true;
    el.player.hidden = false;
    window.scrollTo(0, 0);
    pintarBotonMute();
    S.playing = true;
    irPaso(0);
  }
  $('btnStartVoice').addEventListener('click', function () { comenzar(true); });
  $('btnStartSilent').addEventListener('click', function () { comenzar(false); });
  el.prev.addEventListener('click', function () { irPaso(S.i - 1); });
  el.next.addEventListener('click', function () { irPaso(S.i + 1); });
  el.replay.addEventListener('click', function () { S.playing = true; irPaso(S.i); });
  el.play.addEventListener('click', function () { if (S.playing) pausar(); else reproducir(); });
  el.mute.addEventListener('click', function () {
    S.muted = !S.muted;
    pintarBotonMute();
    if (!S.muted && !TTS_OK && ('speechSynthesis' in window)) TTS_OK = true; // reintenta la voz a petición del usuario
    if (!S.playing) return;
    if (S.src === 'mp3' && S.audio) { S.audio.muted = S.muted; estado(S.muted ? 'Audio silenciado.' : 'Narración con voz profesional.'); return; }
    detenerFuentes();
    enrutar();
  });
  document.addEventListener('keydown', function (e) {
    if (el.player.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') irPaso(S.i + 1);
    else if (e.key === 'ArrowLeft') irPaso(S.i - 1);
    else if (e.key === ' ' && !/^(BUTTON|A|INPUT)$/.test((e.target && e.target.tagName) || '')) {
      e.preventDefault(); if (S.playing) pausar(); else reproducir();
    }
  });
  window.addEventListener('resize', function () { if (S.hlK) pintarHl(); });
  window.addEventListener('pagehide', function () { detenerFuentes(); });

  // Expuesto solo para pruebas automatizadas
  window.__guia = { S: S, STEPS: STEPS, irPaso: irPaso, MP3: MP3 };
})();
