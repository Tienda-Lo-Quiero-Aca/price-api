import { Injectable } from '@nestjs/common';
import { calculateValorDolar } from '../getProfitability/calculators/calculateValorDolar';
import { GetDolarValueInteractor } from '../getProfitability/fetchers/getDolarValue';
import { GET_PROFITABILITY_CONFIG } from '../getProfitability/getProfitability.config';
import { PricingVariables } from './getPricingVariables.types';

/** Evita restos de coma flotante al pasar 0.07 o 1.025 a porcentaje. */
function round(value: number): number {
  return Number(value.toFixed(6));
}

@Injectable()
export class GetPricingVariablesInteractor {
  constructor(private readonly getDolarValue: GetDolarValueInteractor) {}

  async execute(): Promise<PricingVariables> {
    const config = GET_PROFITABILITY_CONFIG;
    const { courier, exchangeRates, importDuties } = config;
    const dolar = await this.getDolarValue.execute();
    const { tcTlq, tcAmco } = calculateValorDolar(dolar);

    return {
      dolar: {
        mep: dolar.buy,
        official: dolar.officialBuy,
        tcTlq,
        tcAmco,
        tlqSurchargePercent: round((exchangeRates.tlqMultiplier - 1) * 100),
        amcoSurchargePercent: round((exchangeRates.amcoMultiplier - 1) * 100),
        source: 'criptoya',
        updatedAt: toIso(dolar.fetchedAt),
        expiresAt: toIso(dolar.expiresAt),
        stale: dolar.expiresAt !== undefined && dolar.expiresAt <= Date.now(),
      },
      pricing: {
        targetOperatingProfitPercent: round(
          config.targetOperatingProfitPercent * 100,
        ),
        salesTaxesPercent: round(config.meliTaxesPercent * 100),
        utilityPercent: round(config.utilityPercent * 100),
        salesChannelMaxDiscountPercent: config.salesChannelMaxDiscountPercent,
      },
      salesChannelCommissionsPercent: { ...config.salesChannelCommissions },
      costs: {
        averageShippingArs: config.averageShippingArs,
        usaWarehouseUsd: config.usaWarehouseUsd,
        volumetricWeightMultiplier: config.volumetricWeightMultiplier,
      },
      courier: {
        fixedUsd: courier.fixedUsd,
        usdPerVolumetricKg: round(
          courier.freightUsdPerKg +
            courier.freightExtraUsdPerKg * courier.freightExtraMultiplier +
            (courier.handlingUsd +
              courier.handlingTaxedUsd * courier.handlingTaxMultiplier) /
              courier.handlingKgDivisor,
        ),
        productCostPercent: round(courier.productCostPercent * 100),
      },
      importDuties: {
        exemptionUsd: importDuties.exemptionUsd,
        freightUsdPerKg: importDuties.freightUsdPerKg,
        productCostSurchargePercent: round(
          (importDuties.productCostMultiplier - 1) * 100,
        ),
      },
    };
  }
}

function toIso(timestamp: number | undefined): string | null {
  return timestamp === undefined ? null : new Date(timestamp).toISOString();
}
