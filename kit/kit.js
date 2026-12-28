// lab-kit · kit.js
// Shared behaviour of the labs: language, theme, settings menu, info dialog, slider guard, number inputs,
// toast, storage, colours for canvas, service worker and install. See DESIGN.md §5–8, §14–15.
// Generated copy in each app: edit lab-kit/kit/kit.js, then run tools/sync-kit.mjs.

import { hasMovingPictures, setupStage, stageToast } from "./stage.js";

export const KIT_VERSION = "1.6.0";

// ---------- kit strings ----------
const KIT_STRINGS = {
  it: {
    "kit.info": "Informazioni",
    "kit.settings": "Impostazioni",
    "kit.lang": "Lingua",
    "kit.theme": "Tema",
    "kit.sound": "Suoni",
    "kit.sound.on": "Attivi",
    "kit.sound.off": "Spenti",
    "kit.haptic": "Vibrazione",
    "kit.haptic.on": "Attiva",
    "kit.haptic.off": "Spenta",
    "kit.pictures": "Anteprime animate",
    "kit.pictures.on": "Attive",
    "kit.pictures.off": "Ferme",
    "kit.theme.auto": "Auto",
    "kit.theme.light": "Chiaro",
    "kit.theme.dark": "Scuro",
    "kit.install": "Installa l'app",
    "kit.installed": "App installata",
    "kit.updated": "Nuova versione pronta: ricarica la pagina",
    "kit.offline": "Pronta anche offline",
    "kit.close": "Chiudi",
    "kit.scrub": "Trascina un numero di lato, o toccalo per scriverlo.",
    "kit.tools": "Strumenti",
    "kit.views": "Viste",
    "kit.console": "Comandi",
    "kit.shown": "Cosa si vede",
    "kit.others": "Altre {n}",
    "kit.less": "Mostra meno",
    "kit.show": "Mostra",
    "kit.fold": "Riduci i riquadri",
    "kit.unfold": "Apri i riquadri",
    "kit.wide": "Allarga la vista",
    "kit.narrow": "Riapri il pannello",
    "kit.guide": "Guida",
    "kit.guide.try": "Prova",
    "kit.guide.size": "{n} passi, {m} minuti",
    "kit.guide.start": "Comincia la guida",
    "kit.guide.at": "{i} di {n}",
    "kit.guide.done": "Fatto",
    "kit.guide.close": "Chiudi la guida",
    "kit.guide.next": "Avanti",
    "kit.guide.again": "Rivedi",
    "kit.guide.show": "Fammi vedere",
    "kit.guide.free": "Esplora da qui",
    "kit.guide.mine": "Torna a com'era",
    "kit.guide.wait": "Guarda che cosa succede…",
    "kit.badNumber": "Numero non valido: usa per esempio 0,5 oppure -2,25",
    "kit.privacy": "Tutto avviene su questo dispositivo: nessun dato viene inviato.",
    "kit.privacyLive": "Tutto avviene su questo dispositivo. Solo se premi «Dal vivo» i movimenti e lo stato del laboratorio arrivano, cifrati, a chi ha il codice.",
    "kit.license": "Licenza MIT",
    "kit.more": "Altri laboratori",
    "kit.home": "Tutti i laboratori",
    "kit.xr.menu": "Menu", "kit.xr.play": "Avvia", "kit.xr.pause": "Pausa", "kit.xr.reset": "Azzera", "kit.xr.undo": "Annulla",
    "kit.xr.window": "Finestra", "kit.xr.recentre": "Centra", "kit.xr.labs": "Laboratori", "kit.xr.exit": "Esci", "kit.xr.hold": "tieni",
    "kit.xr.labsXR": "Laboratori XR", "kit.xr.allLabs": "Tutti i lab", "kit.xr.here": "sei qui", "kit.xr.ar": "Entra in AR", "kit.xr.vr": "Entra in VR",
    "kit.xr.leave": "Esci da XR", "kit.xr.headset": "Apri nel visore", "kit.xr.fail": "Non è stato possibile avviare la sessione: {msg}",
    "kit.xr.resume": "Continua nel visore", "kit.xr.stay": "Resta sulla pagina",
    "kit.xr.follow": "Segui visore", "kit.xr.unfollow": "Scollega", "kit.xr.pair": "Collega il visore con USB-C", "kit.xr.pairNote": "Oppure collega il visore a questo computer con un cavo USB-C e seguilo da qui.", "kit.xr.pov": "1ª persona", "kit.xr.third": "3ª persona",
    "kit.xr.connecting": "Connessione USB…", "kit.xr.allow": "Conferma «Consenti debug USB» nel visore",
    "kit.xr.waiting": "In attesa del visore in AR/VR…", "kit.xr.live": "In diretta dal visore",
    "kit.xr.usbFail": "Connessione USB non riuscita: {msg}", "kit.xr.usbBusy": "Porta USB occupata: chiudi Meta Quest Developer Hub, adb o un'altra scheda",
    "kit.xr.usbDropped": "Connessione USB interrotta ({msg})", "kit.xr.usbYielded": "Visore passato a un'altra finestra di Labs",
    "kit.xr.liveBtn": "Dal vivo", "kit.xr.liveTip": "Condividi o segui un visore attraverso la rete", "kit.xr.share": "Condividi questa vista",
    "kit.xr.shareNote": "Chi ha il codice vede quello che fai in AR o in VR, dal proprio computer, tablet o telefono.",
    "kit.xr.joinNote": "Per seguire un visore scrivi il suo codice:", "kit.xr.join": "Segui", "kit.xr.code": "Codice",
    "kit.xr.liveJoin": "Per seguire: inquadra il QR, oppure apri questo laboratorio, premi «Dal vivo» e scrivi il codice.",
    "kit.xr.watching": "Collegati: {n}", "kit.xr.netRetry": "Rete assente: nuovo tentativo…", "kit.xr.stopShare": "Smetti di condividere",
    "kit.xr.livePrivacy": "Passano solo i movimenti di testa e mani e lo stato del laboratorio, cifrati da un dispositivo all'altro, mai le immagini delle videocamere. I dispositivi si trovano grazie al servizio pubblico PeerJS.",
    "kit.xr.netConnecting": "Connessione…",
    "kit.xr.badCode": "Il codice ha 6 caratteri, per esempio K7M-4QP", "kit.xr.net-noroom": "Nessun visore condivide con questo codice",
    "kit.xr.net-full": "Troppi dispositivi seguono già questo visore", "kit.xr.net-ended": "Il visore ha smesso di condividere",
    "kit.xr.net-fail": "Connessione alla rete non riuscita: riprova fra poco",
    "kit.xr.free": "Libera", "kit.xr.freeTip": "WASD o frecce per muoverti, Q ed E per scendere e salire, Maiusc per andare veloce, trascina per guardare",
    "kit.xr.flyMove": "Muoviti", "kit.xr.flyUp": "Sali", "kit.xr.flyDown": "Scendi",
    "kit.qr": "Mostra il QR",
    "kit.qrNote": "Inquadra il codice per aprire questa pagina così com'è adesso.",
    "kit.qrFail": "Non riesco a creare il QR di questo link",
    "kit.hand.cam": "Webcam", "kit.hand.startTip": "Usa le mani davanti alla webcam", "kit.hand.stopTip": "Spegni la webcam",
    "kit.hand.loading": "Carico {p} %", "kit.hand.ready": "Tieni una mano davanti allo schermo, a mezzo metro dalla webcam.",
    "kit.hand.none": "nessuna mano", "kit.hand.off": "Webcam spenta: si usa il mouse o il tocco.",
    "kit.hand.status": "{d} · {f} letture al secondo · {ms} ms",
    "kit.hand.privacy": "Le immagini della webcam restano su questo dispositivo: nessuna viene salvata o inviata.",
    "kit.hand.err.insecure": "Il browser permette la webcam solo su https:// o su localhost.",
    "kit.hand.err.denied": "La webcam non è permessa: consentila dall'icona accanto all'indirizzo e riprova.",
    "kit.hand.err.nocam": "Non trovo nessuna webcam.",
    "kit.hand.err.busy": "La webcam è occupata da un'altra app (Meet, Teams, Zoom…): chiudila e riprova.",
    "kit.hand.err.load": "Non riesco a caricare il modello delle mani: controlla la connessione e riprova.",
    "kit.hand.preview": "Webcam sullo schermo", "kit.hand.previewHint": "piccola, in un angolo",
    "kit.hand.skeleton": "Mano disegnata", "kit.hand.skeletonHint": "le dita sopra il grafico",
    "kit.hand.smooth": "Smorzamento", "kit.hand.smooth.low": "Basso", "kit.hand.smooth.mid": "Medio", "kit.hand.smooth.high": "Alto",
    "kit.hand.count": "Mani", "kit.hand.one": "Una", "kit.hand.two": "Due",
  },
  en: {
    "kit.info": "About",
    "kit.settings": "Settings",
    "kit.lang": "Language",
    "kit.theme": "Theme",
    "kit.sound": "Sounds",
    "kit.sound.on": "On",
    "kit.sound.off": "Off",
    "kit.haptic": "Vibration",
    "kit.haptic.on": "On",
    "kit.haptic.off": "Off",
    "kit.pictures": "Animated previews",
    "kit.pictures.on": "On",
    "kit.pictures.off": "Off",
    "kit.theme.auto": "Auto",
    "kit.theme.light": "Light",
    "kit.theme.dark": "Dark",
    "kit.install": "Install the app",
    "kit.installed": "App installed",
    "kit.updated": "New version ready: reload the page",
    "kit.offline": "Ready to work offline",
    "kit.close": "Close",
    "kit.scrub": "Drag a number sideways, or tap it to type.",
    "kit.tools": "Tools",
    "kit.views": "Views",
    "kit.console": "Controls",
    "kit.shown": "What is shown",
    "kit.others": "{n} more",
    "kit.less": "Show less",
    "kit.show": "Show",
    "kit.fold": "Fold what lies on the view",
    "kit.unfold": "Open what lies on the view",
    "kit.wide": "Widen the view",
    "kit.narrow": "Bring back the panel",
    "kit.guide": "Guide",
    "kit.guide.try": "Try it",
    "kit.guide.size": "{n} steps, {m} minutes",
    "kit.guide.start": "Start the guide",
    "kit.guide.at": "{i} of {n}",
    "kit.guide.done": "Done",
    "kit.guide.close": "Close the guide",
    "kit.guide.next": "Next",
    "kit.guide.again": "See it again",
    "kit.guide.show": "Show me",
    "kit.guide.free": "Explore freely",
    "kit.guide.mine": "Back to how it was",
    "kit.guide.wait": "Watch what happens…",
    "kit.badNumber": "Not a number: try for example 0.5 or -2.25",
    "kit.privacy": "Everything runs on this device: no data is sent anywhere.",
    "kit.privacyLive": "Everything runs on this device. Only if you press “Live” do your movements and the state of the lab go, encrypted, to those who have the code.",
    "kit.license": "MIT licence",
    "kit.more": "More labs",
    "kit.home": "All labs",
    "kit.xr.menu": "Menu", "kit.xr.play": "Play", "kit.xr.pause": "Pause", "kit.xr.reset": "Reset", "kit.xr.undo": "Undo",
    "kit.xr.window": "Window", "kit.xr.recentre": "Recentre", "kit.xr.labs": "Labs", "kit.xr.exit": "Exit", "kit.xr.hold": "hold",
    "kit.xr.labsXR": "XR labs", "kit.xr.allLabs": "All labs", "kit.xr.here": "you are here", "kit.xr.ar": "Enter AR", "kit.xr.vr": "Enter VR",
    "kit.xr.leave": "Exit XR", "kit.xr.headset": "Open on a headset", "kit.xr.fail": "Could not start the session: {msg}",
    "kit.xr.resume": "Continue in the headset", "kit.xr.stay": "Stay on the page",
    "kit.xr.follow": "Follow headset", "kit.xr.unfollow": "Disconnect", "kit.xr.pair": "Connect the headset over USB-C", "kit.xr.pairNote": "Or plug the headset into this computer with a USB-C cable and follow it from here.", "kit.xr.pov": "1st person", "kit.xr.third": "3rd person",
    "kit.xr.connecting": "Connecting USB…", "kit.xr.allow": "Accept “Allow USB debugging” in the headset",
    "kit.xr.waiting": "Waiting for headset in AR/VR…", "kit.xr.live": "Live from headset",
    "kit.xr.usbFail": "USB connection failed: {msg}", "kit.xr.usbBusy": "USB busy: close Meta Quest Developer Hub, adb or another tab",
    "kit.xr.usbDropped": "USB connection dropped ({msg})", "kit.xr.usbYielded": "Headset moved to another Labs window",
    "kit.xr.liveBtn": "Live", "kit.xr.liveTip": "Share or follow a headset over the network", "kit.xr.share": "Share this view",
    "kit.xr.shareNote": "Whoever has the code sees what you do in AR or VR, on their own computer, tablet or phone.",
    "kit.xr.joinNote": "To follow a headset, type its code:", "kit.xr.join": "Follow", "kit.xr.code": "Code",
    "kit.xr.liveJoin": "To follow: scan the QR code, or open this lab, press “Live” and type the code.",
    "kit.xr.watching": "Connected: {n}", "kit.xr.netRetry": "No network: trying again…", "kit.xr.stopShare": "Stop sharing",
    "kit.xr.livePrivacy": "Only the movements of head and hands and the state of the lab are sent, encrypted from device to device, never camera images. The devices find each other through the public PeerJS service.",
    "kit.xr.netConnecting": "Connecting…",
    "kit.xr.badCode": "The code has 6 characters, for example K7M-4QP", "kit.xr.net-noroom": "No headset is sharing with this code",
    "kit.xr.net-full": "Too many devices already follow this headset", "kit.xr.net-ended": "The headset stopped sharing",
    "kit.xr.net-fail": "Could not connect: try again in a moment",
    "kit.xr.free": "Free", "kit.xr.freeTip": "WASD or arrows to move, Q and E for down and up, Shift to go faster, drag to look around",
    "kit.xr.flyMove": "Move", "kit.xr.flyUp": "Up", "kit.xr.flyDown": "Down",
    "kit.qr": "Show QR code",
    "kit.qrNote": "Scan the code to open this page as it is now.",
    "kit.qrFail": "Cannot make a QR code of this link",
    "kit.hand.cam": "Webcam", "kit.hand.startTip": "Use your hands in front of the webcam", "kit.hand.stopTip": "Turn the webcam off",
    "kit.hand.loading": "Loading {p} %", "kit.hand.ready": "Hold a hand up in front of the screen, half a metre from the webcam.",
    "kit.hand.none": "no hand", "kit.hand.off": "Webcam off: the mouse or touch stands in.",
    "kit.hand.status": "{d} · {f} reads a second · {ms} ms",
    "kit.hand.privacy": "The webcam images stay on this device: none is saved or sent.",
    "kit.hand.err.insecure": "The browser allows the webcam only on https:// or on localhost.",
    "kit.hand.err.denied": "The webcam is not allowed: allow it from the icon next to the address and try again.",
    "kit.hand.err.nocam": "No webcam found.",
    "kit.hand.err.busy": "The webcam is in use by another app (Meet, Teams, Zoom…): close it and try again.",
    "kit.hand.err.load": "Cannot load the hand model: check the connection and try again.",
    "kit.hand.preview": "Webcam on screen", "kit.hand.previewHint": "small, in a corner",
    "kit.hand.skeleton": "Hand drawn", "kit.hand.skeletonHint": "the fingers over the graph",
    "kit.hand.smooth": "Smoothing", "kit.hand.smooth.low": "Low", "kit.hand.smooth.mid": "Medium", "kit.hand.smooth.high": "High",
    "kit.hand.count": "Hands", "kit.hand.one": "One", "kit.hand.two": "Two",
  },
};

