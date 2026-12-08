/**
 * The seat data format (public/data/sala-mare.json). It is plain data so it
 * can be replaced by a file built from the real seat list of a ticketing
 * system (Entertix for the theatre, Bilete.ro for the Opera) without code
 * changes. See README → "Date reale".
 */

export type SeatStatus = 'available' | 'unavailable';

/** Which group a zone belongs to (drives the zone list and the camera framing). */
export type ZoneGroup = 'parter' | 'rang1' | 'rang2' | 'balcon';

/** Side as on the official map: seen by a spectator facing the stage. */
export type Side = 'S' | 'D' | 'C';

export interface Category {
  /** "I" … "V" */
  id: string;
  name: string;
  /** Main price (lei). Box seats in the back row may cost less: see Seat.price. */
  price: number;
  /** Lower price for the back seats of a box, if any. */
  backPrice?: number;
  /** Hex colour on the map. */
  color: string;
  description: string;
}

export interface Zone {
  /** e.g. "PARTER-S", "LOJA-R1-D-03", "LOJA-R2-C", "BALCON-C", "GALERIE-D" */
  id: string;
  /** Full Romanian name, e.g. "Loja 3 dreapta · Rang I" */
  name: string;
  /** Short label for chips, e.g. "Loja 3 D" */
  short: string;
  group: ZoneGroup;
  side: Side;
  /** Box number 1–7 (1 = next to the stage), only for lateral boxes. */
  box?: number;
  kind: 'stalls' | 'box' | 'balcony' | 'gallery';
}

export interface Seat {
  /** Unique code, e.g. "PARTER-S-R05-L12", "LOJA-R1-D-03-L2", "BALCON-C-R04-L08" */
  code: string;
  zone: string;
  /** Row number (in a box: 1 = front, 2 = back). */
  row: number;
  /** Seat number within the row (within the box for boxes). */
  number: number;
  /** Category id ("I" … "V"). */
  category: string;
  /** Price in lei (demo, see meta.priceNote). */
  price: number;
  status: SeatStatus;
  /** Floor point under the seat centre [x, y, z] (metres, see src/hall/spec.ts). */
  position: [number, number, number];
  /** Direction the seat faces, as a yaw angle in radians (0 = towards −z, the stage). */
  yaw: number;
}

export interface HallData {
  meta: {
    venue: string;
    hall: string;
    /** Which institutions use the hall. */
    usedBy: string[];
    version: string;
    generatedBy: string;
    capacity: number;
    priceNote: string;
    availabilityNote: string;
    disclaimer: string;
  };
  categories: Category[];
  zones: Zone[];
  seats: Seat[];
}
