export interface DolarEntity {
  buy: number;
  sell: number;
  officialBuy: number;
  /** Momento en que se obtuvo de CriptoYa y hasta cuando se reutiliza (ms). */
  fetchedAt?: number;
  expiresAt?: number;
}