// ---------- icons (inline SVG, 24 × 24 grid) ----------
const ICONS = {
  wifi: '<path d="M2.5 9.500a13.500 13.500 0 0 1 19 0M6 13.500a8.500 8.500 0 0 1 12 0"/><circle class="f" cx="12" cy="18" r="2.300"/>',
  usb: '<path d="M12 20V5M9 8l3-3 3 3"/><path d="M12 16l-5-3v-2M12 14l5-2.5V9"/><rect class="f" x="5.5" y="9" width="3" height="3"/><circle class="f" cx="17" cy="8" r="1.8"/><circle class="f" cx="12" cy="20" r="2"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect class="f" x="5.5" y="5.5" width="2" height="2"/><rect class="f" x="16.5" y="5.5" width="2" height="2"/><rect class="f" x="5.5" y="16.5" width="2" height="2"/><path d="M14 14h3v3M21 14v7h-4M14 18v3"/>',
  home: '<path d="M3 11.5L12 3.5l9 8"/><path d="M5.5 9.5V20.5h13V9.5"/><rect class="f" x="10" y="14" width="4" height="6.5"/>',
  info: '<rect x="3" y="3" width="18" height="18"/><path d="M12 10.5v7"/><rect class="f" x="10.75" y="6" width="2.5" height="2.5"/>',
  settings:
    '<path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/><rect x="7.5" y="7.5" width="9" height="9"/><rect x="10.5" y="10.5" width="3" height="3"/>',
  lang: '<path d="M3 5h10M8 3v2M5 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 9"/><path d="M13 21l4-10 4 10M14.5 17.5h5"/>',
  auto: '<rect x="3" y="3" width="18" height="18"/><path class="f" d="M12 3h9v18h-9z"/>',
  light: '<rect x="8" y="8" width="8" height="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  dark: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  install: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v4h16v-4"/>',
  link: '<path d="M10 14l4-4"/><path d="M9 7l2-2a4 4 0 0 1 6 6l-2 2M15 17l-2 2a4 4 0 0 1-6-6l2-2"/>',
  reset: '<path d="M4 4v6h6"/><path d="M5 10a8 8 0 1 1 2 6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 21h16"/>',
  folder: '<path d="M3 5h7l2 2h9v12H3z"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  level: '<path d="M4 20v-5h4v5M10 20V10h4v10M16 20V4h4v16"/>',
  play: '<path class="f" d="M7 4l13 8-13 8z"/>',
  pause: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  step: '<path class="f" d="M5 4l10 8-10 8z"/><path class="f" d="M16 4h3v16h-3z"/>',
  sliders: '<path d="M4 7h16M4 17h16"/><rect class="f" x="7" y="4" width="5" height="6"/><rect class="f" x="13" y="14" width="5" height="6"/>',
  palette: '<rect x="3" y="3" width="8" height="8"/><rect class="f" x="13" y="3" width="8" height="8"/><rect class="f" x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
  chart: '<path d="M3 3v18h18"/><path d="M6 16l5-6 4 3 5-7"/>',
  table: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M3 14h18M9 4v16"/>',
  copy: '<rect x="8" y="8" width="12" height="12"/><path d="M5 15H4V4h11v1"/>',
  waves: '<path d="M2 9c2.5-3 4.5-3 7 0s4.5 3 7 0 3.5-2.5 6-1M2 16c2.5-3 4.5-3 7 0s4.5 3 7 0 3.5-2.5 6-1"/>',
  up: '<path d="M4 3h16M12 21V8M7 13l5-5 5 5"/>',
  launch: '<path d="M5 19L19 5M10 5h9v9"/>',
  axes: '<path d="M5 3v16h16"/><path d="M2.5 6L5 3l2.5 3M18 16.5l3 2.5-3 2.5"/>',
  target: '<rect x="3" y="3" width="18" height="18"/><rect x="8" y="8" width="8" height="8"/><rect class="f" x="10.5" y="10.5" width="3" height="3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  pencil: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13 7l4 4"/>',
  drop: '<path d="M12 3l6 9a6 6 0 1 1-12 0z"/>',
  ball: '<circle cx="12" cy="12" r="8"/><circle class="f" cx="12" cy="12" r="2.5"/>',
  impact: '<path d="M3 21h18"/><rect x="9" y="11" width="6" height="6"/><path d="M12 3v5M9 6l3 2 3-2"/>',
  image: '<rect x="3" y="4" width="18" height="16"/><path d="M3 17l5-5 4 4 3-3 6 6"/><rect class="f" x="14" y="7" width="3" height="3"/>',
  sound: '<path class="f" d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path class="f" d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l5 6M21 9l-5 6"/>',
  haptic: '<rect x="8" y="3" width="8" height="18"/><rect class="f" x="10.5" y="16" width="3" height="2.5"/><path d="M4.5 8v8M1.5 10v4M19.5 8v8M22.5 10v4"/>',
  still: '<rect x="8" y="3" width="8" height="18"/><rect class="f" x="10.5" y="16" width="3" height="2.5"/>',
  // the picture of another view: what is in it swings and leaves a dithered trail, or hangs still
  moving: '<rect x="3" y="3" width="18" height="18"/><path d="M12 4l3.5 8"/><circle class="f" cx="16.2" cy="14" r="2.8"/><path class="f" d="M10 14h3v3h-3zM6 12.5h2v2H6z"/>',
  unmoving: '<rect x="3" y="3" width="18" height="18"/><path d="M12 4v8"/><circle class="f" cx="12" cy="15" r="2.8"/>',
  rec: '<rect x="3" y="3" width="18" height="18"/><circle class="f" cx="12" cy="12" r="4.5"/>',
  hand: '<path d="M8 12.5V4.5h2.5v7M10.5 11V3h3v8M13.5 11V4h3v8M16.5 12V6.5H19v8.5a6 6 0 0 1-6 6h-1.5c-2 0-3.2-.8-4.3-2.4L3.5 13l2-1.5L8 14.5"/>',
  // stage controls: transport, tools, view
  back: '<path class="f" d="M19 4L9 12l10 8z"/><path class="f" d="M5 4h3v16H5z"/>',
  arrow: '<path class="f" d="M6 3l12 10.5h-6L9 20z"/>',
  move: '<path d="M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
  eraser: '<path d="M8.5 20L3 14.5 14 3.5l7 7L11.5 20z"/><path d="M8.5 9l7 7M8 20h13"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><rect class="f" x="8" y="9" width="8" height="6"/>',
  follow: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  aside: '<path d="M5 5l7 7-7 7M13 5l7 7-7 7"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  equal: '<path d="M4 9h16M4 15h16"/>',
  spiral: '<path d="M12 12c0-1.500 2.200-1.500 2.500 0.200 0.400 2.300-2.200 3.800-4.300 2.900-3-1.200-3.500-5-1.500-7.300 2.700-3 7.600-2.600 10 .6 2.900 3.900 1.600 9.300-2.400 11.900"/>',
  curve: '<path d="M3 19c4 0 5-14 9-14s4 9 9 9"/>',
  secant: '<path d="M3 18L21 6"/><circle class="f" cx="8" cy="14.7" r="2.6"/><circle class="f" cx="16.5" cy="9" r="2.6"/>',
  tangent: '<path d="M3 5c1 16 17 16 18 0M3 17h18"/><circle class="f" cx="12" cy="17" r="2.6"/>',
  steps: '<path d="M3 20h5v-5h5v-5h5V4"/><path d="M3 20L20 3"/>',
  split: '<rect x="3" y="4" width="18" height="16"/><path d="M12 4v16"/>',
  grid: '<rect x="3" y="3" width="18" height="18"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
  help: '<rect x="3" y="3" width="18" height="18"/><path d="M9 9.5a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.5V15"/><rect class="f" x="10.75" y="16.5" width="2.5" height="2.5"/>',
};
export function icon(name, cls = "ki") {
  const body = ICONS[name] || name; // a name from the set, or raw SVG children
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

// ---------- state ----------
const cfg = {
  slug: "lab",
  name: "Lab",
  version: "0.0.0",
  strings: { it: {}, en: {} },
  menu: [],
  sw: true,
  guardSliders: true,
  landing: "../", // the labs home page (labs.matephis.com/)
};
let dict = { it: {}, en: {} };
let lang = "it";
let theme = "auto";
const langListeners = [];
const themeListeners = [];
let menuEl = null;
let installEvent = null;

// ---------- storage: every key starts with the slug (DESIGN.md §14) ----------
export const store = {
  get(name) {
    try {
      return localStorage.getItem(`${cfg.slug}.${name}`);
    } catch (e) {
      return null;
    }
  },
  set(name, value) {
    try {
      localStorage.setItem(`${cfg.slug}.${name}`, value);
    } catch (e) {
      /* the page works without storage */
    }
  },
  // lists and objects, as JSON; what can't be read gives the fallback
  getJSON(name, fallback = null) {
    try {
      return JSON.parse(this.get(name)) ?? fallback;
    } catch (e) {
      return fallback;
    }
  },
  setJSON(name, value) {
    this.set(name, JSON.stringify(value));
  },
  remove(name) {
    try {
      localStorage.removeItem(`${cfg.slug}.${name}`);
    } catch (e) {
      /* ignore */
    }
  },
};

// ---------- language ----------
function pickLang() {
  const saved = store.get("lang");
  if (saved === "it" || saved === "en") return saved;
  const nav = (typeof navigator !== "undefined" && navigator.language) || "it";
  return nav.toLowerCase().startsWith("it") ? "it" : "en";
}
export function getLang() {
  return lang;
}
export function t(key, params) {
  let s = dict[lang][key] ?? dict.en[key] ?? dict.it[key] ?? key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m));
  return s;
}
// ---------- tabs (DESIGN.md §5: .tabs > button.tab[role=tab][data-tab] over .tabpane#pane-<id>) ----------
// Wires the panel's folder tabs: click, arrow keys / Home / End (focus follows the selection), aria-selected and
// aria-controls, one pane shown. onChange(id) after every change. Returns { set(id), get() }.
export function initTabs(root = document, onChange) {
  const tabs = [...root.querySelectorAll('.tabs [role="tab"][data-tab]')];
  const pane = (id) => document.getElementById("pane-" + id);
  let cur = (tabs.find((b) => b.getAttribute("aria-selected") === "true") || tabs[0] || {}).dataset?.tab;
  function set(id, focus) {
    if (!tabs.some((b) => b.dataset.tab === id)) return;
    cur = id;
    for (const b of tabs) {
      const on = b.dataset.tab === id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      const p = pane(b.dataset.tab);
      if (p) p.hidden = !on;
      if (on && focus) b.focus();
    }
    if (onChange) onChange(id);
  }
  tabs.forEach((b, i) => {
    const p = pane(b.dataset.tab);
    if (p) {
      b.setAttribute("aria-controls", p.id);
      p.setAttribute("role", "tabpanel");
    }
    b.addEventListener("click", () => set(b.dataset.tab));
    b.addEventListener("keydown", (e) => {
      const n = tabs.length,
        k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
      if (k === undefined) return;
      e.preventDefault();
      set(tabs[(k + n) % n].dataset.tab, true);
    });
  });
  if (cur) set(cur);
  return { set: (id) => set(id), get: () => cur };
}

