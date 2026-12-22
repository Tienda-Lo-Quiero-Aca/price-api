import { GET_PROFITABILITY_CONFIG } from '../getProfitability.config';

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

interface CalculateCostosAmcoParams {
  pesoVolumetrico: number;
  tcAmco: number;
  precioAmzAmount: number;
}

export function calculateCostosAmco({
  pesoVolumetrico,
  tcAmco,
  precioAmzAmount,
}: CalculateCostosAmcoParams): number {
  const { courier } = GET_PROFITABILITY_CONFIG;
  const subtotalUsd =
    pesoVolumetrico * courier.freightUsdPerKg +
    pesoVolumetrico *
      courier.freightExtraUsdPerKg *
      courier.freightExtraMultiplier +
    courier.fixedUsd +
    (courier.handlingUsd / courier.handlingKgDivisor +
      (courier.handlingTaxedUsd * courier.handlingTaxMultiplier) /
        courier.handlingKgDivisor) *
      pesoVolumetrico;

  return roundCurrency(
    subtotalUsd * tcAmco + precioAmzAmount * courier.productCostPercent,
  );
}
