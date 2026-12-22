import { GET_PROFITABILITY_CONFIG } from '../getProfitability.config';

function roundWeight(value: number): number {
  return Number(value.toFixed(2));
}

export function calculatepesoVolumetrico(weightKg: number): number {
  return roundWeight(
    weightKg * GET_PROFITABILITY_CONFIG.volumetricWeightMultiplier,
  );
}