export function applyI18n(root = document) {
  if (root === document) document.documentElement.lang = lang;
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of root.querySelectorAll("[data-i18n-title]")) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
  for (const el of root.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
}
export function setLang(l) {
  if (l !== "it" && l !== "en") return;
  lang = l;
  store.set("lang", l);
  applyI18n();
  if (menuEl) renderMenu();
  langListeners.forEach((fn) => fn(l));
}
export function onLang(fn) {
  langListeners.push(fn);
}

// ---------- theme ----------
const darkQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
export function getTheme() {
  return theme;
}
export function isDark() {
  return theme === "dark" || (theme === "auto" && !!darkQuery && darkQuery.matches);
}
function applyTheme() {
  const root = document.documentElement;
  if (theme === "auto") root.removeAttribute("data-theme");
  else root.dataset.theme = theme;
  // browser chrome colour (status bar, an installed app's title bar) follows the page background in every mode: the
  // page's own --bg is the truth, whatever the static <meta> tags say (in auto it is re-applied when the system
  // switches, see initKit). Pages may also hold the bar in another colour for a moment (holdChromeColor).
  applyChromeColor();
  themeListeners.forEach((fn) => fn(isDark()));
}
// The browser chrome (theme-color: the status bar, an installed app's title bar) is the page's paper, --bg.
// setChromeColor: a page whose visible background is not --bg (the home page's rooms) names its own resting colour;
// holdChromeColor: hold the bar for a moment in another colour, e.g. the paper of the lab a page is handing over to, so
// it changes together with the page under it rather than a moment before or after. null gives each back.
let chromeBase = "";
let chromeHold = "";
export function setChromeColor(color = null) {
  chromeBase = color || "";
  applyChromeColor();
}
export function holdChromeColor(color = null) {
  chromeHold = color || "";
  applyChromeColor();
}
function applyChromeColor() {
  const bg = chromeHold || chromeBase || getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    if (m.dataset.orig === undefined) m.dataset.orig = m.content;
    m.content = bg || m.dataset.orig;
  }
}
export function setTheme(v) {
  if (!["auto", "light", "dark"].includes(v)) return;
  theme = v;
  store.set("theme", v);
  applyTheme();
  if (menuEl) renderMenu();
}
export function onTheme(fn) {
  themeListeners.push(fn);
}

// Every token as { name: value } for canvas and SVG drawing (DESIGN.md §8).
const TOKENS = [
  "bg", "bgline", "surface", "ink", "muted", "accent", "onaccent", "tile2", "gridline",
  "pos", "vel", "acc", "force", "mom", "ek", "ep", "neg", "pos-sign", "err",
];
export function readColors(extra = []) {
  const cs = getComputedStyle(document.documentElement);
  const out = {};
  for (const n of TOKENS.concat(extra)) out[n.replace(/-(\w)/g, (m, c) => c.toUpperCase())] = cs.getPropertyValue("--" + n).trim();
  return out;
}

// ---------- canvases at the density of the screen ----------
/** Canvas pixels for each px of the page: all those of the screen (3 on most phones), fewer only when the canvas is huge. */
export function pixelRatio(w = 0, h = 0, cap = 3) {
  const d = Math.min(cap, (typeof devicePixelRatio === "undefined" ? 1 : devicePixelRatio) || 1),
    most = 7e6;
  return d > 2 && w * h * d * d > most ? Math.max(2, Math.sqrt(most / (w * h))) : d;
}
const exact = new WeakMap(); // canvas → its size in pixels of the screen, as the browser lays it out
const boxSize = new WeakMap(); // canvas → cached { w, h, dpr, W, H, rawDpr, cap, sw, sh } invalidated on resize
let exactRO = null;
let sizeRO = null;
/**
 * Sizes a canvas so that one of its pixels is one of the screen's, or the lines come out soft: at a width of 357.6 px a
 * rounded size is stretched by a hair. Returns { ctx, w, h, dpr } ready to draw in px, or null while it has no size.
 */
export function fitCanvas(cv, cap = 3) {
  if (cv.hidden) return null;
  if (!exact.has(cv) && typeof ResizeObserver === "function") {
    exactRO ||= new ResizeObserver((es) =>
      es.forEach((e) => {
        if (e.devicePixelContentBoxSize) exact.set(e.target, [e.devicePixelContentBoxSize[0].inlineSize, e.devicePixelContentBoxSize[0].blockSize]);
        boxSize.delete(e.target);
      }),
    );
    sizeRO ||= new ResizeObserver((es) => es.forEach((e) => boxSize.delete(e.target)));
    exact.set(cv, null);
    try {
      sizeRO.observe(cv);
    } catch {}
    try {
      exactRO.observe(cv, { box: "device-pixel-content-box" });
    } catch {} // Safari: rounding will do
  }
  const rawDpr = (typeof devicePixelRatio === "undefined" ? 1 : devicePixelRatio) || 1;
  const sw = cv.style?.width || "",
    sh = cv.style?.height || "";
  const hit = boxSize.get(cv);
  if (hit && hit.cap === cap && hit.rawDpr === rawDpr && hit.sw === sw && hit.sh === sh && cv.width === hit.W && cv.height === hit.H && cv.isConnected) {
    const ctx = cv.getContext("2d");
    ctx.setTransform(hit.W / hit.w, 0, 0, hit.H / hit.h, 0, 0);
    return { ctx, w: hit.w, h: hit.h, dpr: hit.dpr };
  }
  let { width: w, height: h } = cv.getBoundingClientRect();
  // a border of its own is not part of the drawing
  w -= cv.offsetWidth - cv.clientWidth;
  h -= cv.offsetHeight - cv.clientHeight;
  if (w < 4 || h < 4) {
    boxSize.delete(cv);
    return null;
  }
  const dpr = pixelRatio(w, h, cap),
    e = exact.get(cv),
    near = e && Math.abs(e[0] - w * dpr) < 1.5 && Math.abs(e[1] - h * dpr) < 1.5,
    [W, H] = near ? e : [Math.round(w * dpr), Math.round(h * dpr)];
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  if (cv.isConnected && typeof ResizeObserver === "function") boxSize.set(cv, { w, h, dpr, W, H, rawDpr, cap, sw, sh });
  const ctx = cv.getContext("2d");
  ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
  return { ctx, w, h, dpr };
}

