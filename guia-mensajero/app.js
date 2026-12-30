/* RouteIQ's Mensajería — Guía interactiva del Mensajero (Panel del Mensajero).
   JavaScript vanilla. Motor de audio dual:
   1) audio/paso-N.mp3 (edge-tts, es-MX-DaliaNeural) si el archivo existe;
   2) respaldo inmediato con window.speechSynthesis (es-MX);
   3) sin voz disponible o "Ver sin audio": reloj silencioso con el mismo ritmo.
   Las animaciones del simulador se sincronizan con la frase que se está narrando. */
(function () {
  'use strict';

  var TOTAL = 5;
  var CPS = 14;            // caracteres por segundo estimados para la voz (reloj silencioso y TTS)
  var PAUSA_ENTRE_PASOS = 1200;

  // Pronunciación para la voz (solo el texto que va al motor; en pantalla no cambia)
  var PRON = [
    [/RouteIQ's/g, 'Ráut ai kiús'],
    [/\bHLF\b/g, 'hache ele efe']
  ];

  var IC = function (n) { return '<svg class="ic"><use href="#i-' + n + '"></use></svg>'; };

  function cabecera(conCampana) {
    return '<div class="s-head"><span class="s-logo">RouteIQ\'s Mensajería</span>' +
      '<span style="display:flex;align-items:center;gap:8px"><span class="s-badge m-badge" data-k="badge">MENSAJERO</span>' +
      (conCampana ? '<span class="s-bell" data-k="bell">' + IC('bell') + '<b data-k="bellN">3</b></span>' : '') +
      '</span></div>';
  }
  function navInferior(activa, punto) {
    var it = [['home', 'Inicio', 'inicio'], ['file', 'Novedades', 'nov'], ['clock', 'Tiempo extra', 'te']];
    return '<div class="s-nav">' + it.map(function (x) {
      return '<span class="' + (x[2] === activa ? 'act' : '') + '">' + IC(x[0]) + x[1] +
        (x[2] === 'inicio' && punto ? '<i class="s-dot" data-k="navDot"></i>' : '') + '</span>';
    }).join('') + '</div>';
  }
  function sedes() {
    return '<div class="sedes-band" data-k="sedes">' + IC('pin') + '<span>Operativo en: <b>HES, HLF</b></span></div>';
  }
  function bu(u) { return '<span class="bu bu-' + u.toLowerCase() + '">' + u + '</span>'; }

  /* ===================== PASOS ===================== */
  var STEPS = [
    {
      title: 'Regístrate por primera vez y elige tu unidad base',
      text: 'Es una plataforma nueva: crea tu cuenta como Mensajero con tus datos, tu expediente y tu unidad de negocio base. Coordinación la aprueba y vincula tu ficha.',
      tipHead: 'Tip',
      tip: 'Instala la app en tu celular: en Safari, Compartir y "Agregar a inicio"; en Chrome, Menú e "Instalar app".',
      voz: [
        "Bienvenido al Panel del Mensajero de RouteIQ's Mensajería.",
        'Como es una plataforma nueva, regístrate por primera vez como mensajero: escribe tu nombre, tu correo o teléfono, y llena tu expediente.',
        'Elige tu unidad de negocio base: HES, HLF, CYMA UNIMED, MMS u Otros; si es Otros, escribe cuál.',
        'Coordinación aprueba tu cuenta y la vincula con tu ficha; no tienes que buscar tu nombre en ninguna lista.',
        'Instala la app en la pantalla de inicio de tu celular, y en Inicio revisa la franja Operativo en, con las sedes donde trabajas hoy.'
      ],
      scene: function () {
        return '<div class="s-wrap" data-k="reg"><div class="s-body s-reg">' +
          '<p class="s-title">Registro por primera vez</p>' +
          '<div class="s-row"><span class="s-seg" data-k="tSol">Solicitante</span><span class="s-seg" data-k="tMsj">Mensajero</span></div>' +
          '<div><p class="s-label">Nombre completo</p><div class="s-input" data-k="nom"><span class="ph">Nombre y apellido</span></div></div>' +
          '<div><p class="s-label">Correo o teléfono</p><div class="s-input" data-k="cor"><span class="ph">nombre@correo.com o 10 dígitos</span></div></div>' +
          '<div data-k="ub"><p class="s-label">Unidad de negocio base</p><div class="ub-grid">' +
          '<span class="s-seg" data-k="uHES">HES</span><span class="s-seg" data-k="uHLF">HLF</span><span class="s-seg" data-k="uCYMA">CYMA / UNIMED</span>' +
          '<span class="s-seg" data-k="uMMS">MMS</span><span class="s-seg" data-k="uOTROS">Otros</span></div>' +
          '<div class="s-input" data-k="otro" hidden style="margin-top:6px"><span class="ph">Especifica cuál (ej. BR)</span></div></div>' +
          '<div class="s-card exp-card" data-k="exp"><span class="s-check"><i data-k="chkExp"></i>Expediente: emergencia, licencia y foto</span></div>' +
          '<div class="s-btn" data-k="env">' + IC('arrow') + 'Enviar registro</div>' +
          '<p class="s-note" data-k="pend" hidden>Cuenta en revisión: Coordinación la aprueba y vincula tu ficha.</p>' +
          '</div></div>' +
          '<div class="s-sheet" data-k="sheet"><h4>' + IC('share') + 'Agregar a pantalla de inicio</h4>' +
          '<p><b>iPhone (Safari):</b> Compartir, luego "Agregar a inicio".</p>' +
          '<p><b>Android (Chrome):</b> Menú, luego "Instalar app".</p></div>';
      },
      cues: [
        [1, 0.04, function (a) { a.tap('tMsj', function () { a.cls('tMsj', 'sel', true); }); }],
        [1, 0.30, function (a) { a.tapType('nom', 'Edgar Salinas'); }],
        [1, 0.58, function (a) { a.tapType('cor', 'edgar@correo.com'); }],
        [1, 0.86, function (a) { a.tap('exp', function () { a.on('chkExp'); a.hl('exp'); }); }],
        [2, 0.02, function (a) { a.hl('ub'); }],
        [2, 0.18, function (a) { a.tap('uHLF', function () { a.unidad('HLF'); }); }],
        [2, 0.62, function (a) { a.tap('uOTROS', function () { a.unidad('OTROS'); a.after(500, function () { a.type('otro', 'BR'); }); }); }],
        [3, 0.00, function (a) { a.tap('uHLF', function () { a.unidad('HLF'); }); }],
        [3, 0.30, function (a) { a.tap('env', function () { a.show('pend'); a.hl('pend'); }); }],
        [4, 0.02, function (a) { a.unhl(); a.cursorOff(); a.on('sheet'); }],
        [4, 0.12, function (a) { a.hl('sheet'); }],
        [4, 0.45, function (a) { a.off('sheet'); a.irInicio(); a.after(400, function () { a.hl('sedes'); }); }],
        [4, 0.82, function (a) { a.hl('card1'); }]
      ]
    },
    {
      title: 'Regla de salida y códigos 52, 58 y 59',
      text: 'Marca cada avance de tu vuelta: 52 Enterado, 58 En ruta y 59 Terminada.',
      tipHead: 'Regla clave',
      tip: 'Si tienes 1 sola vuelta en espera, aguarda máximo 15 min y sal. No esperes a juntar las 3.',
      voz: [
        'Ahora, la regla de salida.',
        'Si tienes una sola vuelta en espera, aguarda máximo quince minutos y sal; no esperes a juntar las tres.',
        'Cuando veas una vuelta nueva, marca cincuenta y dos, enterado.',
        'Al salir, marca cincuenta y ocho, en ruta; eso libera tu cola de salida.',
        'Al terminar, marca cincuenta y nueve, terminada; eso libera tu bloque de treinta minutos y te pide el resultado real.',
        'Si Coordinación te asignó un vehículo, lo verás en la tarjeta de la vuelta.'
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(false) + '<div class="s-body">' +
          '<p class="s-note amber" data-k="ley">' + IC('clock') + ' <b>Regla de salida:</b> si tienes 1 sola vuelta, espera máximo 15 min y sal. No esperes a juntar las 3. (Cada vuelta bloquea 30 min; marca 58 al salir y 59 al terminar.)</p>' +
          '<div class="s-card cola" data-k="cola"><div class="t"><span>Tu cola de salida</span><span data-k="colaE" style="color:#b45309">Espera máx. 15 min</span></div>' +
          '<div class="bar"><i class="on" data-k="colaB"></i><i></i><i></i></div>' +
          '<span class="n" data-k="colaN"><b style="color:#0f172a">1 de 3</b> vueltas en espera de salida</span></div>' +
          '<div class="v-card bu-l-hes" data-k="vc"><div class="v-top"><b>MSJ-301226-012</b>' + bu('HES') + '</div>' +
          '<div class="v-m">10:30 · Compras<br>Destino: Banco, sucursal Centro</div>' +
          '<div class="veh" data-k="veh" hidden>' + IC('truck') + 'Vehículo asignado: Nissan Urban</div>' +
          '<div class="code-row"><span class="s-seg" data-k="c52">52 Enterado</span><span class="s-seg" data-k="c58">58 En ruta</span><span class="s-seg" data-k="c59">59 Terminada</span></div>' +
          '<span class="st-pill" data-k="st">Asignada</span>' +
          '<div class="res" data-k="res" hidden><b>Resultado real</b><span class="s-seg sel">Completada</span><small>Bloque de 30 min liberado</small></div>' +
          '</div>' +
          '</div>' + navInferior('inicio') + '</div>';
      },
      cues: [
        [0, 0.20, function (a) { a.hl('ley'); }],
        [1, 0.10, function (a) { a.pulse('ley'); }],
        [1, 0.62, function (a) { a.move('cola'); a.hl('cola'); }],
        [2, 0.10, function (a) { a.unhl(); a.tap('c52', function () { a.codigo(52); }); }],
        [3, 0.05, function (a) { a.tap('c58', function () { a.codigo(58); a.hl('cola'); }); }],
        [4, 0.05, function (a) { a.unhl(); a.tap('c59', function () { a.codigo(59); }); }],
        [4, 0.68, function (a) { a.hl('res'); }],
        [5, 0.05, function (a) { a.hide('res'); a.show('veh'); a.move('veh'); a.hl('veh'); }]
      ]
    },
    {
      title: 'Bolsa de vueltas de tus sedes',
      text: 'En turno, Inicio te muestra las vueltas sin asignar de tus sedes activas para que tomes una con un toque.',
      tipHead: 'Tip',
      tip: 'Solo aparece cuando estás en turno y únicamente con vueltas de tus sedes activas.',
      voz: [
        'Ahora, la Bolsa de vueltas.',
        'Cuando estás en turno, en Inicio aparece: Bolsa de vueltas disponible, tus sedes.',
        'Solo verás vueltas sin asignar de tus sedes activas de hoy.',
        'Toca Tomar vuelta y queda asignada a ti; Coordinación y el área lo ven al instante.',
        'Si tu cola está llena o tu horario está ocupado, el botón se desactiva y te dice por qué.'
      ],
      scene: function () {
        var item = function (k, u, area, dest, hora, prio) {
          return '<div class="b-item bu-l-' + u.toLowerCase() + '" data-k="' + k + '"><div class="v-top"><b>' + hora + ' · ' + area + '</b>' + bu(u) + '</div>' +
            '<div class="v-m">' + dest + ' · Prioridad ' + prio + '</div>' +
            '<div class="s-btn" data-k="' + k + 'b">' + IC('plus') + 'Tomar vuelta</div></div>';
        };
        return '<div class="s-wrap">' + cabecera(false) + '<div class="s-body">' + sedes() +
          '<div class="s-card bolsa" data-k="bolsa"><p class="b-h">' + IC('inbox') + 'Bolsa de vueltas disponible (tus sedes)</p>' +
          item('b1', 'HES', 'Laboratorio', 'Laboratorio externo', '11:00', 'media') +
          item('b2', 'HLF', 'Compras', 'Paquetería, sucursal Centro', '12:30', 'baja') +
          '</div>' +
          '<div class="v-card bu-l-hes" data-k="mia" hidden><div class="v-top"><b>MSJ-301226-019</b>' + bu('HES') + '</div>' +
          '<div class="v-m">11:00 · Laboratorio<br>Tomada de la Bolsa · Asignada a ti</div></div>' +
          '</div>' + navInferior('inicio') + '</div>';
      },
      cues: [
        [0, 0.20, function (a) { a.hl('bolsa'); }],
        [1, 0.40, function (a) { a.pulse('bolsa'); }],
        [2, 0.05, function (a) { a.hl('sedes'); }],
        [2, 0.60, function (a) { a.hl('b1'); }],
        [3, 0.05, function (a) { a.tap('b1b', function () { a.tomar(); }); }],
        [3, 0.55, function (a) { a.hl('mia'); }],
        [4, 0.05, function (a) { a.cursorOff(); a.sinEspacio(); a.hl('b2'); }]
      ]
    },
    {
      title: 'Chat del folio y notificaciones',
      text: 'El punto rojo en Chat y en la pestaña Inicio indica un mensaje nuevo del área o de Coordinación.',
      tipHead: 'Tip',
      tip: 'Responde dentro del chat de la vuelta: ahí quedan las indicaciones y los cambios. La campana guarda tus notificaciones de los últimos 15 días.',
      voz: [
        'Ahora, el chat de cada vuelta.',
        'Cuando el área o Coordinación te escribe, verás un punto rojo en Chat y en la pestaña Inicio.',
        'Ábrelo para ver el chat de la vuelta, y responde ahí mismo.',
        'La campana de notificaciones guarda tus asignaciones y mensajes de los últimos quince días.'
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(true) + '<div class="s-body">' +
          '<div class="v-card bu-l-hes" data-k="vc"><div class="v-top"><b>MSJ-301226-012</b>' + bu('HES') + '</div>' +
          '<div class="v-m">10:30 · Compras<br>Destino: Banco, sucursal Centro</div>' +
          '<div class="s-btn out chat-b" data-k="chat">' + IC('chat') + 'Chat<i class="s-dot" data-k="chatDot"></i></div></div>' +
          '</div>' + navInferior('inicio', true) +
          '<div class="chatp" data-k="chatp"><div class="chatp-h">' + IC('chat') + 'Chat de la vuelta · MSJ-301226-012</div>' +
          '<div class="chatp-b" data-k="msgs"><div class="msg"><small>Compras · Área</small>Recoge el sobre en ventanilla 3, por favor.</div></div>' +
          '<div class="chatp-f"><div class="s-input" data-k="cin"><span class="ph">Escribe un mensaje</span></div><span class="s-btn send" data-k="send">' + IC('arrow') + '</span></div></div>' +
          '<div class="notif" data-k="notif"><h5>Notificaciones (últimos 15 días)</h5>' +
          '<p>Nueva vuelta asignada: MSJ-301226-012 · Compras.</p>' +
          '<p>Nuevo mensaje en el chat de MSJ-301226-012.</p>' +
          '<small>Marcar todas como leídas</small></div>' +
          '</div>';
      },
      cues: [
        [1, 0.10, function (a) { a.on('chatDot'); a.on('navDot'); a.move('chat'); }],
        [1, 0.60, function (a) { a.hl('chat'); }],
        [2, 0.02, function (a) { a.unhl(); a.tap('chat', function () { a.off('chatDot'); a.off('navDot'); a.on('chatp'); }); }],
        [2, 0.38, function (a) { a.tapType('cin', 'Enterado, voy en camino.'); }],
        [2, 0.92, function (a) { a.tap('send', function () { a.enviar('Enterado, voy en camino.'); }); }],
        [3, 0.00, function (a) { a.off('chatp'); a.after(900, function () { a.off('chatp'); }); a.on('bellN'); }],
        [3, 0.18, function (a) { a.tap('bell', function () { a.on('notif'); }); }]
      ]
    },
    {
      title: 'Etapa de prueba: mantén la app abierta en tu turno',
      text: 'Durante la etapa de prueba, de 2 a 3 semanas, mantén la app abierta mientras estés en turno.',
      tipHead: 'Importante',
      tip: 'Aún no suenan alertas con la pantalla bloqueada: mantén la app abierta y revisa tus vueltas y el chat.',
      voz: [
        'Por último, un aviso importante.',
        'Por el momento el sistema estará en etapa de prueba, de dos a tres semanas.',
        'Como todavía no suenan alertas con la pantalla bloqueada, mantén la app abierta durante tu turno.',
        'Mantente al pendiente de tus vueltas y del chat dentro de la plataforma.',
        "Toca Ir a RouteIQ's Mensajería para empezar."
      ],
      scene: function () {
        return '<div class="s-wrap">' + cabecera(true) + '<div class="s-body">' + sedes() +
          '<div class="s-card turno" data-k="turno"><span class="dot-g"></span><span><b>En turno</b><br><span class="s-sub2">Tu ubicación se comparte solo con Coordinación.</span></span></div>' +
          '<div class="s-card pant" data-k="pant">' + IC('info') + '<span><b>Pantalla activa</b><br><span class="s-sub2">Deja la app abierta: aún no hay alertas con el celular bloqueado.</span></span></div>' +
          '<div class="v-card bu-l-hes" data-k="mvs"><div class="v-top"><b>Mis vueltas de hoy</b>' + bu('HES') + '</div>' +
          '<div class="v-m">2 asignadas · 1 en circuito · Chat al día</div></div>' +
          '<div class="fin-card" data-k="fin" hidden><b>Etapa de prueba (2 a 3 semanas).</b> Mantén la app abierta durante tu turno y está al pendiente de tus vueltas y del chat.</div>' +
          '</div>' + navInferior('inicio') + '</div>';
      },
      cues: [
        [0, 0.20, function (a) { a.hl('turno'); }],
        [1, 0.05, function (a) { a.show('fin'); a.hl('fin'); }],
        [2, 0.10, function (a) { a.hl('pant'); a.pulse('pant'); }],
        [3, 0.10, function (a) { a.hl('mvs'); }],
        [4, 0.00, function (a) { a.cursorOff(); a.finalCTA(); a.after(600, function () { a.hl('fin'); }); }]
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
    unidad: function (u) {
      ['HES', 'HLF', 'CYMA', 'MMS', 'OTROS'].forEach(function (x) { api.cls('u' + x, 'sel', x === u); });
      if (u === 'OTROS') api.show('otro'); else api.hide('otro');
    },
    irInicio: function () {
      api.unhl();
      var sheet = q('sheet');
      var w = document.createElement('div');
      w.className = 's-wrap';
      w.innerHTML = cabecera(false) + '<div class="s-body">' +
        '<p class="s-title">Hola, Edgar</p>' + sedes() +
        '<div class="v-card bu-l-hes" data-k="card1"><div class="v-top"><b>MSJ-301226-012</b>' + bu('HES') + '</div>' +
        '<div class="v-m">10:30 · Compras<br>Destino: Banco, sucursal Centro</div></div>' +
        '<div class="v-card bu-l-hlf"><div class="v-top"><b>MSJ-301226-015</b>' + bu('HLF') + '</div>' +
        '<div class="v-m">12:00 · Laboratorio<br>Destino: Laboratorio externo</div></div>' +
        '</div>' + navInferior('inicio');
      var reg = q('reg');
      if (reg) reg.replaceWith(w);
      if (sheet) el.screen.appendChild(sheet);
    },
    codigo: function (c) {
      var orden = [52, 58, 59];
      orden.forEach(function (x) { api.cls('c' + x, 'sel', x <= c); });
      var st = q('st');
      if (st) st.textContent = c === 52 ? 'Enterado (52)' : c === 58 ? 'En ruta (58)' : 'Terminada (59)';
      if (st) st.className = 'st-pill' + (c === 58 ? ' ruta' : c === 59 ? ' fin' : ' ok');
      if (c >= 58) {
        api.cls('colaB', 'on', false);
        var n = q('colaN'); if (n) n.innerHTML = '<b style="color:#0f172a">0 de 3</b> vueltas en espera · cola liberada';
        var e = q('colaE'); if (e) { e.textContent = 'En ruta'; e.style.color = '#047a43'; }
      }
      if (c === 59) api.show('res');
    },
    tomar: function () {
      var b = q('b1');
      if (b) { b.classList.add('tomada'); var bt = q('b1b'); if (bt) { bt.textContent = 'Asignada a ti'; bt.classList.add('out'); } }
      api.after(700, function () { if (b) b.hidden = true; api.show('mia'); });
    },
    sinEspacio: function () {
      var bt = q('b2b');
      if (bt) { bt.textContent = 'Cola de salida llena (3 de 3): marca 58 al salir'; bt.classList.add('dis'); }
    },
    enviar: function (txt) {
      var m = q('msgs'); if (!m) return;
      var d = document.createElement('div'); d.className = 'msg mine';
      d.innerHTML = '<small>Tú · Mensajero</small>'; d.appendChild(document.createTextNode(txt));
      m.appendChild(d);
      var cin = q('cin'); if (cin) cin.innerHTML = '<span class="ph">Escribe un mensaje</span>';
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
