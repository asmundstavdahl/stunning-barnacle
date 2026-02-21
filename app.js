const ATOM_PROPERTIES = {
    H: { mass: 1, radius: 12, valence: 1, electronegativity: 2.2, color: '#ffffff', bondAngle: null },
    O: { mass: 16, radius: 18, valence: 2, electronegativity: 3.44, color: '#ff4444', bondAngle: 104.5 * Math.PI / 180 },
    C: { mass: 12, radius: 20, valence: 4, electronegativity: 2.55, color: '#333333', bondAngle: 109.5 * Math.PI / 180 }
};

const BOND_PROPERTIES = {
    'H-H': { equilibriumLength: 30, enthalpy: -4.36, activationEnergy: 4.0 },
    'O-H': { equilibriumLength: 35, enthalpy: -4.63, activationEnergy: 4.2 },
    'O=O': { equilibriumLength: 40, enthalpy: -4.98, activationEnergy: 5.0 },
    'C-H': { equilibriumLength: 38, enthalpy: -4.13, activationEnergy: 4.0 },
    'C-C': { equilibriumLength: 45, enthalpy: -3.47, activationEnergy: 3.5 },
    'C-O': { equilibriumLength: 43, enthalpy: -3.58, activationEnergy: 3.8 },
    'C=O': { equilibriumLength: 38, enthalpy: -7.99, activationEnergy: 7.0 },
    'H-O': { equilibriumLength: 35, enthalpy: -4.63, activationEnergy: 4.2 },
};

const PHYSICS = {
    dt: 0.016,
    maxVelocity: 200,
    repulsionStrength: 5000,
    springConstant: 50,
    angleConstant: 30,
    collisionRadius: 30,
    gridCellSize: 60
};

class Vector {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
    
    add(v) { return new Vector(this.x + v.x, this.y + v.y); }
    sub(v) { return new Vector(this.x - v.x, this.y - v.y); }
    mul(s) { return new Vector(this.x * s, this.y * s); }
    dot(v) { return this.x * v.x + this.y * v.y; }
    length() { return Math.sqrt(this.x * this.x + this.y * this.y); }
    normalize() {
        const len = this.length();
        return len > 0 ? new Vector(this.x / len, this.y / len) : new Vector();
    }
    clone() { return new Vector(this.x, this.y); }
}

class Atom {
    constructor(type, x, y) {
        const props = ATOM_PROPERTIES[type];
        this.id = Math.random().toString(36).substr(2, 9);
        this.type = type;
        this.pos = new Vector(x, y);
        this.prevPos = new Vector(x, y);
        this.vel = new Vector();
        this.force = new Vector();
        this.mass = props.mass;
        this.radius = props.radius;
        this.valence = props.valence;
        this.electronegativity = props.electronegativity;
        this.color = props.color;
        this.bondAngle = props.bondAngle;
        this.bonds = [];
        this.energy = 0;
    }
    
    get availableValence() {
        return this.valence - this.bonds.reduce((sum, b) => sum + (b.order || 1), 0);
    }
    
    get isRadical() {
        return this.availableValence > 0;
    }
}

class Bond {
    constructor(atomA, atomB, order = 1) {
        this.id = Math.random().toString(36).substr(2, 9);
        this.atomA = atomA;
        this.atomB = atomB;
        this.order = order;
        
        const key = this.getBondKey();
        const props = BOND_PROPERTIES[key] || { equilibriumLength: 40, enthalpy: -300, activationEnergy: 300 };
        
        this.equilibriumLength = props.equilibriumLength;
        this.enthalpy = props.enthalpy;
        this.activationEnergy = props.activationEnergy;
        
        atomA.bonds.push(this);
        atomB.bonds.push(this);
    }
    
    getBondKey() {
        const types = [this.atomA.type, this.atomB.type].sort();
        if (this.order === 2) {
            if (types[0] === 'O' && types[1] === 'O') return 'O=O';
            if (types[0] === 'C' && types[1] === 'O') return 'C=O';
        }
        return `${types[0]}-${types[1]}`;
    }
    
    getLength() {
        return this.atomA.pos.sub(this.atomB.pos).length();
    }
    