// ---------- numbers (DESIGN.md §6) ----------
// "0,5" → 0.5 · "−2.25" → -2.25 · "1 250,5" → 1250.5 · "3,2×10^-4" → 0.00032 · "" → NaN
export function parseNum(input) {
  if (typeof input === "number") return input;
  let s = String(input ?? "").trim();
  if (!s) return NaN;
  s = s.replace(/[−‒–]/g, "-").replace(/[\s   ']/g, "");
  s = s.replace(/[×x·*]10\^?(-?\d+)$/i, "e$1").replace(/⁻/g, "-");
  const lastComma = s.lastIndexOf(","),
    lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    if ((s.match(/,/g) || []).length > 1) return NaN;
    s = s.replace(",", ".");
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
  return Number(s);
}
// fmtNum(-1.5, 2) → "−1,50" in Italian, "−1.50" in English; unit is added after a thin space.
export function fmtNum(x, digits = 2, unit = "") {
  if (x == null || !Number.isFinite(x)) return "—";
  let s = Math.abs(x) < 0.5 * Math.pow(10, -digits) ? (0).toFixed(digits) : x.toFixed(digits);
  if (lang === "it") s = s.replace(".", ",");
  s = s.replace("-", "−");
  return unit ? `${s} ${unit}` : s;
}
// 3.2e-4 → "3,2 × 10⁻⁴"
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export function fmtSci(x, digits = 2) {
  if (x == null || !Number.isFinite(x)) return "—";
  if (x === 0) return fmtNum(0, digits);
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / Math.pow(10, e);
  if (e === 0) return fmtNum(x, digits);
  return `${fmtNum(m, digits)} × 10${String(e).replace(/./g, (c) => SUP[c])}`;
}
// Round tick values for an axis (DESIGN.md §10).
export function niceTicks(min, max, n = 6) {
  if (!(max > min)) return [min];
  const raw = (max - min) / Math.max(1, n);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
  return out;
}

function enhanceNumbers(root = document) {
  for (const input of root.querySelectorAll(".num input")) {
    if (input.dataset.kit) continue;
    input.dataset.kit = "1";
    if (input.type === "text" && !input.inputMode) input.inputMode = "decimal";
    input.addEventListener("change", () => {
      const bad = input.value.trim() !== "" && Number.isNaN(parseNum(input.value));
      input.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad) toast(t("kit.badNumber"), { kind: "warn", at: input.closest(".tabpane, .card") || null });
    });
    if (input.dataset.step == null) continue;
    const wrap = document.createElement("span");
    wrap.className = "step";
    input.replaceWith(wrap);
    const mk = (sign) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = sign < 0 ? "−" : "+";
      b.setAttribute("aria-label", sign < 0 ? "−" : "+");
      b.addEventListener("click", () => {
        const step = parseNum(input.dataset.step) || 1;
        let v = parseNum(input.value);
        if (Number.isNaN(v)) v = 0;
        v += sign * step;
        if (input.dataset.min != null) v = Math.max(parseNum(input.dataset.min), v);
        if (input.dataset.max != null) v = Math.min(parseNum(input.dataset.max), v);
        // decimals: data-digits if given, else as many as the step or the typed value has
        const decimals = (s) => (String(s).trim().split(/[.,]/)[1] || "").replace(/\D.*$/, "").length;
        const d = input.dataset.digits != null ? +input.dataset.digits : Math.max(decimals(input.dataset.step), decimals(input.value));
        input.value = fmtNum(v, d);
        input.setAttribute("aria-invalid", "false");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      return b;
    };
    wrap.append(mk(-1), input, mk(1));
  }
}

// ---------- slider guard (DESIGN.md §6) ----------
// On touch a range input only changes after the finger has moved 8 px sideways, more sideways than vertically.
// Vertical swipes that start on a slider scroll the page; a tap on the track does not jump the value.
export function guardSliders() {
  if (document.documentElement.dataset.kitGuard) return;
  document.documentElement.dataset.kitGuard = "1";
  let g = null;
  const isRange = (el) => el instanceof HTMLInputElement && el.type === "range";
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch" || !isRange(e.target)) return;
      g = { el: e.target, id: e.pointerId, x: e.clientX, y: e.clientY, start: e.target.value, engaged: false };
    },
    true,
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!g || g.engaged || e.pointerId !== g.id) return;
      const dx = Math.abs(e.clientX - g.x),
        dy = Math.abs(e.clientY - g.y);
      if (dx >= 8 && dx > dy) g.engaged = true;
    },
    true,
  );
  const block = (e) => {
    if (!g || g.engaged || e.target !== g.el) return;
    g.el.value = g.start;
    e.stopImmediatePropagation();
  };
  document.addEventListener("input", block, true);
  document.addEventListener("change", block, true);
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.engaged) g.el.value = g.start;
    g = null;
  };
  document.addEventListener("pointerup", end, true);
  document.addEventListener("pointercancel", end, true);
}

// ---------- toast ----------
let toastEl = null,
  toastTimer = 0;
// While a lab is still coming in (the entrance, below), a toast waits and shows once the blocks are in place: a lab that
// says something at start-up (Pendulum Lab's "Released at rest") would otherwise pop it over the bare paper before the
// rest. Only the last one asked for is kept.
let toastHeld = false,
  heldToast = null,
  toastSafety = 0;
function releaseToast() {
  clearTimeout(toastSafety);
  toastHeld = false;
  const h = heldToast;
  heldToast = null;
  if (h) toast(...h);
}
// kind: "info" (default), "ok" (something done), "warn" (a limit or a refusal) or "error" (something failed).
// ms may also be { ms, kind, title, at }: a title (a preset's name, say) goes on its own line in the display face, msg
// below it. Where: a toast lands on the experiment, just over the console (stage.js), or at its top without one;
// at: an element puts it over that one instead (a toast about something done in the panel), at: "page" at the top of the
// window (about the app: installed, updated)
export function toast(msg, ms = 2400, kind = "info") {
  if (toastHeld) {
    heldToast = [msg, ms, kind];
    return;
  }
  let title = "",
    at = null;
  if (ms && typeof ms === "object") ({ ms = 2400, kind = "info", title = "", at = null } = ms);
  // while the guide is open its card says what just happened: only a refusal or a failure is said as well
  if (!at && kind !== "warn" && kind !== "error" && document.querySelector(".kit-guide")) return;
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "kit-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.body.append(toastEl);
    // drawn once hidden before .show, so the first toast pops in too where @starting-style (kit.css) is missing
    void toastEl.offsetWidth;
  }
  if (title) {
    const tt = document.createElement("b"),
      tx = document.createElement("span");
    tt.className = "tt";
    tt.textContent = title;
    tx.className = "tx";
    tx.textContent = msg;
    toastEl.replaceChildren(tt, tx);
  } else toastEl.textContent = msg;
  toastEl.dataset.kind = kind;
  placeToast(at);
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
}

function placeToast(at) {
  const st = toastEl.style;
  st.left = st.top = st.maxWidth = "";
  delete toastEl.dataset.stageToast;
  toastEl.classList.remove("low");
  // over the console of the stage, where the hint is: never on the numbers
  if (at !== "page" && !(at instanceof Element && !at.closest(".stage")) && stageToast(toastEl)) return;
  if (at === "page" || document.documentElement.classList.contains("kit-comp")) return;
  const host = at instanceof Element ? at : document.querySelector(".stage .canvas-wrap") || document.querySelector(".stage");
  if (!host) return;
  const r = host.getBoundingClientRect();
  // only when the host is on screen and wide enough to hold a label; otherwise the top of the window
  if (r.width < 240 || r.bottom < 60 || r.top > innerHeight - 60) return;
  st.left = `${r.left + r.width / 2}px`;
  st.top = `${Math.max(r.top, 0) + 12}px`;
  st.maxWidth = `${Math.min(480, r.width - 24)}px`;
}

// ---------- QR code of a link, large enough to project (DESIGN.md §14) ----------
// Apps add it to their settings menu next to the share item:
//   { icon: "qr", label: "kit.qr", onClick: () => showQR() }
// The encoder (qr.js, no dependencies) is loaded on first use and precached for offline use.
// opts.action { label, note, icon, run }: one more button under the code (the XR labs: pair a headset over USB-C).
let qrDialog = null;
let defaultQRAction = null;
export function setQRAction(fn) {
  defaultQRAction = typeof fn === "function" ? fn : null;
}
export async function showQR(url = location.href, opts = {}) {
  let svg;
  try {
    const { qrSVG } = await import("./qr.js");
    svg = qrSVG(url, { title: url });
  } catch (e) {
    toast(t("kit.qrFail"), { kind: "error", at: "page" });
    return;
  }
  if (!qrDialog) {
    qrDialog = document.createElement("dialog");
    qrDialog.className = "kit-qr";
    qrDialog.addEventListener("click", (e) => {
      if (e.target === qrDialog || e.target.closest("[data-close]")) qrDialog.close();
    });
    document.body.append(qrDialog);
  }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  qrDialog.innerHTML =
    `<button class="icon-btn dlg-close" type="button" data-close aria-label="${t("kit.close")}">${icon("close")}</button>` +
    `<div class="qrbox">${svg}</div><p class="qrnote">${t("kit.qrNote")}</p><p class="qrurl">${esc(url)}</p>`;
  const act = (opts && opts.action) || (defaultQRAction ? defaultQRAction() : null);
  if (act) {
    const box = document.createElement("div");
    box.className = "qract";
    if (act.note) box.innerHTML = `<p class="qrnote">${esc(act.note)}</p>`;
    const b = document.createElement("button");
    b.className = "btn";
    b.type = "button";
    b.innerHTML = `${act.icon ? icon(act.icon) : ""}<span class="lbl">${esc(act.label)}</span>`;
    b.addEventListener("click", () => {
      qrDialog.close();
      act.run();
    });
    box.append(b);
    qrDialog.append(box);
  }
  qrDialog.showModal();
}

// ---------- header buttons, info dialog, settings menu (DESIGN.md §5) ----------
const desktopQuery = "(min-width: 921px), (orientation: landscape) and (min-height: 601px)";

// the privacy line of the info dialog; the XR labs that can share their view say so (kit/xr/app.js)
let privacyKey = "kit.privacy";
export function setPrivacy(key) {
  privacyKey = key;
}

function openInfo() {
  const dlg = document.getElementById("info");
  if (!dlg) return;
  const meta = dlg.querySelector(".kit-meta");
  if (meta)
    meta.innerHTML = `${t(privacyKey)}<br>${cfg.name} v${cfg.version} · kit ${KIT_VERSION} · ${t("kit.license")}${cfg.landing ? ` · <a href="${cfg.landing}" target="_blank" rel="noopener">${t("kit.more")}</a>` : ""}`;
  dlg.showModal();
}

