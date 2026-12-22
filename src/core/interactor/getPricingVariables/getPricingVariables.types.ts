import { SalesChannel } from '../getProfitability/getProfitability.types';

export interface PricingVariables {
  dolar: {
    mep: number;
    official: number;
    tcTlq: number;
    tcAmco: number;
    tlqSurchargePercent: number;
    amcoSurchargePercent: number;
    source: string;
    updatedAt: string | null;
    expiresAt: string | null;
    /** true si vencio y se sigue usando porque CriptoYa no respondio. */
    stale: boolean;
  };
  pricing: {
    targetOperatingProfitPercent: number;
    salesTaxesPercent: number;
    utilityPercent: number;
    salesChannelMaxDiscountPercent: number;
  };
  salesChannelCommissionsPercent: Record<SalesChannel, number>;
  costs: {
    averageShippingArs: number;
    usaWarehouseUsd: number;
    volumetricWeightMultiplier: number;
  };
  courier: {
    fixedUsd: number;
    usdPerVolumetricKg: number;
    productCostPercent: number;
  };
  importDuties: {
    exemptionUsd: number;
    freightUsdPerKg: number;
    productCostSurchargePercent: number;
  };
}