    destroy() {
        const idxA = this.atomA.bonds.indexOf(this);
        const idxB = this.atomB.bonds.indexOf(this);
        if (idxA > -1) this.atomA.bonds.splice(idxA, 1);
        if (idxB > -1) this.atomB.bonds.splice(idxB, 1);
    }
}

class SpatialHash {
    constructor(cellSize) {
        this.cellSize = cellSize;
        this.grid = new Map();
    }
    
    clear() {
        this.grid.clear();
    }
    
    getKey(x, y) {
        const cx = Math.floor(x / this.cellSize);
        const cy = Math.floor(y / this.cellSize);
        return `${cx},${cy}`;
    }
    
    insert(atom) {
        const key = this.getKey(atom.pos.x, atom.pos.y);
        if (!this.grid.has(key)) {
            this.grid.set(key, []);
        }
        this.grid.get(key).push(atom);
    }
    
    getNeighbors(atom) {
        const neighbors = [];
        const cx = Math.floor(atom.pos.x / this.cellSize);
        const cy = Math.floor(atom.pos.y / this.cellSize);
        
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const key = `${cx + dx},${cy + dy}`;
                const cell = this.grid.get(key);
                if (cell) {
                    neighbors.push(...cell);
                }
            }
        }
        return neighbors;
    }
}

class Simulation {
    constructor(canvas, graphCanvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.graphCanvas = graphCanvas;
        this.graphCtx = graphCanvas.getContext('2d');
        
        this.atoms = [];
        this.bonds = [];
        this.spatialHash = new SpatialHash(PHYSICS.gridCellSize);
        
        this.temperature = 300;
        this.paused = false;
        this.draggedAtom = null;
        this.mousePos = new Vector();
        
        this.energyHistory = [];
        this.moleculeHistory = [];
        this.maxHistoryLength = 200;
        
        this.resize();
        this.setupEvents();
        this.animate();
    }
    
    resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const size = Math.min(rect.width * 0.6, rect.height - 150);
        this.canvas.width = size;
        this.canvas.height = size;
        