function renderMenu() {
  const seg = (name, value, options) =>
    `<div class="seg small" role="group" aria-label="${t("kit." + name)}">` +
    options
      .map(([v, label, ic]) => `<button type="button" data-kit-${name}="${v}" class="${v === value ? "on" : ""}" aria-pressed="${v === value}" title="${label}">${ic ? icon(ic) : label}</button>`)
      .join("") +
    "</div>";
  let html = "";
  // phones in portrait with compositions (kit/phone.js): no app bar, so the menu carries the name and About
  if (document.documentElement.classList.contains("kit-comp")) {
    const w = document.querySelector(".top .word");
    if (w) html += `<div class="word mword" aria-hidden="true">${w.innerHTML}</div>`;
    html += `<button type="button" class="mitem" data-kit-about>${icon("info")}<span>${t("kit.info")}</span></button>`;
  }
  // the way back to all the labs: an icon by Info in a wide header, a menu item wherever that icon is not on screen
  const homeBtn = document.querySelector(".top .kit-home");
  if (cfg.landing && !(homeBtn && homeBtn.offsetParent)) html += `<a class="mitem" href="${cfg.landing}">${icon("home")}<span>${t("kit.home")}</span></a>`;
  if (html) html += '<div class="msep" role="separator"></div>';
  html += `<div class="mrow">${icon("lang")}<span>${t("kit.lang")}</span>${seg("lang", lang, [["it", "IT"], ["en", "EN"]])}</div>`;
  html += `<div class="mrow">${icon(isDark() ? "dark" : "light")}<span>${t("kit.theme")}</span>${seg("theme", theme, [
    ["auto", t("kit.theme.auto"), "auto"],
    ["light", t("kit.theme.light"), "light"],
    ["dark", t("kit.theme.dark"), "dark"],
  ])}</div>`;
  html += `<div class="mrow">${icon(soundOn() ? "sound" : "mute")}<span>${t("kit.sound")}</span>${seg("sound", soundOn() ? "on" : "off", [
    ["on", t("kit.sound.on"), "sound"],
    ["off", t("kit.sound.off"), "mute"],
  ])}</div>`;
  if (canHaptic())
    html += `<div class="mrow">${icon(hapticOn() ? "haptic" : "still")}<span>${t("kit.haptic")}</span>${seg("haptic", hapticOn() ? "on" : "off", [
      ["on", t("kit.haptic.on"), "haptic"],
      ["off", t("kit.haptic.off"), "still"],
    ])}</div>`;
  // only where the small pictures of the other views move with the lab (stage.js)
  if (hasMovingPictures())
    html += `<div class="mrow">${icon(picturesOn() ? "moving" : "unmoving")}<span>${t("kit.pictures")}</span>${seg("pictures", picturesOn() ? "on" : "off", [
      ["on", t("kit.pictures.on"), "moving"],
      ["off", t("kit.pictures.off"), "unmoving"],
    ])}</div>`;
  const items = cfg.menu.filter((it) => !it.hidden || !it.hidden());
  if (items.length) {
    html += '<div class="msep" role="separator"></div>';
    items.forEach((it, i) => {
      const val = it.value ? `<b>${it.value()}</b>` : "";
      html += `<button type="button" class="mitem" data-kit-item="${i}">${icon(it.icon || "settings")}<span>${t(it.label)}</span>${val}</button>`;
    });
  }
  html += '<div class="msep" role="separator"></div>';
  if (installEvent) html += `<button type="button" class="mitem" data-kit-install>${icon("install")}<span>${t("kit.install")}</span></button>`;
  html += `<div class="mver">${cfg.name} v${cfg.version} · kit ${KIT_VERSION}</div>`;
  menuEl.innerHTML = html;
  menuEl._items = items;
}

function placeMenu(btn) {
  if (matchMedia(desktopQuery).matches) {
    const r = btn.getBoundingClientRect();
    menuEl.style.top = `${r.bottom + 10}px`;
    menuEl.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  } else {
    menuEl.style.top = "";
    menuEl.style.right = "";
  }
}

let menuBtn = null;
function openMenu(btn) {
  menuBtn = btn;
  renderMenu();
  menuEl.hidden = false;
  placeMenu(btn);
  for (const b of document.querySelectorAll("[data-kit-settings]")) b.setAttribute("aria-expanded", "true");
  const first = menuEl.querySelector("button");
  if (first) first.focus({ preventScroll: true });
}
function closeMenu(refocus = true) {
  if (!menuEl || menuEl.hidden) return;
  menuEl.hidden = true;
  for (const b of document.querySelectorAll("[data-kit-settings]")) b.setAttribute("aria-expanded", "false");
  if (refocus && menuBtn) menuBtn.focus({ preventScroll: true });
}

function setupHeader() {
  const info = document.getElementById("infoBtn");
  const gear = document.getElementById("settingsBtn");
  menuEl = document.createElement("div");
  menuEl.className = "menu card";
  menuEl.id = "kitMenu";
  menuEl.hidden = true;
  menuEl.setAttribute("role", "menu");
  document.body.append(menuEl);

  const wire = (b, kind) => {
    if (!b) return;
    if (!b.innerHTML.trim()) b.innerHTML = icon(kind);
    b.dataset.i18nAria = b.dataset.i18nAria || `kit.${kind}`;
    b.dataset.i18nTitle = b.dataset.i18nTitle || `kit.${kind}`;
    if (kind === "settings") {
      b.dataset.kitSettings = "1";
      b.setAttribute("aria-haspopup", "menu");
      b.setAttribute("aria-controls", "kitMenu");
      b.setAttribute("aria-expanded", "false");
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        menuEl.hidden ? openMenu(b) : closeMenu();
      });
    } else b.addEventListener("click", openInfo);
  };
  wire(info, "info");
  wire(gear, "settings");
  // all the labs, before Info (a link: the same tab, so Back returns here); kit.css hides it on phones
  if (cfg.landing && info && !document.querySelector(".top .kit-home")) {
    const home = document.createElement("a");
    home.className = "icon-btn kit-home";
    home.href = cfg.landing;
    home.innerHTML = icon("home");
    home.dataset.i18nAria = "kit.home";
    home.dataset.i18nTitle = "kit.home";
    home.setAttribute("aria-label", t("kit.home"));
    home.title = t("kit.home");
    info.before(home);
  }

  // short landscape: the header is hidden, so the two buttons are cloned into the tab row (or toolbar when there are no tabs)
  const miniHost = document.querySelector(".tabs") || document.querySelector(".toolbar");
  if (miniHost && (info || gear) && !miniHost.querySelector(".kit-mini")) {
    const mini = document.createElement("div");
    mini.className = "kit-mini";
    for (const [src, kind] of [[info, "info"], [gear, "settings"]]) {
      if (!src) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "icon-btn";
      mini.append(b);
      wire(b, kind);
    }
    miniHost.append(mini);
  }

  menuEl.addEventListener("click", (e) => {
    e.stopPropagation(); // the menu re-renders on lang/theme: its old buttons must not count as outside clicks
    const el = e.target.closest("button");
    if (!el) return;
    if (el.dataset.kitLang) return setLang(el.dataset.kitLang);
    if (el.dataset.kitTheme) return setTheme(el.dataset.kitTheme);
    if (el.dataset.kitSound) {
      setSound(el.dataset.kitSound === "on");
      renderMenu();
      return;
    }
    if (el.dataset.kitPictures) {
      setPictures(el.dataset.kitPictures === "on");
      renderMenu();
      return;
    }
    if (el.dataset.kitHaptic) {
      setHaptic(el.dataset.kitHaptic === "on");
      renderMenu();
      return;
    }
    if (el.dataset.kitAbout !== undefined) {
      closeMenu();
      openInfo();
      return;
    }
    if (el.dataset.kitInstall !== undefined) {
      closeMenu();
      if (!installEvent) return;
      const ev = installEvent;
      installEvent = null;
      ev.prompt();
      return;
    }
    if (el.dataset.kitItem !== undefined) {
      const it = menuEl._items[+el.dataset.kitItem];
      if (!it) return;
      if (it.keepOpen) {
        it.onClick();
        renderMenu();
      } else {
        closeMenu();
        it.onClick();
      }
    }
  });
  document.addEventListener("click", (e) => {
    if (menuEl.hidden || menuEl.contains(e.target)) return;
    closeMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });
  addEventListener("resize", () => {
    if (!menuEl.hidden && menuBtn) placeMenu(menuBtn);
  });

  for (const b of document.querySelectorAll("dialog [data-close]"))
    b.addEventListener("click", () => b.closest("dialog").close());
}

// ---------- service worker and install (DESIGN.md §15) ----------
function setupPWA() {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
  });
  addEventListener("appinstalled", () => {
    installEvent = null;
    toast(t("kit.installed"), { kind: "ok", at: "page" });
  });
  if (!cfg.sw || !("serviceWorker" in navigator) || location.protocol === "file:") return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker
    .register("sw.js", { updateViaCache: "none" })
    .then((reg) => {
      let lastCheck = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible" || Date.now() - lastCheck < 300000) return;
        lastCheck = Date.now();
        reg.update().catch(() => {});
      });
    })
    .catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) toast(t("kit.updated"), { ms: 6000, kind: "ok", at: "page" });
  });
}

// ---------- sounds: short synthesised ticks, quiet, one setting for every lab (DESIGN.md §5) ----------
// Level: every sound peaks between -22 and -27 dBFS, about 20 dB under music at the same volume (ticks 8 dB lower),
// so they are on by default and the device's own volume is the only volume control.
// tap: any button; page / pageShut: a tab opening or closing its page; on / off: a switch, chip or segment turning on or
// off; open / close: the phone's panel moved by its other controls (phone.js); pick, tick, stop: dropdowns and sliders.
// Labs may call sound(name) for their own moments. On iOS the "ambient" audio session follows the silent switch.
let audio = null;
let lastSound = 0;
const SOUND_KEY = "kit.sound";
export function soundOn() {
  try {
    // on until someone turns them off; quiet enough for a classroom, and on iPhones the silent switch mutes them
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch (e) {
    return true;
  }
}
export function setSound(on) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch (e) {}
  if (on) sound("on");
  haptic(on ? "on" : "off");
}

// ---------- the moving pictures of the other views (stage.js): one setting for every lab, on by default ----------
const PICTURES_KEY = "kit.pictures";
export function picturesOn() {
  try {
    return localStorage.getItem(PICTURES_KEY) !== "off";
  } catch (e) {
    return true;
  }
}
export function setPictures(on) {
  try {
    localStorage.setItem(PICTURES_KEY, on ? "on" : "off");
  } catch (e) {}
}

