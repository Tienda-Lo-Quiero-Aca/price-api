import { GET_PROFITABILITY_CONFIG } from '../getProfitability.config';

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

export function calculateDepositoUsa(tcTLQ: number): number {
  return roundCurrency(GET_PROFITABILITY_CONFIG.usaWarehouseUsd * tcTLQ);
}
