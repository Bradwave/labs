// Relative Motion Lab · strings.js
// Italian and English strings (exact same keys in both languages).

export default {
  it: {
    "info.about":
      "Osserva un solo moto da due sistemi di riferimento affiancati e scopri come si compongono spostamento, velocità e accelerazione.",
    "help.body": `
      <h3>Come funziona</h3>
      <p>
        Un solo oggetto si muove. Due osservatori lo descrivono: <b class="s">S</b> è il sistema fisso,
        <b class="p">S′</b> si muove rispetto a S. Se S′ trasla soltanto (i suoi assi restano paralleli a quelli di S),
        valgono le leggi classiche:
      </p>
      <ul>
        <li><i class="q">Δr</i> = <i class="q">Δr</i>′ + <i class="q">ΔR</i></li>
        <li><i class="q">v</i> = <i class="q">v</i>′ + <i class="q">V</i></li>
        <li><i class="q">a</i> = <i class="q">a</i>′ + <i class="q">A</i></li>
      </ul>
      <p>
        <i class="q">R</i>, <i class="q">V</i>, <i class="q">A</i> sono la posizione, la velocità e l'accelerazione
        dell'origine O′ misurate in S.
      </p>
      <h3>Colori e frecce</h3>
      <div class="legend" id="legend2"></div>
      <p>
        La griglia di ciascun pannello è continua; quella dell'altro sistema è arancione tratteggiata e scorre sullo sfondo.
        Le frecce di velocità usano la stessa scala nei due pannelli, e così quelle di accelerazione. Le posizioni usano lo zoom
        di ciascun pannello, a meno che non attivi <b>stessa scala</b>.
      </p>
      <h3>Prevedi, poi rivela</h3>
      <p>
        Premi <b>Prevedi</b>. Il pannello del sistema da ricavare nasconde l'oggetto. Traccia la traiettoria che ti aspetti
        con il dito o il mouse, poi premi <b>Rivela</b>: il moto riparte e il tuo schizzo resta sopra per il confronto.
      </p>
      <h3>Sistemi rotanti</h3>
      <p>
        In Imposta, «Rotazione di S′» fa ruotare S′ con velocità angolare Ω. Compaiono allora termini aggiuntivi:
        <i class="q">v</i> = <i class="q">V</i> + <i class="q">v</i>′ + Ω×<i class="q">r</i>′ e
        <i class="q">a</i> = <i class="q">A</i> + <i class="q">a</i>′ + 2Ω×<i class="q">v</i>′ − Ω²<i class="q">r</i>′
        (termine di Coriolis e termine centripeto). Nella scheda Vettori, <i class="q">v</i>′ e <i class="q">a</i>′
        sono disegnati sugli assi di S così da poter sommare le frecce. Gli scenari della giostra e del giradischi usano questa modalità.
      </p>
      <h3>Costruisci il tuo moto</h3>
      <p>
        Scegli come si muove S′, poi come si muove l'oggetto e in quale sistema lo descrivi. Cambiare «dato in» mantiene i numeri
        ma ne cambia il significato, quindi cambia il moto.
      </p>
      <h3>Tastiera</h3>
      <p>
        <kbd>Spazio</kbd> avvia o mette in pausa, <kbd>←</kbd> <kbd>→</kbd> passo, <kbd>Home</kbd> o <kbd>R</kbd> torna all'inizio.
      </p>
      <h3>Link a uno scenario</h3>
      <p>
        Aggiungi il nome dello scenario dopo <code>#</code> alla fine dell'indirizzo per aprirlo direttamente:
        <span id="tokens"></span>.
      </p>`,

    play: "Avvia",
    pause: "Pausa",
    stepBack: "Passo indietro",
    stepFwd: "Passo avanti",
    reset: "Azzera",
    resetTip: "Torna all'inizio",
    "scrub.aria": "Tempo",
    "speed.aria": "Velocità di riproduzione",
    "preset.aria": "Scenario",
    "view.aria": "Sistemi da mostrare",
    "view.S": "S",
    "view.both": "Entrambi",
    "view.P": "S′",

    "pred.btn": "Prevedi",
    "pred.tip": "Traccia la traiettoria attesa, poi rivelala",
    "pred.clear": "Cancella",
    "pred.reveal": "Rivela",
    "pred.remove": "previsione",
    "pred.prompt": "Traccia la traiettoria che ti aspetti, vista {from}.",
    "pred.yours": "la tua previsione",
    "pred.start": "inizio",
    "pred.hidden": "Nascosto mentre prevedi.",

    "quick.aria": "Opzioni di visualizzazione",
    "chip.dr": "Δr",
    "chip.v": "v",
    "chip.a": "a",
    "chip.frame": "moto sist.",
    "chip.grid": "griglie",
    "chip.same": "stessa scala",
    "trail.aria": "Traiettoria",
    "trail.line": "scia: linea",
    "trail.strobe": "scia: strobo",
    "trail.off": "scia: nessuna",
    "note.lead": "Osserva bene.",
    "note.tip": "Tocca per espandere",

    "panel.seen": "Visto {from}",
    "panel.cvS": "Moto visto dal sistema S",
    "panel.cvP": "Moto visto dal sistema S′",
    "panel.grid": "griglia {step} {unit}",

    "legend.inS": "misurato in S",
    "legend.inP": "misurato in S′",
    "legend.frame": "un sistema rispetto all'altro",
    "legend.vel": "velocità",
    "legend.acc": "accelerazione",
    "legend.disp": "spostamento",

    "tab.vec": "Vettori",
    "tab.gr": "Grafici",
    "tab.cmp": "Confronta",
    "tab.set": "Imposta",

    "vec.aria": "Grandezza",
    "vec.cv": "Somma vettoriale",
    "vec.zero": "Tutti nulli in questo istante.",
    "vec.note.drRot":
      "Con un sistema rotante gli spostamenti non si sommano semplicemente, ma le posizioni sì: r = R + r′, con r′ disegnato sugli assi di S.",
    "vec.note.dr": "Spostamenti da t = 0.",
    "vec.note.vRot":
      "Ω×r′ è la velocità del punto di S′ in cui si trova l'oggetto. v′ è disegnato sugli assi di S.",
    "vec.note.aRot":
      "2Ω×v′ è il termine di Coriolis, −Ω²r′ il termine centripeto. a′ è disegnato sugli assi di S.",

    "gr.aria": "Grafico",
    "gr.cv": "Grafico nel tempo",
    "gr.note": "La parte tenue di ogni curva deve ancora avvenire; il cursore segna l'istante attuale.",
    "gr.turning": " (lungo gli assi rotanti)",
    "gr.posS": "{c} dell'oggetto in S",
    "gr.posP": "{c}′ dell'oggetto in S′{rot}",
    "gr.posF": "{C} di O′ in S",
    "gr.velS": "v<sub>{c}</sub> in S",
    "gr.velP": "v′<sub>{c}</sub> in S′{rot}",
    "gr.velF": "V<sub>{c}</sub> di O′ in S",

    "cmp.inS": "in S",
    "cmp.inP": "in S′",
    "cmp.pos": "posizione",
    "cmp.disp": "spostamento Δr",
    "cmp.since0": "{u}, da t = 0",
    "cmp.vel": "velocità",
    "cmp.speed": "modulo v",
    "cmp.acc": "accelerazione",
    "cmp.same": "uguali",
    "cmp.diff": "diversi",
    "cmp.msgRot":
      'S′ ruota (Ω ≠ 0): i suoi assi girano, quindi anche un oggetto fermo in S descrive un cerchio in S′. Compaiono termini aggiuntivi: <i class="q">v</i> = <i class="q">V</i> + <i class="q">v</i>′ + Ω×<i class="q">r</i>′ e <i class="q">a</i> = <i class="q">A</i> + <i class="q">a</i>′ + 2Ω×<i class="q">v</i>′ − Ω²<i class="q">r</i>′.',
    "cmp.msgInertial":
      'S′ si muove a velocità costante rispetto a S, quindi è anch\'esso inerziale: <i class="q">a</i>′ = <i class="q">a</i> in ogni istante. Posizioni, spostamenti e velocità possono comunque differire.',
    "cmp.msgAccel":
      'S′ accelera rispetto a S (<i class="q">A</i> ≠ 0), quindi i due osservatori discordano anche sull\'accelerazione: <i class="q">a</i>′ = <i class="q">a</i> − <i class="q">A</i>.',

    "set.edited": "Modificato rispetto allo scenario.",
    "set.restore": "Ripristina",
    "set.frameHeading": "Moto di S′, visto da S",
    "set.fTypeAria": "Tipo di moto di S′",
    "set.rotSummary": "Rotazione di S′ (avanzate)",
    "set.rotNote":
      "S′ ruota attorno alla propria origine con velocità angolare costante Ω. Un valore positivo indica rotazione antioraria.",
    "set.objHeading": "Moto dell'oggetto",
    "set.givenIn": "dato in",
    "set.inAria": "Sistema in cui è dato il moto dell'oggetto",
    "set.oTypeAria": "Tipo di moto dell'oggetto",
    "set.duration": "Durata",

    "type.rest": "Fermo",
    "type.uniform": "Velocità costante",
    "type.accel": "Accelerazione costante",
    "type.circular": "Circolare uniforme",
    "type.harmonic": "Oscillazione",

    "lab.cx": "centro x",
    "lab.cy": "centro y",
    "lab.R": "raggio",
    "lab.Ax": "ampiezza x",
    "lab.Ay": "ampiezza y",

    "unit.AU": "UA",
    "unit.yr": "a",

    "menu.share": "Copia il link",
    "menu.restore": "Ripristina scenario",
    "menu.resetTime": "Torna a t = 0",
    "toast.copied": "Link copiato",
    "toast.copyFail": "Impossibile copiare il link",
    "toast.restored": "Scenario ripristinato",

    "pre.walk.title": "Camminare su un treno",
    "pre.walk.fromS": "dalla banchina",
    "pre.walk.fromP": "dal treno",
    "pre.walk.shortS": "banchina",
    "pre.walk.shortP": "treno",
    "pre.walk.note":
      "Una passeggera cammina verso la testa del treno. Quanto veloce si muove per chi è sulla banchina? Confronta le lunghezze di v, v′ e V.",

    "pre.river.title": "Attraversare un fiume",
    "pre.river.fromS": "dalla riva",
    "pre.river.fromP": "dall'acqua",
    "pre.river.shortS": "riva",
    "pre.river.shortP": "acqua",
    "pre.river.note":
      "La barca punta dritta verso l'altra sponda. Dove approda sulla riva opposta? Cosa cambieresti per arrivare esattamente di fronte?",

    "pre.rain.title": "Pioggia sul finestrino dell'auto",
    "pre.rain.fromS": "dalla strada",
    "pre.rain.fromP": "dall'auto",
    "pre.rain.shortS": "strada",
    "pre.rain.shortP": "auto",
    "pre.rain.note":
      "La goccia cade verticale per chi è fermo sulla strada. Con quale angolo attraversa il finestrino laterale dell'auto? Che succede se l'auto accelera?",

    "pre.toss.title": "Palla lanciata in aria sul treno",
    "pre.toss.fromS": "dalla banchina",
    "pre.toss.fromP": "dal treno",
    "pre.toss.shortS": "banchina",
    "pre.toss.shortP": "treno",
    "pre.toss.note":
      "Un passeggero lancia una palla verticalmente e la riprende. Che forma ha la traiettoria per ciascun osservatore? Confronta a con a′, e v con v′ nel punto più alto.",

    "pre.accel.title": "Palla su un treno che accelera",
    "pre.accel.fromS": "dalla banchina",
    "pre.accel.fromP": "dal treno",
    "pre.accel.shortS": "banchina",
    "pre.accel.shortP": "treno",
    "pre.accel.note":
      "Il pavimento è senza attrito, quindi nulla spinge la palla orizzontalmente. Perché il passeggero la vede rotolare indietro? Confronta a con a′.",

    "pre.wheel.title": "Punto su una ruota che rotola",
    "pre.wheel.fromS": "dalla strada",
    "pre.wheel.fromP": "dal mozzo",
    "pre.wheel.shortS": "strada",
    "pre.wheel.shortP": "mozzo",
    "pre.wheel.note":
      "Una ruota rotola senza strisciare e S′ segue il suo mozzo. Che traiettoria vede la strada? Metti in pausa quando il punto tocca terra: qual è la sua velocità?",

    "pre.ferris.title": "Palla lasciata cadere da una ruota panoramica",
    "pre.ferris.fromS": "dal suolo",
    "pre.ferris.fromP": "dalla cabina",
    "pre.ferris.shortS": "suolo",
    "pre.ferris.shortP": "cabina",
    "pre.ferris.note":
      "La cabina resta orizzontale, quindi S′ trasla lungo una circonferenza senza ruotare. Una palla cade. Il passeggero la vede cadere dritta? Confronta a′ con a.",

    "pre.merry.title": "Palla attraverso una giostra",
    "pre.merry.fromS": "dal suolo",
    "pre.merry.fromP": "dalla piattaforma",
    "pre.merry.shortS": "suolo",
    "pre.merry.shortP": "piattaforma",
    "pre.merry.note":
      "La piattaforma ruota mentre una palla rotola dritta vista dal suolo. Che traiettoria vede chi è sulla giostra? Da che lato devia, e perché compare a′?",

    "pre.turntable.title": "Penna su un giradischi",
    "pre.turntable.fromS": "dal tavolo",
    "pre.turntable.fromP": "dal disco",
    "pre.turntable.shortS": "tavolo",
    "pre.turntable.shortP": "disco",
    "pre.turntable.note":
      "Una penna scorre verso l'esterno a velocità costante lungo un righello fisso mentre il disco ruota sotto. Che curva disegna sul disco?",

    "pre.mars.title": "Moto retrogrado di Marte",
    "pre.mars.fromS": "dal Sole",
    "pre.mars.fromP": "dalla Terra",
    "pre.mars.shortS": "Sole",
    "pre.mars.shortP": "Terra",
    "pre.mars.note":
      "Entrambi i pianeti orbitano attorno al Sole su circonferenze. S′ segue la Terra con assi fissi rispetto alle stelle. Quando Marte sembra retrocedere e dov'è rispetto alla Terra?",

    "pre.custom.title": "Costruisci il tuo",
    "pre.custom.fromS": "da S",
    "pre.custom.fromP": "da S′",
    "pre.custom.shortS": "",
    "pre.custom.shortP": "",
    "pre.custom.note":
      "Scegli come si muove S′ e come si muove l'oggetto in Imposta. Premi Prevedi, traccia la traiettoria nell'altro sistema, poi rivelala.",
  },

  en: {
    "info.about":
      "Watch one motion from two reference frames side by side and see how displacement, velocity and acceleration combine.",
    "help.body": `
      <h3>How it works</h3>
      <p>
        One object moves. Two observers describe it: <b class="s">S</b> is the fixed frame,
        <b class="p">S′</b> moves relative to S. If S′ only translates (its axes stay parallel to those of S),
        the classical rules hold:
      </p>
      <ul>
        <li><i class="q">Δr</i> = <i class="q">Δr</i>′ + <i class="q">ΔR</i></li>
        <li><i class="q">v</i> = <i class="q">v</i>′ + <i class="q">V</i></li>
        <li><i class="q">a</i> = <i class="q">a</i>′ + <i class="q">A</i></li>
      </ul>
      <p>
        <i class="q">R</i>, <i class="q">V</i>, <i class="q">A</i> are the position, velocity and acceleration
        of the origin O′ measured in S.
      </p>
      <h3>Colours and arrows</h3>
      <div class="legend" id="legend2"></div>
      <p>
        Each panel’s own grid is solid; the other frame’s grid is dashed orange and slides past. Velocity
        arrows use the same scale in both panels, and so do accelerations. Positions use each panel’s zoom
        unless you turn on <b>same scale</b>.
      </p>
      <h3>Predict, then reveal</h3>
      <p>
        Press <b>Predict</b>. The panel of the frame you have to work out hides the object. Draw the path you
        expect with your finger or mouse, then press <b>Reveal</b>: the motion replays and your sketch stays
        on top for comparison.
      </p>
      <h3>Rotating frames</h3>
      <p>
        In Set up, “Rotation of S′” makes S′ turn with angular velocity Ω. Then extra terms appear:
        <i class="q">v</i> = <i class="q">V</i> + <i class="q">v</i>′ + Ω×<i class="q">r</i>′ and
        <i class="q">a</i> = <i class="q">A</i> + <i class="q">a</i>′ + 2Ω×<i class="q">v</i>′ − Ω²<i class="q">r</i>′
        (Coriolis and centripetal terms). In the Vectors tab, <i class="q">v</i>′ and <i class="q">a</i>′
        are drawn in the axes of S so the arrows can be added. The merry-go-round and turntable scenarios use this.
      </p>
      <h3>Setting up your own</h3>
      <p>
        Choose how S′ moves, then how the object moves and in which frame you describe it. Switching “given in”
        keeps the numbers but changes their meaning, so the motion changes.
      </p>
      <h3>Keys</h3>
      <p>
        <kbd>Space</kbd> play or pause, <kbd>←</kbd> <kbd>→</kbd> step, <kbd>Home</kbd> or <kbd>R</kbd> back to the start.
      </p>
      <h3>Links to a scenario</h3>
      <p>
        Add the scenario’s name after <code>#</code> at the end of this page’s link to open it directly:
        <span id="tokens"></span>.
      </p>`,

    play: "Play",
    pause: "Pause",
    stepBack: "Step back",
    stepFwd: "Step forward",
    reset: "Reset",
    resetTip: "Back to the start",
    "scrub.aria": "Time",
    "speed.aria": "Playback speed",
    "preset.aria": "Scenario",
    "view.aria": "Frames to show",
    "view.S": "S",
    "view.both": "Both",
    "view.P": "S′",

    "pred.btn": "Predict",
    "pred.tip": "Predict the path, then reveal it",
    "pred.clear": "Clear",
    "pred.reveal": "Reveal",
    "pred.remove": "prediction",
    "pred.prompt": "Draw the path you expect, seen {from}.",
    "pred.yours": "your prediction",
    "pred.start": "start",
    "pred.hidden": "Hidden while you predict.",

    "quick.aria": "Display options",
    "chip.dr": "Δr",
    "chip.v": "v",
    "chip.a": "a",
    "chip.frame": "frame motion",
    "chip.grid": "grids",
    "chip.same": "same scale",
    "trail.aria": "Path",
    "trail.line": "path: line",
    "trail.strobe": "path: strobe",
    "trail.off": "path: off",
    "note.lead": "Look closely.",
    "note.tip": "Tap to expand",

    "panel.seen": "Seen {from}",
    "panel.cvS": "Motion seen from frame S",
    "panel.cvP": "Motion seen from frame S′",
    "panel.grid": "grid {step} {unit}",

    "legend.inS": "measured in S",
    "legend.inP": "measured in S′",
    "legend.frame": "one frame relative to the other",
    "legend.vel": "velocity",
    "legend.acc": "acceleration",
    "legend.disp": "displacement",

    "tab.vec": "Vectors",
    "tab.gr": "Graphs",
    "tab.cmp": "Compare",
    "tab.set": "Set up",

    "vec.aria": "Quantity",
    "vec.cv": "Vector addition",
    "vec.zero": "All zero at this instant.",
    "vec.note.drRot":
      "With a rotating frame, displacements don’t simply add, but positions still do: r = R + r′, with r′ drawn in the axes of S.",
    "vec.note.dr": "Displacements since t = 0.",
    "vec.note.vRot":
      "Ω×r′ is the velocity of the point of S′ where the object is. v′ is drawn in the axes of S.",
    "vec.note.aRot":
      "2Ω×v′ is the Coriolis term, −Ω²r′ the centripetal term. a′ is drawn in the axes of S.",

    "gr.aria": "Graph",
    "gr.cv": "Graph against time",
    "gr.note": "The faint part of each curve is still to come; the cursor is the current instant.",
    "gr.turning": " (along the turning axes)",
    "gr.posS": "{c} of the object in S",
    "gr.posP": "{c}′ of the object in S′{rot}",
    "gr.posF": "{C} of O′ in S",
    "gr.velS": "v<sub>{c}</sub> in S",
    "gr.velP": "v′<sub>{c}</sub> in S′{rot}",
    "gr.velF": "V<sub>{c}</sub> of O′ in S",

    "cmp.inS": "in S",
    "cmp.inP": "in S′",
    "cmp.pos": "position",
    "cmp.disp": "displacement Δr",
    "cmp.since0": "{u}, since t = 0",
    "cmp.vel": "velocity",
    "cmp.speed": "speed",
    "cmp.acc": "acceleration",
    "cmp.same": "same",
    "cmp.diff": "differ",
    "cmp.msgRot":
      'S′ rotates (Ω ≠ 0): its axes turn, so even an object at rest in S goes round in circles for S′. Two extra terms appear: <i class="q">v</i> = <i class="q">V</i> + <i class="q">v</i>′ + Ω×<i class="q">r</i>′ and <i class="q">a</i> = <i class="q">A</i> + <i class="q">a</i>′ + 2Ω×<i class="q">v</i>′ − Ω²<i class="q">r</i>′.',
    "cmp.msgInertial":
      'S′ moves at constant velocity relative to S, so it is inertial too: <i class="q">a</i>′ = <i class="q">a</i> at every instant. Positions, displacements and velocities can still differ.',
    "cmp.msgAccel":
      'S′ accelerates relative to S (<i class="q">A</i> ≠ 0), so the two observers disagree about acceleration too: <i class="q">a</i>′ = <i class="q">a</i> − <i class="q">A</i>.',

    "set.edited": "Changed from the scenario.",
    "set.restore": "Restore it",
    "set.frameHeading": "How S′ moves, seen from S",
    "set.fTypeAria": "Motion of S′",
    "set.rotSummary": "Rotation of S′ (advanced)",
    "set.rotNote":
      "S′ turns about its own origin at constant angular velocity Ω. Positive Ω is anticlockwise.",
    "set.objHeading": "How the object moves",
    "set.givenIn": "given in",
    "set.inAria": "Frame in which the object's motion is given",
    "set.oTypeAria": "Motion of the object",
    "set.duration": "Duration",

    "type.rest": "At rest",
    "type.uniform": "Constant velocity",
    "type.accel": "Constant acceleration",
    "type.circular": "Uniform circular",
    "type.harmonic": "Oscillation",

    "lab.cx": "center x",
    "lab.cy": "center y",
    "lab.R": "radius",
    "lab.Ax": "amplitude x",
    "lab.Ay": "amplitude y",

    "unit.AU": "AU",
    "unit.yr": "yr",

    "menu.share": "Copy link",
    "menu.restore": "Restore scenario",
    "menu.resetTime": "Back to t = 0",
    "toast.copied": "Link copied",
    "toast.copyFail": "Could not copy link",
    "toast.restored": "Scenario restored",

    "pre.walk.title": "Walking on a train",
    "pre.walk.fromS": "from the platform",
    "pre.walk.fromP": "from the train",
    "pre.walk.shortS": "platform",
    "pre.walk.shortP": "train",
    "pre.walk.note":
      "A passenger walks towards the front of the train. How fast does she move for someone on the platform? Compare the lengths of v, v′ and V.",

    "pre.river.title": "Crossing a river",
    "pre.river.fromS": "from the bank",
    "pre.river.fromP": "from the water",
    "pre.river.shortS": "bank",
    "pre.river.shortP": "water",
    "pre.river.note":
      "The boat is pointed straight across the river. Where does it land on the far bank? What would you change so that it lands straight across?",

    "pre.rain.title": "Rain on a car window",
    "pre.rain.fromS": "from the road",
    "pre.rain.fromP": "from the car",
    "pre.rain.shortS": "road",
    "pre.rain.shortP": "car",
    "pre.rain.note":
      "The drop falls straight down for someone standing by the road. At what angle does it cross the car’s side window? What happens if the car goes faster?",

    "pre.toss.title": "Ball tossed up on a train",
    "pre.toss.fromS": "from the platform",
    "pre.toss.fromP": "from the train",
    "pre.toss.shortS": "platform",
    "pre.toss.shortP": "train",
    "pre.toss.note":
      "A passenger throws a ball straight up and catches it. What shape is the path for each observer? Compare a with a′, and v with v′ at the top.",

    "pre.accel.title": "Ball on an accelerating train",
    "pre.accel.fromS": "from the platform",
    "pre.accel.fromP": "from the train",
    "pre.accel.shortS": "platform",
    "pre.accel.shortP": "train",
    "pre.accel.note":
      "The floor is frictionless, so nothing pushes the ball horizontally. Why does the passenger see it roll towards the back? Compare a with a′.",

    "pre.wheel.title": "Point on a rolling wheel",
    "pre.wheel.fromS": "from the road",
    "pre.wheel.fromP": "from the axle",
    "pre.wheel.shortS": "road",
    "pre.wheel.shortP": "axle",
    "pre.wheel.note":
      "A wheel rolls without slipping, and S′ moves with its axle. What path does the road see? Pause when the point touches the road: what is its velocity?",

    "pre.ferris.title": "Ball dropped from a Ferris wheel",
    "pre.ferris.fromS": "from the ground",
    "pre.ferris.fromP": "from the gondola",
    "pre.ferris.shortS": "ground",
    "pre.ferris.shortP": "gondola",
    "pre.ferris.note":
      "The gondola stays level, so S′ translates along a circle without turning. A ball slips out. Does the passenger see it fall straight down? Compare a′ with a.",

    "pre.merry.title": "Ball across a merry-go-round",
    "pre.merry.fromS": "from the ground",
    "pre.merry.fromP": "from the platform",
    "pre.merry.shortS": "ground",
    "pre.merry.shortP": "platform",
    "pre.merry.note":
      "The platform turns while a ball rolls across it in a straight line, as seen from the ground. What path does a rider see? Which way does it bend, and why does a′ appear?",

    "pre.turntable.title": "Pen on a turntable",
    "pre.turntable.fromS": "from the table",
    "pre.turntable.fromP": "from the disc",
    "pre.turntable.shortS": "table",
    "pre.turntable.shortP": "disc",
    "pre.turntable.note":
      "A pen slides outward at constant speed along a fixed ruler while the disc turns underneath. What curve does it draw on the disc?",

    "pre.mars.title": "Retrograde motion of Mars",
    "pre.mars.fromS": "from the Sun",
    "pre.mars.fromP": "from the Earth",
    "pre.mars.shortS": "Sun",
    "pre.mars.shortP": "Earth",
    "pre.mars.note":
      "Both planets go around the Sun in circles. S′ follows the Earth with axes fixed to the stars. When does Mars move backwards, and where is it compared with the Earth then?",

    "pre.custom.title": "Build your own",
    "pre.custom.fromS": "from S",
    "pre.custom.fromP": "from S′",
    "pre.custom.shortS": "",
    "pre.custom.shortP": "",
    "pre.custom.note":
      "Choose how S′ moves and how the object moves in Set up. Press Predict, sketch the path in the other frame, then reveal it.",
  },
};