// ---------- haptics: a short buzz under the finger for the same moments, phones only, a setting of its own ----------
// Android: navigator.vibrate. iPhone (iOS 18+): Safari has no vibrate, but toggling a native switch (<input switch>) gives
// the system's own tap, so a hidden one is flipped; its click is stopped at the window so no handler takes it for a press.
const HAPTIC_KEY = "kit.haptic";
// milliseconds on Android; on an iPhone any entry is one tap
const BUZZ = { on: 10, off: 10, pick: 10, tick: 5, stop: 20 };
let hapticEl = null;
let lastBuzz = 0;
const isIPhone = () => /iPhone/.test(navigator.userAgent) && "switch" in HTMLInputElement.prototype;
export function canHaptic() {
  try {
    return matchMedia("(pointer: coarse)").matches && ("vibrate" in navigator || isIPhone());
  } catch (e) {
    return false;
  }
}
export function hapticOn() {
  try {
    return localStorage.getItem(HAPTIC_KEY) !== "off";
  } catch (e) {
    return true;
  }
}
export function setHaptic(on) {
  try {
    localStorage.setItem(HAPTIC_KEY, on ? "on" : "off");
  } catch (e) {}
}
// name: a key of BUZZ; ticks at most one every 40 ms
export function haptic(name) {
  if (!BUZZ[name] || !hapticOn() || !canHaptic()) return;
  const now = performance.now();
  if (name === "tick" && now - lastBuzz < 40) return;
  lastBuzz = now;
  try {
    if ("vibrate" in navigator) return void navigator.vibrate(BUZZ[name]);
    if (!hapticEl) {
      hapticEl = document.createElement("label");
      hapticEl.setAttribute("aria-hidden", "true");
      hapticEl.style.display = "none";
      const sw = document.createElement("input");
      sw.type = "checkbox";
      sw.setAttribute("switch", "");
      sw.tabIndex = -1;
      hapticEl.append(sw);
      document.head.append(hapticEl);
      const stop = (e) => hapticEl.contains(e.target) && e.stopImmediatePropagation();
      for (const type of ["click", "input", "change"]) addEventListener(type, stop, true);
    }
    hapticEl.click();
  } catch (e) {}
}
// [wave, frequency, length, volume, delay, end frequency]: square blips and a noise clack, chiptune more than chime
const TONES = {
  tap: [["noise", 2400, 0.025, 0.09], ["square", 150, 0.03, 0.025, 0, 90]],
  on: [["square", 440, 0.035, 0.03], ["square", 880, 0.06, 0.03, 0.035]],
  off: [["square", 660, 0.035, 0.03], ["square", 330, 0.06, 0.03, 0.035]],
  open: [["square", 392, 0.03, 0.025], ["square", 523, 0.03, 0.025, 0.03], ["square", 784, 0.06, 0.025, 0.06]],
  close: [["square", 784, 0.03, 0.025], ["square", 523, 0.03, 0.025, 0.03], ["square", 392, 0.06, 0.025, 0.06]],
  done: [["square", 523, 0.05, 0.025], ["square", 659, 0.05, 0.025, 0.06], ["square", 784, 0.05, 0.025, 0.12], ["square", 1047, 0.14, 0.03, 0.18]],
  pick: [["noise", 2400, 0.025, 0.09], ["square", 523, 0.03, 0.025, 0.02], ["square", 784, 0.05, 0.025, 0.05]],
  // a slider detent: p from 0 to 1 sets the pitch, two octaves from 260 Hz
  tick: (p = 0.5) => [["square", 260 * 4 ** p, 0.014, 0.018]],
  // a slider hitting either end
  stop: [["noise", 600, 0.05, 0.13], ["square", 95, 0.05, 0.03, 0, 60]],
  // paper: a tab turns a page (a rustle rising through three grains), closing lays it down (falling, then a soft pat)
  page: [["noise", 1400, 0.05, 0.11, 0, 3200], ["noise", 2600, 0.045, 0.09, 0.022, 5200], ["noise", 4200, 0.04, 0.055, 0.045, 7000]],
  pageShut: [["noise", 4800, 0.045, 0.07, 0, 2200], ["noise", 2400, 0.04, 0.08, 0.025, 1200], ["noise", 700, 0.035, 0.12, 0.055]],
};
// paper needs its highs: these sounds skip most of the chiptune's low-pass
const BRIGHT = { page: 9000, pageShut: 9000 };
let noise = null;
// name: a key of TONES; arg goes to the tones that take one (tick: 0 to 1)
export function sound(name, arg) {
  if (!soundOn() || !TONES[name]) return;
  const tones = typeof TONES[name] === "function" ? TONES[name](arg) : TONES[name];
  lastSound = performance.now();
  try {
    if (!audio) {
      if (navigator.audioSession) navigator.audioSession.type = "ambient";
      audio = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audio.state === "suspended") audio.resume();
    const out = audio.createBiquadFilter();
    out.type = "lowpass";
    out.frequency.value = BRIGHT[name] || 3200;
    out.connect(audio.destination);
    const t0 = audio.currentTime + 0.005;
    for (const [wave, f, len, vol, delay = 0, f2] of tones) {
      const s = t0 + delay;
      const g = audio.createGain();
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(vol, s + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, s + len);
      g.connect(out);
      let src;
      if (wave === "noise") {
        if (!noise) {
          noise = audio.createBuffer(1, audio.sampleRate * 0.1, audio.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        src = audio.createBufferSource();
        src.buffer = noise;
        const bp = audio.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(f, s);
        if (f2) bp.frequency.exponentialRampToValueAtTime(f2, s + len);
        bp.Q.value = 1.2;
        src.connect(bp).connect(g);
      } else {
        src = audio.createOscillator();
        src.type = wave;
        src.frequency.setValueAtTime(f, s);
        if (f2) src.frequency.exponentialRampToValueAtTime(f2, s + len);
        src.connect(g);
      }
      src.start(s);
      src.stop(s + len + 0.02);
    }
  } catch (e) {}
}
// every press gets a tick, or on / off when it is a switch: read the state after the lab's own handler has run
function setupSounds() {
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest("button, [role=tab], summary") : null;
      if (!el || el.disabled || el.closest("[data-kit-sound]")) return;
      const toggle = el.hasAttribute("aria-pressed") || el.classList.contains("tg") || el.classList.contains("lg");
      const t0 = performance.now();
      // after the handlers: a press that opened or closed a panel already made its own sound
      setTimeout(() => {
        if (lastSound > t0) return;
        // a tab turns a page
        if (el.matches(".tab, [role=tab]")) return sound("page");
        if (!toggle) return sound("tap");
        const cue = el.getAttribute("aria-pressed") === "true" || el.classList.contains("on") ? "on" : "off";
        sound(cue);
        haptic(cue);
      }, 20);
    },
    true,
  );
  const quiet = (el) => el.closest("[data-kit-sound]");
  // dropdowns: a clack when they open, a pick when the choice changes
  document.addEventListener("pointerdown", (e) => e.target instanceof HTMLSelectElement && !e.target.disabled && !quiet(e.target) && sound("tap"), true);
  document.addEventListener("change", (e) => {
    if (!(e.target instanceof HTMLSelectElement) || quiet(e.target)) return;
    sound("pick");
    haptic("pick");
  }, true);
  // sliders tick as they move (detent)
  document.addEventListener(
    "input",
    (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.type !== "range" || quiet(el)) return;
      const lo = el.min === "" ? 0 : +el.min,
        hi = el.max === "" ? 100 : +el.max;
      detent(el, hi > lo ? Math.min(1, Math.max(0, (+el.value - lo) / (hi - lo))) : 0);
    },
    true,
  );
}
// a tick at each of 20 detents, higher towards the top of the range (at most one every 30 ms), a clunk at either end.
// el: the control that moves; p: where it is, 0 to 1. For sliders, dials and every other control that runs along a range
const detents = new WeakMap();
let lastTick = 0;
export function detent(el, p) {
  const d = p <= 0 ? -1 : p >= 1 ? 21 : Math.round(p * 20);
  if (detents.get(el) === d) return;
  detents.set(el, d);
  const now = performance.now();
  if (p <= 0 || p >= 1) {
    sound("stop");
    haptic("stop");
  } else if (now - lastTick > 30) {
    lastTick = now;
    sound("tick", p);
    haptic("tick");
  }
}

// tab rows: .tight when the labels do not fit on one line (kit.css then shows icons, and the label of the open tab only)
function fitTabs(row) {
  const f = () => {
    row.classList.remove("tight");
    if (row.scrollWidth > row.clientWidth + 1) row.classList.add("tight");
  };
  const ro = new ResizeObserver(f);
  ro.observe(row);
  for (const k of row.children) ro.observe(k);
  // buttons added later (phone.js puts the full-screen button and the gear in the row)
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && ro.observe(n)))).observe(row, { childList: true });
  onLang(() => requestAnimationFrame(f));
}

// slide rows (.slide): fade the edge that has more chips behind it; initKit wires those in the page, call it for later ones
export function slide(el) {
  if (!el || el.dataset.kitSlide) return;
  el.dataset.kitSlide = "1";
  const f = () => {
    el.classList.toggle("fade-l", el.scrollLeft > 2);
    el.classList.toggle("fade-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };
  el.addEventListener("scroll", f, { passive: true });
  // a mouse wheel (vertical only) slides the row while it has room to go; at the ends the page scrolls as usual
  el.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0 || (e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    },
    { passive: false },
  );
  new ResizeObserver(f).observe(el);
  new MutationObserver(f).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  f();
}

// ---------- sliders (DESIGN.md): the fill, the value sticker while it is dragged, the default arrow ----------
// kit.css draws them from --p (where the value is, 0 to 1), --d (where the default is) and --vt (the slider's top in its .ctl)
// (looked up on first use: kit.js also loads in Node for the tests, where there is no DOM)
let RANGE_VALUE = null,
  RANGE_NUMBER = null,
  sliderBoxes = null;
function rangeAt(el, v) {
  const lo = el.min === "" ? 0 : +el.min,
    hi = el.max === "" ? 100 : +el.max;
  return hi > lo ? Math.min(1, Math.max(0, (+v - lo) / (hi - lo))) : 0;
}
function syncSlider(el) {
  const p = rangeAt(el, RANGE_VALUE.get.call(el)),
    ctl = el.parentElement;
  el.style.setProperty("--p", p);
  if (!ctl || !ctl.classList.contains("kit-sl")) return;
  ctl.style.setProperty("--p", p);
  ctl.style.setProperty("--vt", el.offsetTop + "px");
  if (el.dataset.default == null) return;
  const d = rangeAt(el, el.dataset.default);
  ctl.style.setProperty("--d", d);
  // the arrow sinks away wherever the cap would touch it (cap 16 px + arrow 12 px wide; the centre runs over width − 16 px)
  ctl.classList.toggle("at-def", Math.abs(p - d) * (el.clientWidth - 16) < 15);
}
// the sticker shows what the label shows (the lab's own formatting and unit), read once the lab's handler has run
function syncSticker(el) {
  const ctl = el.parentElement,
    tag = ctl && ctl.querySelector(":scope > .kit-val");
  if (!tag) return;
  const b = ctl.querySelector("label b");
  tag.textContent = b && b.textContent.trim() ? b.textContent : RANGE_VALUE.get.call(el);
  // at either end the label slides inwards so it stays inside the .ctl (no sideways scrollbar), its point still on the cap
  const x = el.offsetLeft + 8 + rangeAt(el, RANGE_VALUE.get.call(el)) * (el.clientWidth - 16),
    half = tag.offsetWidth / 2 + 5,
    w = ctl.clientWidth;
  tag.style.setProperty("--sx", Math.round(x - half < 0 ? half - x : x + half > w ? w - half - x : 0) + "px");
}
// initKit wires the sliders in the page; call it for sliders a lab adds later
export function sliders(root = document) {
  RANGE_VALUE ||= Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  RANGE_NUMBER ||= Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "valueAsNumber");
  // a slider's top in its .ctl changes when the label above it wraps or its panel is shown (hidden, it measures 0)
  sliderBoxes ||= new ResizeObserver((es) =>
    es.forEach((e) => {
      const el = e.target.querySelector(':scope > input[type="range"]');
      if (el) syncSlider(el);
    }),
  );
  for (const el of root.querySelectorAll('input[type="range"]')) {
    if (el.dataset.kitSl) continue;
    el.dataset.kitSl = "1";
    // a value set in code (a preset, a reset) moves the fill too
    Object.defineProperty(el, "value", {
      configurable: true,
      get() {
        return RANGE_VALUE.get.call(this);
      },
      set(v) {
        RANGE_VALUE.set.call(this, v);
        syncSlider(this);
      },
    });
    Object.defineProperty(el, "valueAsNumber", {
      configurable: true,
      get() {
        return RANGE_NUMBER.get.call(this);
      },
      set(v) {
        RANGE_NUMBER.set.call(this, v);
        syncSlider(this);
      },
    });
    const ctl = el.parentElement;
    if (ctl && ctl.classList.contains("ctl")) {
      ctl.classList.add("kit-sl");
      sliderBoxes.observe(ctl);
      const tag = document.createElement("span");
      tag.className = "kit-val";
      tag.setAttribute("aria-hidden", "true");
      ctl.append(tag);
      let drag = false;
      const up = () => {
        drag = false;
        ctl.classList.remove("held");
      };
      // a finger, a pen or a mouse: the keyboard's arrows step it without one, the label is enough there
      el.addEventListener("pointerdown", () => {
        drag = true;
        // a mouse let go outside the slider still ends the drag
        window.addEventListener("pointerup", up, { once: true });
      });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, up);
      // only once the value really moves: a swipe that scrolls past the slider shows nothing
      el.addEventListener("input", () => {
        if (drag) ctl.classList.add("held");
        requestAnimationFrame(() => syncSticker(el));
      });
    }
    el.addEventListener("input", () => syncSlider(el));
    syncSlider(el);
  }
}
// the arrow at each slider's default: data-default in the markup, or call this once the lab has set its starting values
export function markDefaults(root = document) {
  sliders(root);
  for (const el of root.querySelectorAll('input[type="range"]')) {
    if (el.dataset.default == null) el.dataset.default = RANGE_VALUE.get.call(el);
    const ctl = el.parentElement;
    if (ctl && ctl.classList.contains("kit-sl") && !ctl.querySelector(":scope > .kit-def")) {
      const a = document.createElement("span");
      a.className = "kit-def";
      a.setAttribute("aria-hidden", "true");
      ctl.append(a);
    }
    syncSlider(el);
  }
}

