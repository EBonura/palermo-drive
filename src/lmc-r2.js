// Index of the round 2 landmark batches (the places the missing-monument scan ranked B). One file per batch, so that each can be edited on its own.
import { R2_M1 } from './lmc-r2-m1.js';
import { R2_M2 } from './lmc-r2-m2.js';
import { R2_G1 } from './lmc-r2-g1.js';
import { R2_G2 } from './lmc-r2-g2.js';
import { R2_C1 } from './lmc-r2-c1.js';
import { R2_C2 } from './lmc-r2-c2.js';
import { R2_C3 } from './lmc-r2-c3.js';
import { landmarkPackage } from './landmarks/package-builder.js';
import { R2_V1 } from './lmc-r2-v1.js';
import { R2_V2 } from './lmc-r2-v2.js';
import { R2_X1 } from './lmc-r2-x1.js';
import { R2_X2 } from './lmc-r2-x2.js';
export const R2_P1 = [
  'landmark-palace-ferrovie', 'landmark-palace-utveggio', 'landmark-palace-dato',
  'landmark-palace-ziino', 'landmark-palace-branciforte',
].map(id => landmarkPackage(id));

export const R2_P2 = [
  'landmark-palace-bonocore', 'landmark-palace-costantino', 'landmark-palace-lanza-tomasi',
  'landmark-palace-alliata', 'landmark-palace-francavilla',
].map(id => landmarkPackage(id));

export const ROUND2 = [...R2_M1, ...R2_M2, ...R2_G1, ...R2_G2, ...R2_C1, ...R2_C2, ...R2_C3, ...R2_P1, ...R2_P2, ...R2_V1, ...R2_V2, ...R2_X1, ...R2_X2];
