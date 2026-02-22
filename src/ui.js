import { Simulation } from './simulation.js';
import { Renderer } from './renderer.js';
import { Chart } from './chart.js';

/**
 * Hoved-UI-kontroller.
 * Kobler DOM-elementer til simulasjonen og starter animasjonsloopen.
 */
export class UI {
  /**
   * @param {Object} elements - DOM-referanser
   * @param {HTMLCanvasElement} elements.simCanvas
   * @param {HTMLCanvasElement} elements.chartG
   * @param {HTMLCanvasElement} elements.chartN
   * @param {HTMLInputElement}  elements.tempSlider
   * @param {HTMLElement}       elements.tempDisplay
   * @param {HTMLButtonElement} elements.btnH
   * @param {HTMLButtonElement} elements.btnO
   * @param {HTMLButtonElement} elements.btnC
   * @param {HTMLButtonElement} elements.btnReset
   * @param {HTMLElement}       elements.statsEl
   */
  constructor(elements) {
    this.els = elements;
    this.sim = new Simulation(elements.simCanvas.width, elements.simCanvas.height);
    this.renderer = new Renderer(elements.simCanvas);
    this.chartG = new Chart(elements.chartG, { label: 'G', color: '#44aaff', maxPoints: 300 });
    this.chartN = new Chart(elements.chartN, { label: 'N_mol', color: '#44ff88', maxPoints: 300 });

    this._dragging = null;     // atom som dras
    this._pendingAtomType = null;  // type som skal plasseres ved klikk
    this._animId = null;
    this._running = false;
    this._stepsPerFrame = 5;

    this._bindEvents();
  }

  _bindEvents() {
    const { els } = this;

    // Temperaturslidr — slideren viser Kelvin, internt brukes T = K / 50
    const kelvinToInternal = (K) => K / 50;
    els.tempSlider.addEventListener('input', () => {
      const K = parseFloat(els.tempSlider.value);
      this.sim.T = kelvinToInternal(K);
      els.tempDisplay.textContent = `${K} K`;
    });

    // Atom-knapper: velg type, deretter klikk på canvas plasserer atom
    const atomButtons = [
      { btn: els.btnH, type: 'H' },
      { btn: els.btnO, type: 'O' },
      { btn: els.btnC, type: 'C' },
    ];
    for (const { btn, type } of atomButtons) {
      btn.addEventListener('click', () => {
        this._pendingAtomType = type;
        this._highlightButton(type);
      });
    }

    // Reset
    els.btnReset.addEventListener('click', () => {
      this.sim.reset();
      this.chartG.data = [];
      this.chartN.data = [];
    });

    // Canvas: klikk for å plassere atom, dra for å flytte
    const canvas = els.simCanvas;
    canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
    canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
    canvas.addEventListener('mouseup', () => this._onMouseUp());
    canvas.addEventListener('mouseleave', () => this._onMouseUp());

    // Touch-støtte
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this._onMouseDown(this._touchToMouse(e));
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this._onMouseMove(this._touchToMouse(e));
    }, { passive: false });
    canvas.addEventListener('touchend', () => this._onMouseUp());
  }

  _touchToMouse(e) {
    const touch = e.touches[0] || e.changedTouches[0];
    return { clientX: touch.clientX, clientY: touch.clientY };
  }

  _highlightButton(type) {
    const map = { H: this.els.btnH, O: this.els.btnO, C: this.els.btnC };
    for (const [t, btn] of Object.entries(map)) {
      btn.classList.toggle('active', t === type);
    }
  }

  _canvasPos(e) {
    const rect = this.els.simCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.els.simCanvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.els.simCanvas.height / rect.height),
    };
  }

  _onMouseDown(e) {
    const { x, y } = this._canvasPos(e);

    if (this._pendingAtomType) {
      // Plasser nytt atom
      this.sim.addAtom(this._pendingAtomType, x, y);
      this._pendingAtomType = null;
      this._highlightButton(null);
      return;
    }

    // Finn nærmeste atom for dra
    const hits = this.sim.atomsAt(x, y, 30);
    if (hits.length > 0) {
      this._dragging = hits[0];
    }
  }

  _onMouseMove(e) {
    if (!this._dragging) return;
    const { x, y } = this._canvasPos(e);
    this._dragging.pos.x = x;
    this._dragging.pos.y = y;
    this._dragging.vel.x = 0;
    this._dragging.vel.y = 0;
  }

  _onMouseUp() {
    this._dragging = null;
  }

  start() {
    this._running = true;
    this._loop();
  }

  stop() {
    this._running = false;
    if (this._animId) cancelAnimationFrame(this._animId);
  }

  _loop() {
    if (!this._running) return;

    // Synkroniser simulasjonsdimensjoner med faktisk canvas-størrelse
    this.sim.width  = this.els.simCanvas.width;
    this.sim.height = this.els.simCanvas.height;

    for (let i = 0; i < this._stepsPerFrame; i++) {
      this.sim.step();
    }

    this.renderer.render(this.sim.atoms, this.sim.bonds);
    this.chartG.push(this.sim.stats.G);
    this.chartG.render();
    this.chartN.push(this.sim.stats.N_molecules);
    this.chartN.render();

    this._updateStats();

    this._animId = requestAnimationFrame(() => this._loop());
  }

  _updateStats() {
    const { stats } = this.sim;
    this.els.statsEl.innerHTML =
      `<span>G = ${stats.G.toFixed(2)}</span>` +
      `<span>H = ${stats.H.toFixed(2)}</span>` +
      `<span>S = ${stats.S.toFixed(2)}</span>` +
      `<span>Mol: ${stats.N_molecules}</span>` +
      `<span>Atomer: ${this.sim.atoms.length}</span>` +
      `<span>Bindinger: ${this.sim.bonds.length}</span>`;
  }
}
