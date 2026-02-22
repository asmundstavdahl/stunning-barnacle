# Prosjektspesifikasjon: Termodynamisk Graf-Simulator (PoC)

## 1. Konseptuell Oversikt
Målet med simulatoren er å demonstrere emergent kjemisk oppførsel gjennom minimering av fri energi ($G$). I stedet for hardkodede reaksjonsregler, styres systemet av fysiske krefter (Force-Directed Graph) og termodynamiske sannsynligheter.

## 2. Systemarkitektur: Force-Directed Engine
Systemet simulerer atomer som noder i en graf som påvirkes av fire hovedkrefter i hvert tidssteg:

1.  **$F_{repulsion}$:** Global frastøting mellom alle noder (hindrer klynging).
2.  **$F_{spring}$:** Tiltrekkende/frastøtende kraft mellom bundne atomer (Hookes lov) for å opprettholde stabil bindingslengde. Hver bindingstype (C–H, O–H, C–C osv.) har sin egen likevektslengde $r_0$.
3.  **$F_{angle}$:** Vinkelkraft for atomer med flere bindinger. Opprettholder korrekt bindingsgeometri:
    * $F_{angle} = k_\theta \cdot (\theta - \theta_0)$
    * Karbon: $\theta_0 = 109.5°$ (tetraederisk, sp³) eller $120°$ (trigonal, sp²).
    * Oksygen: $\theta_0 = 104.5°$.
    * Hydrogen har aldri mer enn én binding og trenger ingen vinkelterm.
4.  **$F_{thermal}$ (Brownsk bevegelse):** En tilfeldig vektor basert på temperatur $T$.
    * $F_{thermal} = \text{Random}(-1, 1) \cdot \sqrt{T}$
    * Dette simulerer kinetisk energi og skaper naturlige kollisjoner.

### 2.1 Tidsintegrasjon
Systemet bruker Verlet-integrasjon med fast tidssteg $\Delta t$ og et cap på maksimal hastighet $v_{max}$ per steg. Dette forhindrer numerisk ustabilitet ved høy $T$ (atomer tunnelerer ikke gjennom hverandre).

### 2.2 Romlig partisjonering (Spatial Hashing)
For å unngå O(N²) parvis sjekk implementeres et uniformt grid:

* Verden deles inn i celler med bredde $= 2 \cdot r_{kollisjon}$.
* Hvert atom registreres i cellen det befinner seg i.
* Kollisjons- og frastøtingssjekk utføres kun mot atomer i samme og tilstøtende celler (3×3 nabolag i 2D).
* Grid oppdateres én gang per tidssteg. Kompleksitet: O(N) amortisert.

## 3. Datastruktur

### 3.1 Atom (Node)
* **Fysisk:** `pos(x, y)`, `vel(dx, dy)`, `mass`, `radius`, `T_local` (utledet, se under).
* **Kjemisk:**
    * `type`: {H, O, C}
    * `valens`: H=1, O=2, C=4
    * `elektronegativitet`: Relativ verdi for polaritetsberegning (valgfritt i PoC).
* **Tilstand:** Liste over aktive bindinger.

### 3.2 Binding (Kant)
* **Referanser:** `atomA`, `atomB`.
* **Likevektslengde ($r_0$):** Hvileavstand for fjærkraften, per bindingstype.
* **Entalpi ($E_{bind}$):** Bindingsstyrke (negativ verdi).
* **Aktiveringsenergi ($E_a$):** Energibarrieren som må overvinnes for å bryte bindingen.

## 4. Energimodell
Systemet forsøker å minimere den totale frie energien:
$$G = H - T \cdot S$$

### 4.1 Entalpi ($H$)
Summen av alle bindinger pluss straff for uoppfylte valenser:
$$H = \sum E_{bindinger} + \sum (N_{ledige\_valenser} \cdot \text{Penalty})$$
*Radikaler (atomer med ledige valenser) har høy $H$, som gjør dem ustabile.*

