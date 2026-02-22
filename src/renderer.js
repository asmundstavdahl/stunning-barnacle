import { ATOM_TYPES } from './constants.js';

/**
 * Tegner hele simulasjonstilstanden på et canvas-element.
 */
export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  /**
   * @param {import('./atom.js').Atom[]} atoms
   * @param {import('./bond.js').Bond[]} bonds
   */
  render(atoms, bonds) {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    this._drawBackground();
    this._drawBonds(bonds);
    this._drawAtoms(atoms);
  }

  _drawBackground() {
    const { ctx, canvas } = this;
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  /** @param {import('./bond.js').Bond[]} bonds */
  _drawBonds(bonds) {
    const { ctx } = this;

    // Grupper bindinger per atom-par (støtter doble/triple bindinger)
    const groups = new Map();
    for (const bond of bonds) {
      const key = bond.atomA.id < bond.atomB.id
        ? `${bond.atomA.id}-${bond.atomB.id}`
        : `${bond.atomB.id}-${bond.atomA.id}`;
      if (!groups.has(key)) groups.set(key, { atomA: bond.atomA, atomB: bond.atomB, count: 0 });
      groups.get(key).count++;
    }

    for (const { atomA, atomB, count } of groups.values()) {
      const dx = atomB.pos.x - atomA.pos.x;
      const dy = atomB.pos.y - atomA.pos.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      // Normalen (perpendikulær retning) for å forskyve parallelle linjer
      const nx = -dy / len;
      const ny =  dx / len;

      // Offset-tabell: enkelt=0, dobbelt=±4, trippel=0,±7
      const offsets =
        count === 1 ? [0] :
        count === 2 ? [-4, 4] :
                      [-7, 0, 7];

      ctx.save();
      ctx.strokeStyle = '#88aacc';
      ctx.lineWidth = count === 1 ? 3 : 2;
      ctx.shadowColor = '#88aacc';
      ctx.shadowBlur = 4;

      for (const off of offsets) {
        ctx.beginPath();
        ctx.moveTo(atomA.pos.x + nx * off, atomA.pos.y + ny * off);
        ctx.lineTo(atomB.pos.x + nx * off, atomB.pos.y + ny * off);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** @param {import('./atom.js').Atom[]} atoms */
  _drawAtoms(atoms) {
    const { ctx } = this;
    for (const atom of atoms) {
      const def = ATOM_TYPES[atom.type];
      const isRadical = atom.freeValens > 0;

      // Glow-effekt for radikaler
      if (isRadical) {
        const glowIntensity = Math.min(atom.freeValens * 8, 30);
        ctx.save();
        ctx.shadowColor = atom.freeValens > 1 ? '#ff6600' : '#ffcc00';
        ctx.shadowBlur = glowIntensity;
        this._drawAtomCircle(atom, def, isRadical);
        ctx.restore();
      } else {
        this._drawAtomCircle(atom, def, false);
      }

      // Hastighetsindikator (varme-toning ved høy kinetisk energi)
      const speed = Math.sqrt(atom.vel.x ** 2 + atom.vel.y ** 2);
      if (speed > 3) {
        this._drawHeatAura(atom, speed);
      }

      // Atometikett
      this._drawLabel(atom, def);
    }
  }

  _drawAtomCircle(atom, def, isRadical) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(atom.pos.x, atom.pos.y, atom.radius, 0, Math.PI * 2);

    if (isRadical) {
      // Radikaler: gradient mot oransje
      const grad = ctx.createRadialGradient(
        atom.pos.x - atom.radius * 0.3,
        atom.pos.y - atom.radius * 0.3,
        0,
        atom.pos.x,
        atom.pos.y,
        atom.radius,
      );
      grad.addColorStop(0, lightenColor(def.color, 40));
      grad.addColorStop(1, '#ff4400');
      ctx.fillStyle = grad;
    } else {
      const grad = ctx.createRadialGradient(
        atom.pos.x - atom.radius * 0.3,
        atom.pos.y - atom.radius * 0.3,
        0,
        atom.pos.x,
        atom.pos.y,
        atom.radius,
      );
      grad.addColorStop(0, lightenColor(def.color, 30));
      grad.addColorStop(1, def.color);
      ctx.fillStyle = grad;
    }

    ctx.fill();
    ctx.strokeStyle = def.strokeColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  _drawHeatAura(atom, speed) {
    const { ctx } = this;
    const intensity = Math.min((speed - 3) / 10, 1);
    const auraRadius = atom.radius * (1.3 + intensity * 0.5);
    ctx.save();
    ctx.globalAlpha = intensity * 0.3;
    ctx.beginPath();
    ctx.arc(atom.pos.x, atom.pos.y, auraRadius, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${30 + (1 - intensity) * 30}, 100%, 60%)`;
    ctx.fill();
    ctx.restore();
  }

  _drawLabel(atom, def) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = atom.type === 'H' ? '#333333' : '#ffffff';
    ctx.font = `bold ${Math.round(atom.radius * 0.9)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(atom.type, atom.pos.x, atom.pos.y);
    ctx.restore();
  }
}

/**
 * Gjør en hex-farge lysere med en gitt mengde (0-255).
 * @param {string} hex
 * @param {number} amount
 * @returns {string}
 */
function lightenColor(hex, amount) {
  const col = hex.replace('#', '');
  const r = Math.min(255, parseInt(col.substring(0, 2), 16) + amount);
  const g = Math.min(255, parseInt(col.substring(2, 4), 16) + amount);
  const b = Math.min(255, parseInt(col.substring(4, 6), 16) + amount);
  return `rgb(${r},${g},${b})`;
}