// ---------- entrance and exit dither ----------
// The entrance dither: each block of the lab (the header, then the layout's blocks) materialises out of the page's own
// paper in an ordered dither (8x8 Bayer, 64 levels, 4 px crisp cells, as on the labs home page) while it glides into
// place (kit.css, kit-in), with the same delay and length as its glide, so the dither and the pop are one gesture.
// The dither travels the way the block moves: up through the stage and the panel, which rise from below, down through
// the header, which drops from above. It is a CSS mask: a 32 px wide Bayer ramp (a wide fade zone, then solid) slid
// across the block, one image per block size; the mask is removed as soon as the block is in.
// Leaving by the home button or All labs plays the very same thing backwards: last block first, each one sinking
// (kit-out) while the dither eats it from the far side, until only the paper is left for the home page to start from.
const BAYER8 = new Float32Array(64);
{
  const m = [
    0, 32, 8, 40, 2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ];
  for (let i = 0; i < 64; i++) BAYER8[i] = (m[i] + 0.5) / 64;
}

const DITHER_CELL = 4; // px, matching home/transition.js
const DITHER_TILE = 8 * DITHER_CELL; // 32 px: one Bayer tile across
const DITHER_FRINGE = 0.75; // height of the fade zone, as a fraction of the block's height...
const FRINGE_MIN = 160; // ...but never thinner than this
const FRINGE_MAX = 560; // nor wider than this
const DITHER_BLEED = 24; // the solid part reaches this far past the block, so its hard shadow is not cut off
const HOLD_MS = 160; // a moment on the bare paper, so plots and canvases paint before anything moves
const ENTER_MS = 1050; // html.kit-enter lifetime, long enough for the last block's glide (kit.css)
const LEAVE_KEY = "kit.leave"; // sessionStorage: the paper a lab left on, read by the home page

let enterTimer = 0;
let holdTimer = 0;
let ditherRaf = 0;

// coming in: fast, then easing into place, like the glide; going out: the same curve played backwards
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const snap = (v) => Math.round(v / DITHER_CELL) * DITHER_CELL;
// the ramp only ever moves by whole Bayer tiles: the pattern stays put on the block and only its threshold changes, so
// each pixel turns on once (off once, leaving) instead of flickering as the pattern scrolls past small things like the
// wordmark and the header's icons
const snapTile = (v) => Math.round(v / DITHER_TILE) * DITHER_TILE;