### 4.2 Entropi ($S$)
Forenklet tilnærming basert på antall uavhengige partikler:
$$S = k \cdot N_{molekyler}$$
*Høy $T$ gjør $-TS$ mer dominant, noe som favoriserer mange små molekyler fremfor få store.*

## 5. Reaksjonsmekanikk (Metropolis-loop)
Per tidssteg sjekkes potensielle endringer ved kollisjon:

1.  **Deteksjon:** To atomer A og B kommer innenfor kollisjonsradius (utnytt spatial hash-grid fra seksjon 2.2).
2.  **Lokal temperatur:** Beregn den effektive kinetiske temperaturen for kollisjonsparret:
$$T_{lokal} = \frac{m_A v_A^2 + m_B v_B^2}{2k}$$
Dette er ikke en termodynamisk temperatur, men et mål på hvor mye kinetisk energi de to atomene bringer inn i kollisjonen.
3.  **Effektiv temperatur:** Metropolis-kriteriet bruker:
$$T_{eff} = \max(T_{global},\ T_{lokal})$$
$T_{global}$ settes av slideren og driver Brownsk bevegelse og $G$-beregningen globalt. $T_{lokal}$ lar et atom som nettopp ble akselerert (f.eks. av en eksotermen reaksjon) reagere videre – en naturlig kjedereaksjonseffekt.
4.  **Simulering:** Beregn hypotetisk $\Delta G$ ved å danne/bryte bindinger mellom dem.
5.  **Sannsynlighetsfilter** med detaljert balanse:

$$P = e^{-E_a / kT_{eff}} \cdot \min\!\left(1,\ e^{-\Delta G / kT_{eff}}\right)$$

* Det første leddet styrer kinetikken (aktiveringsbarrieren senker raten ved lav $T_{eff}$).
* Det andre leddet styrer termodynamikken (spontane reaksjoner med $\Delta G < 0$ går alltid om barrieren er overskredet; endoterme reaksjoner $\Delta G > 0$ skjer med Boltzmann-vektet sannsynlighet).
* Denne formuleringen sikrer detaljert balanse slik at systemet konvergerer mot korrekt termodynamisk likevekt.

## 6. Spillmekanikk og Visualisering
* **Brukerinteraksjon:**
    * Legge til atomer (H, O, C).
    * Justere temperatur ($T$) via en slider.
    * "Røre" i systemet (dra i noder).
* **Visuelle signaler:**
    * **Glow:** Atomer med høy energi (radikaler) gløder rødt/gult. Atomer med høy $T_{lokal}$ kan i tillegg indikeres med en varmere fargetone – dette gjør kjedereaksjoner synlige.
    * **Bevegelse:** Høyere $T$ gir mer synlig "vibrasjon" i grafen.
    * **Grafer:** Sanntidsplotting av $G_{total}$ og $N_{molekyler}$.

## 7. Tekniske suksesskriterier
* **Termisk aktivering:** $H_2 + O_2$ reagerer ikke ved lav $T$, men danner vann spontant ved høy $T$.
* **Termisk dissosiasjon:** Ved ekstremt høy $T$ brytes vannmolekylene opp til frie atomer igjen (entropi vinner over entalpi).
* **Kjedereaksjon:** En eksotermen reaksjon akselererer naboatomer nok til at $T_{lokal}$ overskrider $E_a$, slik at reaksjonen kan spre seg uten at global $T$ er høy.
* **Korrekt geometri:** H₂O vises med ~104.5° vinkel; CH₄ vises tetraederisk – ikke som en flat stjerneform.
* **Skalerbarhet:** Simulasjonen holder akseptabel frame rate ved minst 100 samtidige atomer takket være spatial hashing.
* **Likevektskonvergens:** Systemet stabiliserer seg i lav-energi-konfigurasjoner uten eksplisitte if-setninger for spesifikke molekyler, og viser ikke uforklarlig drift over tid (korrekt detaljert balanse).
