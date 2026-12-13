# Frame Lab XR — Piano Didattico e Matematico (*La Gabbia Relativa*)

## Posizionamento didattico
**Frame Lab XR** è il **duale passivo** di *Transforming Math* (Università di Torino): mentre nelle trasformazioni attive si deforma la figura rispetto ad assi fissi, qui **l'oggetto matematico resta fisicamente incollato a un tavolo architettonico** mentre lo studente trasla, ruota, scala e taglia la **gabbia di coordinate** $(O', \vec{e}_1, \vec{e}_2[, \vec{e}_3])$ attorno ad esso.

Questo ribaltamento dissolve in modo visivo e cinestetico il classico errore dell'inversione di segno:
- spostare l'origine $O'$ **a sinistra** di $a$ ($O' = (-a, 0)$) lascia la parabola $y = x^2$ immobile sul tavolo, ma ogni suo punto ora si trova a distanza $+a$ a destra del nuovo asse $v$, quindi la sua equazione nelle nuove coordinate diventa $v = (u - a)^2$;
- allungare il vettore di base $\vec{e}_1$ ($s_x = 2$) fa sì che un passo unitario lungo $u$ copra il doppio della distanza fisica sul tavolo, comprimendo la sinusoide in $v = \sin(2u)$ mentre ampiezza e lunghezza d'onda reali restano intatte.

## Separazione di ambito: 2D Piano vs. 3D Spazio
Per evitare di mescolare biennio/triennio di scuola superiore e algebra lineare universitaria in un unico pannello affollato, il laboratorio separa esplicitamente due spazi di lavoro:

### 1. Modalità **2D Piano** (4 esempi sul tavolo orizzontale)
1. **Parabola** ($y = x^2$): traslazione dell'origine e scala degli assi → forma esplicita $v = a'(u - h)^2 + k$ e conica generale $Q' = T^T Q T$, con distanza focale $p = 1/4$ ed eccentricità $e = 1$ invarianti.
2. **Sinusoide** ($y = \sin x$): sfasamento e frequenza da moto passivo della gabbia ($v = A'\sin(\omega' u + \phi') + d'$) con ampiezza $1$ e lunghezza d'onda $2\pi$ invarianti.
3. **Conica obliqua** ($5x^2 - 6xy + 5y^2 = 8$): congruenza esatta $Q' = T^T Q T$; lo studente ruota e centra la gabbia fino a $45^\circ$ per annullare il termine misto $B'uv \to 0$ ($2u^2 + 8v^2 = 8$), osservando semiassi $(2, 1)$, eccentricità $\sqrt{3}/2$, area $2\pi$ e invarianti euclidei $(I_1, I_2, I_3) = (10, 16, -128)$ bloccati sotto moti rigidi.
4. **Sistema 2×2 (Cramer)**: vettore bersaglio fisso $\vec{b} = (2, 1.5)$ sul tavolo; muovendo $\vec{e}_1, \vec{e}_2$ si leggono $(u_1, u_2)$, area $|\det M|$, numero di condizionamento $\kappa$ e singolarità collineare ($\det M \to 0$).

### 2. Modalità **3D Spazio** (3 esempi nello spazio)
5. **Volume & Chiralità** ($\det M$): oggetto chirale asimmetrico ancorato al tavolo + punto fisso $P_0$; spingendo $\vec{e}_3$ attraverso il piano $(\vec{e}_1, \vec{e}_2)$ il determinante si annulla e diventa negativo (terna sinistrorsa a specchio).
6. **Rango 3×3 & Tenda Canadese**: sistema $A\vec{x} = \vec{b}$ con commutatore duale **Vista Colonne** (base $[\vec{a}_1, \vec{a}_2, \vec{a}_3]$ verso $\vec{b}$) e **Vista Piani** (tre piani colorati ritagliati nel cubo + intersezioni a coppie). Include i 4 casi rapidi di Rouché–Capelli: Rango 3 (punto unico), Rango 2 (retta compatibile), **Tenda Canadese** ($r(A) = 2, r(A|b) = 3$, prisma triangolare impossibile) e Rango 1 (piani paralleli).
7. **Caccia agli autovettori (Eigen-Probe)**: operatore simmetrico fisso $A$ con spettro reale $\{1.8, 0.8, -0.7\}$; lo studente ruota la sonda unitaria $\vec{v}$ in 3D osservando $A\vec{v}$, il quoziente di Rayleigh $\lambda = \vec{v}^T A \vec{v}$ e l'errore angolare, con aggancio oro entro $4^\circ$ (e tracciamento $1/3, 2/3, 3/3$).

## Funzionalità didattiche trasversali
- **Tabella Cambia vs. Invariante** affiancata sia sul pannello desktop sia nella finestra `XRWindow` nel visore.
- **Modalità Prevedi → Rivela** per mascherare l'equazione trasformata o il verdetto di rango fino alla conferma dello studente.
- **Parità esatta delle 3 schede** (`Scena`, `Gabbia`, `Invarianti`) tra pagina 2D e `XRWindow`.

## Stato di verifica hardware
- Matematica pura (`js/frame.js`) verificata con test automatici `node --test`.
- **Non verificato su Meta Quest 3**: l'ergonomia in passthrough, la distanza di presa delle maniglie 3D e i pulsanti/stick dei controller sono implementati tramite `kit/xr/` ma non sono ancora stati testati su visore fisico.
