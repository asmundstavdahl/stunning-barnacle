/**
 * Enkel sanntids linjegraf tegnet på et canvas-element.
 * Ingen tredjeparts avhengigheter.
 */
export class Chart {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} opts
   * @param {string} opts.label
   * @param {string} opts.color
   * @param {number} [opts.maxPoints=200]
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.label = opts.label || '';
    this.color = opts.color || '#44aaff';
    this.maxPoints = opts.maxPoints || 200;
    this.data = [];
  }

  /** @param {number} value */
  push(value) {
    this.data.push(value);
    if (this.data.length > this.maxPoints) this.data.shift();
  }

  render() {
    const { ctx, canvas, data, color, label } = this;
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);

    if (data.length < 2) return;

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;

    const pad = { left: 8, right: 4, top: 16, bottom: 4 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    // Rutenett
    ctx.strokeStyle = '#1e2933';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
    }

    // Kurve
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 3;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = pad.left + (i / (this.maxPoints - 1)) * plotW;
      const y = pad.top + plotH - ((data[i] - min) / range) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Label og siste verdi
    ctx.fillStyle = color;
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${label}: ${data[data.length - 1].toFixed(2)}`, pad.left, 11);
  }
}
