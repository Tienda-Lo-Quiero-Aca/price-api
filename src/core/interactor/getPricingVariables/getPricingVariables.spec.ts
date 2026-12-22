import { calculateCostosAmco } from '../getProfitability/calculators/calculateCostosAmco';
import { GetPricingVariablesInteractor } from './getPricingVariables';

const DOLAR = { buy: 1200, sell: 1210, officialBuy: 1000 };

const execute = (extra: { fetchedAt?: number; expiresAt?: number } = {}) =>
  new GetPricingVariablesInteractor({
    execute: () => Promise.resolve({ ...DOLAR, ...extra }),
  } as never).execute();

describe('GetPricingVariablesInteractor', () => {
  it('devuelve el dolar con los recargos que usa el calculo', async () => {
    const { dolar } = await execute();

    expect(dolar).toMatchObject({
      mep: 1200,
      official: 1000,
      tcTlq: 1230,
      tcAmco: 1020,
      tlqSurchargePercent: 2.5,
      amcoSurchargePercent: 2,
    });
  });

  it('avisa cuando la cotizacion esta vencida', async () => {
    const now = Date.now();

    const fresh = await execute({ fetchedAt: now, expiresAt: now + 60_000 });
    const old = await execute({ fetchedAt: now - 2, expiresAt: now - 1 });

    expect(fresh.dolar.stale).toBe(false);
    expect(fresh.dolar.updatedAt).toBe(new Date(now).toISOString());
    expect(old.dolar.stale).toBe(true);
  });

  it('informa la misma tarifa de courier que se cobra', async () => {
    const { courier } = await execute();

    const charged = calculateCostosAmco({
      pesoVolumetrico: 10,
      tcAmco: 1000,
      precioAmzAmount: 5000,
    });

    expect(charged).toBeCloseTo(
      (courier.fixedUsd + courier.usdPerVolumetricKg * 10) * 1000 +
        (5000 * courier.productCostPercent) / 100,
      0,
    );
  });

  it('expresa los porcentajes en %, no como fraccion', async () => {
    const { pricing } = await execute();

    expect(pricing.targetOperatingProfitPercent).toBe(25);
    expect(pricing.salesTaxesPercent).toBe(2);
  });
});
