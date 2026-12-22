/**
 * Todos los valores fijos del calculo. Los usan los calculadores y los publica
 * GET /internal/pricing/variables: un valor nuevo va aca, no suelto en una
 * formula, para que el panel muestre siempre lo que realmente se calcula.
 */
export const GET_PROFITABILITY_CONFIG = {
  targetOperatingProfitPercent: 0.25,
  utilityPercent: 0,
  meliTaxesPercent: 0.02,
  salesChannelCommissions: {
    megatone: 18.15,
    fravega: 13.915,
    oncity: 15,
  },
  /** Descuento posible maximo (%) para que un canal externo convenga. */
  salesChannelMaxDiscountPercent: 40,
  /** Multiplicadores sobre la cotizacion: 1.025 = +2,5 %. */
  exchangeRates: {
    tlqMultiplier: 1.025,
    amcoMultiplier: 1.02,
  },
  averageShippingArs: 11000,
  usaWarehouseUsd: 20,
  volumetricWeightMultiplier: 1.35,
  courier: {
    freightUsdPerKg: 7,
    freightExtraUsdPerKg: 0.65,
    freightExtraMultiplier: 1.1,
    fixedUsd: 3,
    handlingUsd: 250,
    handlingTaxedUsd: 255,
    handlingTaxMultiplier: 1.21,
    handlingKgDivisor: 200,
    productCostPercent: 0.01,
  },
  importDuties: {
    exemptionUsd: 400,
    productCostMultiplier: 1.01,
    freightUsdPerKg: 2.5,
  },
} as const;
