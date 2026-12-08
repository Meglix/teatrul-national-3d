/**
 * Dimensions of Sala Mare (metres). Every number here is an ESTIMATE unless
 * the comment says otherwise: there is no public drawing with dimensions.
 * How each one was estimated is written in ASSUMPTIONS.md.
 *
 * Coordinate system (shared by the seat generator and the renderer):
 *   y up; z along the hall axis, 0 = proscenium (portal) plane, +z towards
 *   the back of the hall; x across: +x = DREAPTA, −x = STÂNGA, as seen by a
 *   spectator facing the stage (the convention of the official seat map).
 *   y = 0 is the stalls floor at row 1.
 */
export const SPEC = {
  /**
   * The horseshoe: the plan line of the front edge of the box parapets.
   * A semicircle at the back (radius `radius`, centre at z = `centerZ`),
   * continued past 90° by `convergeDeg` and then by straight sides that
   * converge slightly towards the stage, down to the proscenium plane z = 0.
   */
  horseshoe: { radius: 8.2, centerZ: 12.4, convergeDeg: 5 },

  /** Stage and proscenium. */
  stage: {
    portalHalfWidth: 5.0,
    floorY: 1.1,
    /** Height of the portal opening above the stage floor. */
    portalHeight: 8.4,
    /** Stage house behind the portal. */
    depth: 15,
    halfWidth: 11,
    houseHeight: 20,
  },

  /** Rows of the stalls are arcs around this point (plan), so they curve gently. */
  rowCenterZ: -18,

  /** Orchestra pit, between the apron and the first row. */
  pit: {
    /** Radius (around rowCenterZ) of the apron front edge. */
    apronRadius: 19.4,
    /** Radius of the pit rail (front of the stalls). */
    railRadius: 21.9,
    halfWidth: 6.6,
    floorY: -2.1,
  },

  stalls: {
    rows: 17, // counted on the official seat map (operacluj.ro, sala-bilete.jpg)
    row1Radius: 23.0,
    rowPitch: 0.9,
    risePerRow: 0.07,
    seatPitch: 0.6,
    centralAisle: 1.2,
    sideAisle: 1.2,
    /** Rows 1–2 are visibly shorter on the official map (side exits near the stage). */
    maxSeatsPerBlock: { 1: 7, 2: 8 } as Record<number, number>,
  },

  /**
   * Ground-floor wall around the stalls, as an offset outwards from the
   * horseshoe: `side` on the straight sides, growing by `backExtra` at the back
   * (the back rows sit under the overhang of the first tier).
   */
  groundWall: { side: 1.0, backExtra: 2.2 },

  /** The three tiers above the stalls. `setback` moves a tier's parapet behind the horseshoe line. */
  tiers: {
    R1: { floorY: 3.6, setback: 0.0 },
    R2: { floorY: 6.7, setback: 0.15 },
    B: { floorY: 9.8, setback: 0.35 },
  },
  slabThickness: 0.45,
  parapetHeight: 0.85,
  parapetThickness: 0.24,

  boxes: {
    /** Half of the central box's width along the horseshoe. */
    centralHalfWidth: 1.8,
    /** Width of a lateral box along the horseshoe; 7 per side (numbered 1 at the stage … 7 at the centre). */
    width: 2.6,
    perSide: 7,
    depth: 2.3,
    frontRowOffset: 0.6,
    backRowOffset: 1.45,
    backRowRise: 0.18,
    seatPitch: 0.66,
    frontSeats: 3,
    backSeats: 3,
    centralFrontSeats: 5,
    centralBackSeats: 5,
    /** Proscenium boxes (avanscenă), drawn on the map but not in the price list: architecture only. */
    prosceniumFrom: 20.3,
    prosceniumTo: 23.5,
  },

  /** Third tier: central balcony, two side wings, two side galleries. */
  balcony: {
    rowPitch: 0.85,
    risePerRow: 0.38,
    firstRowOffset: 0.6,
    seatPitch: 0.55,
    blockAisle: 0.45,
    central: { from: -3.0, to: 3.0, rows: 10 },
    wing: { from: 4.4, to: 8.4, rows: 8 },
    gallery: { from: 10.0, to: 19.6, rows: 2, exitFrom: 14.2, exitTo: 15.4 },
  },

  ceiling: { y: 17.0, coveStartY: 14.2, coveInset: 2.0 },

  /** Seated eye height above the floor the seat stands on. */
  eyeHeight: 1.15,
  /** What a spectator looks at: the middle of the stage, at the height of an actor's face. */
  stageFocus: { x: 0, y: 2.8, z: -3.5 },
} as const;

export const DEG = Math.PI / 180;
