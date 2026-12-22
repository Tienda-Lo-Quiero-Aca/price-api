import { DolarEntity } from 'src/core/entitis/getDolar/DolarEntity';
import { GET_PROFITABILITY_CONFIG } from '../getProfitability.config';
import { TiposDeCambioResult } from '../getProfitability.types';

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

export function calculateValorDolar(
  officialDolar: DolarEntity,
): TiposDeCambioResult {
  const { exchangeRates } = GET_PROFITABILITY_CONFIG;

  return {
    tcAmco: roundCurrency(
      officialDolar.officialBuy * exchangeRates.amcoMultiplier,
    ),
    tcTlq: roundCurrency(officialDolar.buy * exchangeRates.tlqMultiplier),
  };
}