        this.graphCanvas.width = this.graphCanvas.parentElement.clientWidth;
        this.graphCanvas.height = 150;
    }
    
    setupEvents() {
        window.addEventListener('resize', () => this.resize());
        
        this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        this.canvas.addEventListener('mouseup', () => this.onMouseUp());
        this.canvas.addEventListener('mouseleave', () => this.onMouseUp());
        
        document.getElementById('temperature').addEventListener('input', (e) => {
            this.temperature = parseInt(e.target.value);
            document.getElementById('tempValue').textContent = `${this.temperature} K`;
        });
        
        document.getElementById('addH').addEventListener('click', () => this.addAtom('H'));
        document.getElementById('addO').addEventListener('click', () => this.addAtom('O'));
        document.getElementById('addC').addEventListener('click', () => this.addAtom('C'));
        
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('pauseBtn').addEventListener('click', () => {
            this.paused = !this.paused;
            document.getElementById('pauseBtn').textContent = this.paused ? 'Fortsett' : 'Pause';
        });
    }
    
    getMousePos(e) {
        const rect = this.canvas.getBoundingClientRect();
        return new Vector(e.clientX - rect.left, e.clientY - rect.top);
    }
    
    onMouseDown(e) {
        this.mousePos = this.getMousePos(e);
        
        for (const atom of this.atoms) {
            const dist = atom.pos.sub(this.mousePos).length();
            if (dist < atom.radius + 5) {
                this.draggedAtom = atom;
                break;
            }
        }
    }
    
    onMouseMove(e) {
        this.mousePos = this.getMousePos(e);
        if (this.draggedAtom) {
            this.draggedAtom.pos = this.mousePos.clone();
            this.draggedAtom.prevPos = this.mousePos.clone();
        }
    }
    
    onMouseUp() {
        this.draggedAtom = null;
    }
    
    addAtom(type) {
        const x = 100 + Math.random() * (this.canvas.width - 200);
        const y = 100 + Math.random() * (this.canvas.height - 200);
        const atom = new Atom(type, x, y);
        
        const thermalVel = Math.sqrt(this.temperature) * 0.5;
        atom.vel = new Vector(
            (Math.random() - 0.5) * thermalVel,
            (Math.random() - 0.5) * thermalVel
        );
        atom.prevPos = atom.pos.sub(atom.vel.mul(PHYSICS.dt));
        
        this.atoms.push(atom);
    }
    
    reset() {
        this.atoms = [];
        this.bonds = [];
        this.energyHistory = [];
        this.moleculeHistory = [];
    }
    
    updateSpatialHash() {
        this.spatialHash.clear();
        for (const atom of this.atoms) {
            this.spatialHash.insert(atom);
        }
    }
    
    calculateForces() {
        for (const atom of this.atoms) {
            atom.force = new Vector();
        }
        
        for (const atom of this.atoms) {
            const neighbors = this.spatialHash.getNeighbors(atom);
            
            for (const other of neighbors) {
                if (atom.id >= other.id) continue;
                
                const delta = other.pos.sub(atom.pos);
                const dist = delta.length() || 0.1;
                const direction = delta.normalize();
                
                const minDist = atom.radius + other.radius;
                if (dist < minDist * 3) {
                    const overlap = minDist * 3 - dist;
                    const repulsion = direction.mul(-PHYSICS.repulsionStrength * overlap / (dist * dist));
                    atom.force = atom.force.add(repulsion);
                    other.force = other.force.sub(repulsion);
                }
            }
        }
        
        for (const bond of this.bonds) {
            const delta = bond.atomB.pos.sub(bond.atomA.pos);
            const dist = delta.length() || 0.1;
            const direction = delta.normalize();
            
            const displacement = dist - bond.equilibriumLength;
            const springForce = direction.mul(PHYSICS.springConstant * displacement);
            
            bond.atomA.force = bond.atomA.force.add(springForce);
            bond.atomB.force = bond.atomB.force.sub(springForce);
        }
        
        for (const atom of this.atoms) {
            if (atom.bonds.length >= 2 && atom.bondAngle) {
                const bondAtoms = atom.bonds.map(b => b.atomA === atom ? b.atomB : b.atomA);
                
                for (let i = 0; i < bondAtoms.length; i++) {
                    for (let j = i + 1; j < bondAtoms.length; j++) {
                        const a1 = bondAtoms[i];
                        const a2 = bondAtoms[j];
                        
                        const v1 = a1.pos.sub(atom.pos).normalize();
                        const v2 = a2.pos.sub(atom.pos).normalize();
                        
                        const cosAngle = v1.dot(v2);
                        const currentAngle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
                        const angleDiff = currentAngle - atom.bondAngle;
                        
                        if (Math.abs(angleDiff) > 0.01) {
                            const perp1 = new Vector(-v1.y, v1.x);
                            const perp2 = new Vector(-v2.y, v2.x);
                            
                            const cross = v1.x * v2.y - v1.y * v2.x;
                            const sign = cross > 0 ? 1 : -1;
                            
                            const angleForce = PHYSICS.angleConstant * angleDiff;
                            
                            a1.force = a1.force.add(perp1.mul(angleForce * sign));
                            a2.force = a2.force.add(perp2.mul(-angleForce * sign));
                        }
                    }
                }
            }
        }
        
        const thermalStrength = Math.sqrt(this.temperature) * 0.3;
        for (const atom of this.atoms) {
            const thermalForce = new Vector(
                (Math.random() - 0.5) * 2 * thermalStrength,
                (Math.random() - 0.5) * 2 * thermalStrength
            );
            atom.force = atom.force.add(thermalForce);
        }
    }
    
    integrate() {
        for (const atom of this.atoms) {
            if (atom === this.draggedAtom) continue;
            
            const acceleration = atom.force.mul(1 / atom.mass);
            const newPos = atom.pos.mul(2).sub(atom.prevPos).add(acceleration.mul(PHYSICS.dt * PHYSICS.dt));
            
            atom.prevPos = atom.pos.clone();
            atom.pos = newPos;
            
            const vel = atom.pos.sub(atom.prevPos).mul(1 / PHYSICS.dt);
            const speed = vel.length();
            if (speed > PHYSICS.maxVelocity) {
                const scaled = vel.mul(PHYSICS.maxVelocity / speed);
                atom.pos = atom.prevPos.add(scaled.mul(PHYSICS.dt));
            }
            
            const margin = atom.radius;
            if (atom.pos.x < margin) {
                atom.pos.x = margin;
                atom.prevPos.x = atom.pos.x + (atom.pos.x - atom.prevPos.x) * 0.5;
            }
            if (atom.pos.x > this.canvas.width - margin) {
                atom.pos.x = this.canvas.width - margin;
                atom.prevPos.x = atom.pos.x + (atom.pos.x - atom.prevPos.x) * 0.5;
            }
            if (atom.pos.y < margin) {
                atom.pos.y = margin;
                atom.prevPos.y = atom.pos.y + (atom.pos.y - atom.prevPos.y) * 0.5;
            }
            if (atom.pos.y > this.canvas.height - margin) {
                atom.pos.y = this.canvas.height - margin;
                atom.prevPos.y = atom.pos.y + (atom.pos.y - atom.prevPos.y) * 0.5;
            }
        }
    }
    
    calculateEnthalpy() {
        let H = 0;
        
        for (const bond of this.bonds) {
            H += bond.enthalpy * 100;
        }
        
        for (const atom of this.atoms) {
            if (atom.isRadical) {
                H += atom.availableValence * 50;
            }
        }
        
        return H;
    }
    
    calculateEntropy() {
        const molecules = this.countMolecules();
        return molecules * 0.5;
    }
    
    calculateFreeEnergy() {
        const H = this.calculateEnthalpy();
        const S = this.calculateEntropy();
        return H - this.temperature * S;
    }
    
    countMolecules() {
        const visited = new Set();
        let count = 0;
        
        for (const atom of this.atoms) {
            if (!visited.has(atom.id)) {
                this.dfsMolecule(atom, visited);
                count++;
            }
        }
        
        return count;
    }
    
    dfsMolecule(atom, visited) {
        visited.add(atom.id);
        for (const bond of atom.bonds) {
            const neighbor = bond.atomA === atom ? bond.atomB : bond.atomA;
            if (!visited.has(neighbor.id)) {
                this.dfsMolecule(neighbor, visited);
            }
        }
    }
    
    checkReactions() {
        const collisionPairs = [];
        
        for (const atom of this.atoms) {
            const neighbors = this.spatialHash.getNeighbors(atom);
            
            for (const other of neighbors) {
                if (atom.id >= other.id) continue;
                
                const dist = atom.pos.sub(other.pos).length();
                const minDist = atom.radius + other.radius + 10;
                
                if (dist < minDist) {
                    collisionPairs.push([atom, other]);
                }
            }
        }
        
        for (const [atomA, atomB] of collisionPairs) {
            this.tryReaction(atomA, atomB);
        }
    }
    
    tryReaction(atomA, atomB) {
        const existingBonds = this.bonds.filter(b => 
            (b.atomA === atomA && b.atomB === atomB) || 
            (b.atomA === atomB && b.atomB === atomA)
        );
        
        if (existingBonds.length > 0) {
            const bond = existingBonds[0];
            if (bond.order === 1 && atomA.availableValence > 0 && atomB.availableValence > 0) {
                this.tryUpgradeBond(bond, atomA, atomB);
            }
            this.tryBreakBond(bond);
        } else if (atomA.availableValence > 0 && atomB.availableValence > 0) {
            this.tryFormBond(atomA, atomB);
        }
    }
    
    tryUpgradeBond(bond, atomA, atomB) {
        const canDouble = (atomA.type === 'O' && atomB.type === 'O') ||
                          (atomA.type === 'C' && atomB.type === 'O') ||
                          (atomA.type === 'C' && atomB.type === 'C');
        
        if (!canDouble) return;
        
        const kT = this.temperature * 0.01;
        const doubleKey = bond.order === 1 && atomA.type === 'O' && atomB.type === 'O' ? 'O=O' :
                          bond.order === 1 && atomA.type === 'C' && atomB.type === 'O' ? 'C=O' : 'C=C';
        const props = BOND_PROPERTIES[doubleKey];
        
        const kineticFactor = Math.exp(-props.activationEnergy / kT);
        const probability = 0.2 * kineticFactor;
        
        if (Math.random() < probability) {
            bond.order = 2;
            bond.enthalpy = props.enthalpy;
            bond.activationEnergy = props.activationEnergy;
            bond.equilibriumLength = props.equilibriumLength;
        }
    }
    
    tryFormBond(atomA, atomB) {
        const key = this.getBondKey(atomA.type, atomB.type);
        const props = BOND_PROPERTIES[key] || { equilibriumLength: 40, enthalpy: -3.0, activationEnergy: 3.0 };
        
        const dH = props.enthalpy;
        const dS = -0.5;
        const dG = dH - this.temperature * dS * 0.001;
        
        const kT = this.temperature * 0.01;
        const kineticFactor = Math.exp(-props.activationEnergy / kT);
        
        let thermodynamicFactor;
        if (dG < 0) {
            thermodynamicFactor = 1;
        } else {
            thermodynamicFactor = Math.exp(-dG / kT);
        }
        
        const baseRate = 0.3;
        const probability = baseRate * kineticFactor * thermodynamicFactor;
        
        if (Math.random() < probability) {
            const bond = new Bond(atomA, atomB);
            this.bonds.push(bond);
        }
    }
    
    tryBreakBond(bond) {
        const kT = this.temperature * 0.01;
        const kineticFactor = Math.exp(-bond.activationEnergy / kT);
        
        const dH = -bond.enthalpy;
        const dS = 0.5;
        const dG = dH - this.temperature * dS * 0.001;
        
        let thermodynamicFactor;
        if (dG < 0) {
            thermodynamicFactor = 1;
        } else {
            thermodynamicFactor = Math.exp(-dG / kT);
        }
        
        const baseRate = 0.1;
        const probability = baseRate * kineticFactor * thermodynamicFactor;
        
        if (Math.random() < probability) {
            bond.destroy();
            const idx = this.bonds.indexOf(bond);
            if (idx > -1) this.bonds.splice(idx, 1);
        }
    }
    
    getBondKey(typeA, typeB) {
        const types = [typeA, typeB].sort();
        return `${types[0]}-${types[1]}`;
    }
    
    update() {
        if (this.paused || this.draggedAtom) return;
        
        this.updateSpatialHash();
        this.calculateForces();
        this.integrate();
        this.checkReactions();
        
        const G = this.calculateFreeEnergy();
        const molecules = this.countMolecules();
        
        this.energyHistory.push(G);
        this.moleculeHistory.push(molecules);
        
        if (this.energyHistory.length > this.maxHistoryLength) {
            this.energyHistory.shift();
            this.moleculeHistory.shift();
        }
        
        this.updateStats();
    }
    
    updateStats() {
        const H = this.calculateEnthalpy();
        const S = this.calculateEntropy();
        const G = this.calculateFreeEnergy();
        const molecules = this.countMolecules();
        
        document.getElementById('freeEnergy').textContent = G.toFixed(0);
        document.getElementById('enthalpy').textContent = H.toFixed(0);
        document.getElementById('entropy').textContent = S.toFixed(2);
        document.getElementById('moleculeCount').textContent = molecules;
        document.getElementById('atomCount').textContent = this.atoms.length;
    }
    
    draw() {
        this.ctx.fillStyle = '#0a0a0f';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawGrid();
        this.drawBonds();
        this.drawAtoms();
        this.drawGraph();
    }
    
    drawGrid() {
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        this.ctx.lineWidth = 1;
        
        const gridSize = 50;
        for (let x = 0; x < this.canvas.width; x += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }
        for (let y = 0; y < this.canvas.height; y += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }
    
    drawBonds() {
        for (const bond of this.bonds) {
            this.ctx.strokeStyle = 'rgba(200, 200, 200, 0.6)';
            this.ctx.lineWidth = 3;
            
            const dx = bond.atomB.pos.x - bond.atomA.pos.x;
            const dy = bond.atomB.pos.y - bond.atomA.pos.y;
            const len = Math.sqrt(dx * dx + dy * dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            
            const offset = 4;
            
            if (bond.order === 2) {
                this.ctx.beginPath();
                this.ctx.moveTo(bond.atomA.pos.x + nx * offset, bond.atomA.pos.y + ny * offset);
                this.ctx.lineTo(bond.atomB.pos.x + nx * offset, bond.atomB.pos.y + ny * offset);
                this.ctx.stroke();
                
                this.ctx.beginPath();
                this.ctx.moveTo(bond.atomA.pos.x - nx * offset, bond.atomA.pos.y - ny * offset);
                this.ctx.lineTo(bond.atomB.pos.x - nx * offset, bond.atomB.pos.y - ny * offset);
                this.ctx.stroke();
            } else {
                this.ctx.beginPath();
                this.ctx.moveTo(bond.atomA.pos.x, bond.atomA.pos.y);
                this.ctx.lineTo(bond.atomB.pos.x, bond.atomB.pos.y);
                this.ctx.stroke();
            }
        }
    }
    
    drawAtoms() {
        for (const atom of this.atoms) {
            const speed = atom.pos.sub(atom.prevPos).length() / PHYSICS.dt;
            const energyFactor = Math.min(1, speed / PHYSICS.maxVelocity);
            
            if (atom.isRadical || energyFactor > 0.3) {
                const glowRadius = atom.radius * (1.5 + energyFactor);
                const gradient = this.ctx.createRadialGradient(
                    atom.pos.x, atom.pos.y, 0,
                    atom.pos.x, atom.pos.y, glowRadius
                );
                
                const glowColor = atom.isRadical 
                    ? `rgba(255, ${Math.floor(150 - energyFactor * 100)}, 0, ${0.3 + energyFactor * 0.3})`
                    : `rgba(255, ${Math.floor(200 - energyFactor * 100)}, 0, ${energyFactor * 0.4})`;
                
                gradient.addColorStop(0, glowColor);
                gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
                
                this.ctx.fillStyle = gradient;
                this.ctx.beginPath();
                this.ctx.arc(atom.pos.x, atom.pos.y, glowRadius, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.fillStyle = atom.color;
            this.ctx.beginPath();
            this.ctx.arc(atom.pos.x, atom.pos.y, atom.radius, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.fillStyle = atom.type === 'H' ? '#333' : '#fff';
            this.ctx.font = `${atom.radius}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(atom.type, atom.pos.x, atom.pos.y);
        }
    }
    
    drawGraph() {
        const ctx = this.graphCtx;
        const w = this.graphCanvas.width;
        const h = this.graphCanvas.height;
        
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, w, h);
        
        if (this.energyHistory.length < 2) return;
        
        const minE = Math.min(...this.energyHistory);
        const maxE = Math.max(...this.energyHistory);
        const range = maxE - minE || 1;
        
        ctx.strokeStyle = '#00d4ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let i = 0; i < this.energyHistory.length; i++) {
            const x = (i / this.maxHistoryLength) * w;
            const y = h - ((this.energyHistory[i] - minE) / range) * (h - 20) - 10;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
        
        const maxMol = Math.max(...this.moleculeHistory, 1);
        
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let i = 0; i < this.moleculeHistory.length; i++) {
            const x = (i / this.maxHistoryLength) * w;
            const y = h - (this.moleculeHistory[i] / maxMol) * (h - 40) - 20;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
        
        ctx.fillStyle = '#00d4ff';
        ctx.font = '10px Arial';
        ctx.fillText('G', 10, 15);
        
        ctx.fillStyle = '#ff6b6b';
        ctx.fillText('Mol', 30, 15);
    }
    
    animate() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

window.addEventListener('load', () => {
    const canvas = document.getElementById('canvas');
    const graphCanvas = document.getElementById('graphCanvas');
    const sim = new Simulation(canvas, graphCanvas);
    
    for (let i = 0; i < 20; i++) {
        sim.addAtom('H');
    }
    for (let i = 0; i < 10; i++) {
        sim.addAtom('O');
    }
});
