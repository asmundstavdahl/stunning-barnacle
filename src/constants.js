// Fysiske og kjemiske konstanter for simulatoren
export const k_B = 1.0; // Boltzmann-konstant (normalisert)

// Atom-typer med kjemiske egenskaper
export const ATOM_TYPES = {
  H: {
    symbol: 'H',
    mass: 1,
    radius: 12,
    valens: 1,
    elektronegativitet: 2.2,
    color: '#ffffff',
    strokeColor: '#aaaaaa',
  },
  O: {
    symbol: 'O',
    mass: 16,
    radius: 16,
    valens: 2,
    elektronegativitet: 3.44,
    color: '#ff4444',
    strokeColor: '#cc0000',
  },
  C: {
    symbol: 'C',
    mass: 12,
    radius: 14,
    valens: 4,
    elektronegativitet: 2.55,
    color: '#444444',
    strokeColor: '#111111',
  },
};

// Bindingstyper: likevektslengde (r0) og bindingsentalpi (E_bind, negativ = eksoterm)
// E_a: aktiveringsenergi
export const BOND_TYPES = {
  'H-H': { r0: 36, E_bind: -4.5, E_a: 1.5 },
  'O-O': { r0: 44, E_bind: -1.5, E_a: 0.8 },
  'C-C': { r0: 40, E_bind: -3.5, E_a: 1.2 },
  'H-O': { r0: 34, E_bind: -5.0, E_a: 1.0 },
  'O-H': { r0: 34, E_bind: -5.0, E_a: 1.0 },
  'H-C': { r0: 38, E_bind: -4.0, E_a: 1.0 },
  'C-H': { r0: 38, E_bind: -4.0, E_a: 1.0 },
  'O-C': { r0: 42, E_bind: -3.6, E_a: 1.1 },
  'C-O': { r0: 42, E_bind: -3.6, E_a: 1.1 },
};

// Vinkelparametere (theta_0 i radianer, k_theta: fjærkonstant)
export const ANGLE_PARAMS = {
  C: { theta0: (109.5 * Math.PI) / 180, k: 2.0 },
  O: { theta0: (104.5 * Math.PI) / 180, k: 1.5 },
};

// Globale simulasjonsparametere
export const SIM = {
  dt: 0.5,           // tidssteg
  v_max: 5,          // maks hastighet per steg (lavere = mer stabile kollisjoner)
  k_repulsion: 600,  // frastøtingskonstant
  k_spring: 3.5,     // fjærkonstant for bindinger (høyere = sterkere hold)
  r_collision: 50,   // kollisjonsradius for reaksjonsdeteksjon (større vindu)
  damping: 0.88,     // hastighetsdemping per steg (sterkere friksjon)
  PENALTY: 3.0,      // energistraff per ledig valens
  entropy_k: 0.5,    // entropikonstant k
};