const maskCache = new Map();
// the ramp for a block of height h: up (the block rises), the fade zone on top and the solid below; down (the
// header drops), the solid on top and the fade zone below. Alpha only: the mask keeps where it is opaque.
function rampMask(h, f, down) {
  const key = `${h},${f},${down}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const solid = h + DITHER_BLEED * 2;
  const H = f + solid;
  const cv = document.createElement("canvas");
  cv.width = DITHER_TILE;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, down ? 0 : f, DITHER_TILE, solid);
  const rows = f / DITHER_CELL;
  for (let r = 0; r < rows; r++) {
    // density through the fade zone: 0 at its far edge, 1 where it meets the solid
    const t = smooth((r + 0.5) / rows);
    const y = down ? H - (r + 1) * DITHER_CELL : r * DITHER_CELL;
    const bRow = (r & 7) << 3;
    for (let c = 0; c < 8; c++) if (BAYER8[bRow + c] < t) ctx.fillRect(c * DITHER_CELL, y, DITHER_CELL, DITHER_CELL);
  }
  const url = cv.toDataURL("image/png");
  if (maskCache.size > 24) maskCache.clear();
  maskCache.set(key, url);
  return url;
}

// a CSS time ("0.12s" or "120ms", the first of a list) in milliseconds
const cssMs = (v) => {
  const x = parseFloat(String(v).split(",")[0]);
  return Number.isFinite(x) ? (/ms\s*$/.test(String(v).split(",")[0]) ? x : x * 1000) : 0;
};

// the blocks that come in, each with its ramp; delay and length are read later from its CSS animation
// A block with no box of its own (display: contents, like the panel of a phone composition, kit/phone.css) comes in
// as its children: they are the boxes on screen. Every block on screen is covered, so nothing shows before its turn.
function entranceBlocks() {
  const out = [];
  for (const el of document.querySelectorAll(".top, .layout > *")) {
    if (getComputedStyle(el).display === "contents") out.push(...el.children);
    else out.push(el);
  }
  return out;
}
function ditherBlocks() {
  return entranceBlocks()
    .filter((el) => el.offsetHeight > 0)
    .map((el) => {
      const h = snap(el.offsetHeight) || DITHER_CELL;
      const f = snapTile(Math.min(FRINGE_MAX, Math.max(FRINGE_MIN, h * DITHER_FRINGE)));
      const down = el.classList.contains("top");
      return { el, h, f, down, url: rampMask(h, f, down), delay: 0, dur: 600 };
    });
}

// p: 0 the block is all paper (hidden), 1 all there. The ramp slides from beyond the far edge to over the block
function setDither(b, p) {
  const st = b.el.style;
  if (p === null) {
    for (const k of ["mask-image", "mask-repeat", "mask-size", "mask-position", "mask-clip"]) {
      st.removeProperty(k);
      st.removeProperty(`-webkit-${k}`);
    }
    b.masked = false;
    b.y = undefined;
    return;
  }
  const span = b.h + b.f + DITHER_BLEED;
  const y = b.down ? snapTile(-(b.f + b.h + DITHER_BLEED * 2) + p * span) : snapTile(b.h + DITHER_BLEED - p * span) - DITHER_BLEED;
  if (y === b.y) return;
  b.y = y;
  const pos = `0 ${y}px`;
  if (!b.masked) {
    b.masked = true;
    for (const pre of ["", "-webkit-"]) {
      st.setProperty(`${pre}mask-image`, `url("${b.url}")`);
      st.setProperty(`${pre}mask-repeat`, "repeat-x");
      st.setProperty(`${pre}mask-size`, `${DITHER_TILE}px ${b.f + b.h + DITHER_BLEED * 2}px`);
      st.setProperty(`${pre}mask-clip`, "no-clip");
    }
  }
  st.setProperty("mask-position", pos);
  st.setProperty("-webkit-mask-position", pos);
}

// read each block's own animation (kit-in or kit-out), so the dither keeps exactly its delay and length
function syncToCSS(blocks) {
  for (const b of blocks) {
    const cs = getComputedStyle(b.el);
    b.delay = cssMs(cs.animationDelay);
    b.dur = cssMs(cs.animationDuration) || 600;
  }
}

function runDither(blocks, coming, done) {
  cancelAnimationFrame(ditherRaf);
  const t0 = performance.now();
  const step = (now) => {
    let busy = false;
    for (const b of blocks) {
      // the window may still settle while the blocks come in (a phone's bars): a block that grows keeps a ramp its size
      if (coming && b.el.offsetHeight > b.h + DITHER_CELL) {
        const h = snap(b.el.offsetHeight);
        setDither(b, null);
        Object.assign(b, { h, url: rampMask(h, b.f, b.down) });
      }
      const t = Math.min(1, Math.max(0, (now - t0 - b.delay) / b.dur));
      if (t < 1) busy = true;
      // going out is coming in backwards: p(t) of the way out is p(1 - t) of the way in
      setDither(b, coming ? easeOut(t) : easeOut(1 - t));
    }
    if (busy) ditherRaf = requestAnimationFrame(step);
    else {
      ditherRaf = 0;
      done?.();
    }
  };
  ditherRaf = requestAnimationFrame(step);
}

function hideBlocks() {
  for (const b of ditherBlocks()) setDither(b, 0);
}

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// only a lab page (a header followed by the kit layout) comes in and leaves this way, as with the entrance
const hasKitLayout = () => !!document.querySelector(".top ~ .layout");

// toasts wait while a lab page comes in; if the entrance never ends (an error), they show after 4 s anyway
function holdToasts() {
  if (!hasKitLayout()) return;
  toastHeld = true;
  clearTimeout(toastSafety);
  toastSafety = setTimeout(releaseToast, 4000);
}

function playEntrance() {
  const root = document.documentElement;
  clearTimeout(holdTimer);
  clearTimeout(enterTimer);
  cancelAnimationFrame(ditherRaf);
  const dither = !reducedMotion() && hasKitLayout();
  holdToasts();
  root.classList.remove("kit-enter", "kit-leave");
  let blocks = [];
  if (dither) {
    // the blocks start as paper, in the same frame they stop waiting unseen: nothing flashes
    root.classList.add("kit-dither");
    blocks = ditherBlocks();
    for (const b of blocks) setDither(b, 0);
  }
  // the loading tiles (kit.css), if the lab took long enough to show them, fade in the moment on the bare paper; they
  // go in the same style change that ends the wait, so they fade from where they are
  const unload = hasKitLayout() && !root.classList.contains("kit-ready");
  if (unload) root.classList.add("kit-unload");
  root.classList.add("kit-ready");
  holdTimer = setTimeout(() => {
    root.classList.remove("kit-unload");
    requestAnimationFrame(() => {
      root.classList.add("kit-enter");
      enterTimer = setTimeout(() => {
        root.classList.remove("kit-enter");
        releaseToast();
      }, ENTER_MS);
      if (!dither) return;
      syncToCSS(blocks);
      runDither(blocks, true, () => {
        for (const b of blocks) setDither(b, null);
        root.classList.remove("kit-dither");
        releaseToast();
      });
    });
  }, dither || unload ? HOLD_MS : 0);
}

// Replay the dither + panel entrance (used by demo.html's Effects tab). With { loading: ms } the page first goes back
// to waiting, as if the lab took that long to load: the blocks hide and the loading tiles come up (after 0.35 s).
export function replayEntrance({ loading = 0 } = {}) {
  if (!(loading > 0) || !hasKitLayout()) return playEntrance();
  const root = document.documentElement;
  clearTimeout(holdTimer);
  clearTimeout(enterTimer);
  cancelAnimationFrame(ditherRaf);
  for (const b of ditherBlocks()) setDither(b, null);
  root.classList.remove("kit-ready", "kit-enter", "kit-leave", "kit-dither", "kit-unload");
  holdToasts();
  holdTimer = setTimeout(playEntrance, loading);
}

// Leaving for the home page by the kit's own links (the home button, the menu's "All labs"): the opening in reverse.
// The blocks sink and dither away, last one first; the lab's paper is left for the home page to start from; then the
// page goes. If the home page is the page just before this one in the tab's history (the lab was opened from it), the
// browser goes back to it, which restores it from its cache at once, with no start-up wait.
// The listener runs in the capture phase: the settings menu stops its clicks from reaching the document.
// Modified clicks open a tab as usual.
function leaveDithered() {
  if (!cfg.landing) return;
  let leaving = false;
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || leaving || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target && a.target !== "_self") return;
      const url = new URL(a.getAttribute("href"), location.href);
      if (url.href !== new URL(cfg.landing, location.href).href || url.origin !== location.origin) return;
      if (reducedMotion() || !hasKitLayout()) return;
      e.preventDefault();
      e.stopPropagation();
      leaving = true;
      try {
        const cs = getComputedStyle(document.body);
        const rgb = (cs.backgroundColor.match(/\d+/g) || []).slice(0, 3).map(Number);
        sessionStorage.setItem(
          LEAVE_KEY,
          JSON.stringify({
            slug: location.pathname.split("/").filter(Boolean)[0] || "",
            bg: cs.backgroundColor,
            grid: getComputedStyle(document.documentElement).getPropertyValue("--bgline").trim(),
            rgb,
            t: Date.now(),
          }),
        );
      } catch (err) {
        /* no storage: the home page falls back to the lab's palette */
      }
      closeMenu(false);
      clearTimeout(holdTimer);
      clearTimeout(enterTimer);
      cancelAnimationFrame(ditherRaf);
      const root = document.documentElement;
      const blocks = ditherBlocks();
      root.classList.remove("kit-enter");
      root.classList.add("kit-leave", "kit-dither");
      syncToCSS(blocks);
      const go = () => {
        leaving = false;
        const nav = window.navigation;
        const strip = (u) => {
          const x = new URL(u);
          x.hash = "";
          return x.href;
        };
        const prev = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1] : null;
        if (prev?.url && strip(prev.url) === strip(url.href)) {
          nav.traverseTo(prev.key).finished.catch(() => location.assign(url.href));
        } else location.assign(url.href);
      };
      runDither(blocks, false, go);
    },
    true,
  );
}

// Back on a lab from the browser's cache (Forward from the home page, or Back to it): the page comes back exactly as it
// was left, so the entrance would not play. It plays again: the blocks dither in and glide, as on a first visit.
function reenterFromCache() {
  // going into the cache, the blocks turn to paper (if they have not already gone that way), so the page comes back
  // with no flash of the old view
  window.addEventListener("pagehide", (e) => {
    if (e.persisted && hasKitLayout() && !reducedMotion()) {
      cancelAnimationFrame(ditherRaf);
      hideBlocks();
    }
  });
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted || !hasKitLayout()) return;
    if (reducedMotion()) {
      document.documentElement.classList.remove("kit-leave", "kit-dither");
      for (const b of ditherBlocks()) setDither(b, null);
      return;
    }
    playEntrance();
  });
}

// the entrance (kit.css): once the kit's fonts are in (at most 1.5 s) and the lab's own start-up after initKit() has run
// (two frames), html.kit-ready shows the lab and html.kit-enter plays its entrance once. The fonts are asked for by name:
// fonts.ready alone can resolve before the browser has even started on them, and the swap would then show
function enter() {
  const root = document.documentElement;
  if (root.classList.contains("kit-ready")) return;
  const fonts = document.fonts
    ? Promise.all(['400 1em "Space Mono"', '700 1em "Space Mono"', '900 1em "Unbounded"'].map((f) => document.fonts.load(f).catch(() => {})))
    : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).then(() =>
    requestAnimationFrame(() => requestAnimationFrame(() => playEntrance())),
  );
}

// ---------- around the stage (DESIGN.md §4; the stage itself is stage.js): the wide view, names for icon-only buttons ----------
export const WIDE_QUERY = "(min-width: 921px) and (min-height: 601px), (orientation: landscape) and (min-height: 601px)";
const CELLS = ".console button, .console select, .palette button, .kit-widen, .kit-wide .tabs .tab";
let wideMedia = null;
let wideBtn = null;
export const isWide = () => document.documentElement.classList.contains("kit-wide");
// the panel folds into its strip of tabs and the stage takes the whole window; remembered per lab
export function setWide(on, { quiet = false } = {}) {
  document.documentElement.classList.toggle("kit-wide", on);
  store.set("wide", on ? "1" : "0");
  faceWide();
  if (quiet) return;
  sound(on ? "close" : "open");
  dispatchEvent(new Event("resize")); // for a lab that only listens to the window
}
function faceWide() {
  if (!wideBtn) return;
  wideBtn.innerHTML = icon("aside");
  wideBtn.setAttribute("aria-label", t(isWide() ? "kit.narrow" : "kit.wide"));
  wideBtn.setAttribute("aria-pressed", String(isWide()));
}
function setupWide(tabs) {
  wideMedia = matchMedia(WIDE_QUERY);
  const key = "l"; // free in every lab (F is taken in several)
  wideBtn = document.createElement("button");
  wideBtn.type = "button";
  wideBtn.className = "kit-widen";
  wideBtn.setAttribute("aria-keyshortcuts", key.toUpperCase());
  wideBtn.addEventListener("click", () => setWide(!isWide()));
  tabs.after(wideBtn); // at the end of the row of tabs, and not one of them
  // the same grammar as on a phone: a tab brings the panel back on that page, the open tab folds it away
  tabs.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest(".tab");
      if (!b || !wideMedia.matches) return;
      if (isWide()) setWide(false);
      else if (b.matches('.on, [aria-selected="true"]')) {
        e.stopPropagation();
        setWide(true);
      }
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== key || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !wideMedia.matches) return;
    if (e.target.matches?.("input:not([type=range]), textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
    setWide(!isWide());
  });
  if (store.get("wide") === "1") setWide(true, { quiet: true });
  faceWide();
  onLang(faceWide);
}
// an icon-only button is named by the word it hides, or by its title
function nameCells(root) {
  for (const b of root.querySelectorAll("button")) {
    const fromText = b.querySelector(".lbl, .t")?.textContent.trim();
    if (fromText) {
      if (b.getAttribute("aria-label") !== fromText) b.setAttribute("aria-label", fromText);
      delete b.dataset.kitAutoLabel;
    } else if (b.title && (!b.getAttribute("aria-label") || b.dataset.kitAutoLabel === "1")) {
      b.dataset.kitAutoLabel = "1";
      if (b.getAttribute("aria-label") !== b.title) b.setAttribute("aria-label", b.title);
    }
  }
}
const KEYS = { Space: "␣", ArrowRight: "→", ArrowLeft: "←", ArrowUp: "↑", ArrowDown: "↓" };
// the name of a cell (and its key) next to it, at once: the native title is slow and has no key. Mouse and keyboard only
function setupTips() {
  const tip = document.createElement("div");
  tip.className = "kit-tip";
  tip.setAttribute("aria-hidden", "true");
  tip.hidden = true;
  document.body.append(tip);
  let at = null,
    timer = 0,
    warm = 0,
    title = null;
  const hide = () => {
    clearTimeout(timer);
    if (at && title && !at.title) at.title = title;
    if (!tip.hidden) warm = performance.now();
    at = title = null;
    tip.hidden = true;
  };
  const place = () => {
    if (!at || !at.isConnected) return hide();
    const text = title || at.getAttribute("aria-label") || at.textContent.trim();
    if (!text) return;
    const keys = at.getAttribute("aria-keyshortcuts");
    if (!keys && at.innerText.trim() === text) return; // the word is already there
    tip.textContent = text;
    if (keys) {
      const k = document.createElement("kbd");
      k.textContent = KEYS[keys] || keys;
      tip.append(k);
    }
    tip.hidden = false;
    const r = at.getBoundingClientRect(),
      w = tip.offsetWidth,
      h = tip.offsetHeight,
      side = at.closest(".palette") ? 1 : at.closest(".panel") ? -1 : 0;
    const x = side > 0 ? r.right + 8 : side < 0 ? r.left - w - 8 : r.left + r.width / 2 - w / 2,
      y = side ? r.top + r.height / 2 - h / 2 : r.top - h - 10;
    tip.style.left = Math.round(Math.max(6, Math.min(innerWidth - w - 6, x))) + "px";
    tip.style.top = Math.round(Math.max(6, Math.min(innerHeight - h - 6, y))) + "px";
  };
  const show = (el) => {
    if (el === at) return;
    hide();
    if (!el) return;
    at = el;
    title = el.title;
    if (title) el.removeAttribute("title");
    timer = setTimeout(place, performance.now() - warm < 400 ? 0 : 320);
  };
  document.addEventListener("pointerover", (e) => e.pointerType === "mouse" && show(e.target.closest?.(CELLS) || null));
  document.addEventListener("pointerdown", () => hide(), true);
  document.addEventListener("focusin", (e) => e.target.matches?.(CELLS) && e.target.matches(":focus-visible") && show(e.target));
  document.addEventListener("focusout", hide);
  document.documentElement.addEventListener("pointerleave", hide);
}
function setupAround() {
  const s = setupStage(),
    tabs = document.querySelector(".layout > .panel > .tabs");
  if (tabs) setupWide(tabs);
  const zones = s ? [s.desk, ...s.stage.querySelectorAll(".palette, .cells")] : [];
  if (tabs) zones.push(tabs);
  for (const z of zones) {
    nameCells(z);
    new MutationObserver(() => nameCells(z)).observe(z, { childList: true, subtree: true, characterData: true });
  }
  if (s) {
    const name = () => {
      for (const [sel, k, role] of [[".console", "kit.console", "toolbar"], [".palette.hand", "kit.tools", "toolbar"], [".palette.views, .pics", "kit.views", "group"], [".kit-list", "kit.shown", "group"]])
        for (const z of s.stage.querySelectorAll(sel)) {
          z.setAttribute("role", role);
          z.setAttribute("aria-label", t(k));
        }
    };
    name();
    onLang(name);
  }
  setupTips();
}

// ---------- init ----------
// initKit({ slug, name, version, strings: { it, en }, menu: [{ icon, label, onClick, value?, hidden?, keepOpen? }] })
export function initKit(options = {}) {
  Object.assign(cfg, options);
  dict = {
    it: { ...KIT_STRINGS.it, ...(cfg.strings.it || {}) },
    en: { ...KIT_STRINGS.en, ...(cfg.strings.en || {}) },
  };
  lang = pickLang();
  const savedTheme = store.get("theme");
  theme = ["auto", "light", "dark"].includes(savedTheme) ? savedTheme : "auto";
  setupHeader();
  applyTheme();
  applyI18n();
  if (darkQuery) darkQuery.addEventListener("change", () => theme === "auto" && applyTheme());
  if (cfg.guardSliders) guardSliders();
  enhanceNumbers(document);
  setupSounds();
  sliders();
  document.querySelectorAll(".slide").forEach(slide);
  document.querySelectorAll(".tabs").forEach(fitTabs);
  setupAround();
  setupPWA();
  holdToasts();
  enter();
  leaveDithered();
  reenterFromCache();
  return { t, getLang, setLang, onLang, getTheme, setTheme, onTheme, isDark, readColors, toast, store };
}
export { enhanceNumbers };

// for tests in Node
export const _test = { KIT_STRINGS, setLangForTest: (l) => (lang = l) };
