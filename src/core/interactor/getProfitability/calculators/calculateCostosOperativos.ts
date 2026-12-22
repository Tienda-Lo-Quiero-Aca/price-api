import {
  CostosOperativosResult,
  DatosBaseResult,
  EmoResult,
  PricingFetchersResult,
  TiposDeCambioResult,
} from '../getProfitability.types';
import { GET_PROFITABILITY_CONFIG } from '../getProfitability.config';
import { calculateCostosAmco } from './calculateCostosAmco';
import { calculateDepositoUsa } from './calculateDepositoUsa';

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

export function calculateCostosOperativos(
  fetchers: PricingFetchersResult,
  datosBase: DatosBaseResult,
  tiposDeCambio: TiposDeCambioResult,
  emo: EmoResult,
): CostosOperativosResult {
  const { importDuties } = GET_PROFITABILITY_CONFIG;
  const commissionMpPercentage = fetchers.commissionCategory.percentage;
  const precioAmzAmount = roundCurrency(
    fetchers.productStatus.amazonPrice * tiposDeCambio.tcTlq,
  );
  const depositoUsaAmount = calculateDepositoUsa(tiposDeCambio.tcTlq);
  const costosAmcoAmount = calculateCostosAmco({
    pesoVolumetrico: datosBase.volumetricWeightKg,
    tcAmco: tiposDeCambio.tcAmco,
    precioAmzAmount,
  });
  const importBaseAmount = roundCurrency(
    precioAmzAmount * importDuties.productCostMultiplier +
      importDuties.freightUsdPerKg * datosBase.weightKg * tiposDeCambio.tcTlq,
  );
  const thresholdAmount = roundCurrency(
    importDuties.exemptionUsd * tiposDeCambio.tcTlq,
  );
  const taxableExcessAmount =
    importBaseAmount > thresholdAmount
      ? roundCurrency(importBaseAmount - thresholdAmount)
      : 0;
  const imptosAmcoExcessAmount = roundCurrency(
    taxableExcessAmount * emo.sumaTasasYDer,
  );
  const imptosAmcoAmount = roundCurrency(
    imptosAmcoExcessAmount +
      (imptosAmcoExcessAmount + importBaseAmount) * emo.ivaCatAranc,
  );

  return {
    commissionMpPercentage,
    envioMlAmount: GET_PROFITABILITY_CONFIG.averageShippingArs,
    precioAmzAmount,
    depositoUsaAmount,
    costosAmcoAmount,
    imptosAmcoAmount,
  };
}
