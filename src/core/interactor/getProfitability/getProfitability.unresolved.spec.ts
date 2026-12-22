import { MadreHttpError } from '../../drivers/repositories/madre-api/http/errors/MadreHttpError';
import { GetCategoryBySkuInteractor } from './fetchers/getCategoryBySku';
import { GetPriceSkuInteractor } from './fetchers/getPriceSku';
import { GetTaxesInteractor } from './fetchers/getTaxes';
import { GetProfitabilityInteractor } from './getProfitability';
import {
  GetProfitabilityBySalesChannelRequest,
  GetProfitabilityRequest,
} from './getProfitability.types';

const SKU = 'B0DQL4CXT1';

const ML: GetProfitabilityRequest = {
  mla: 'MLA1',
  sku: SKU,
  categoryId: 'MLA62527',
  publicationType: 'gold_special',
  salePrice: 100000,
  meliContributionPercentage: 0,
};

const CHANNEL: GetProfitabilityBySalesChannelRequest = {
  sku: SKU,
  salePrice: 100000,
  salesChannel: 'megatone',
};

type Missing = 'product' | 'category' | 'taxes' | 'commission';

/** Usa los fetchers reales; solo se simulan las respuestas de Madre y meli-api. */
function build(...missing: Missing[]) {
  const falta = (dato: Missing) => missing.includes(dato);

  return new GetProfitabilityInteractor(
    new GetPriceSkuInteractor({
      getBySkus: () =>
        Promise.resolve(
          falta('product') ? [] : [{ sku: SKU, amazonPrice: 90, maxWeight: 2 }],
        ),
    } as never),
    {
      execute: () =>
        Promise.resolve({ buy: 1000, sell: 1050, officialBuy: 900 }),
    } as never,
    new GetTaxesInteractor({
      getByMla: () =>
        falta('taxes')
          ? Promise.reject(new MadreHttpError(404, null, 'not found'))
          : Promise.resolve({
              composicion_conf_automeli_iva: 0.21,
              composicion_conf_automeli_imp2: 0,
            }),
    } as never),
    new GetCategoryBySkuInteractor({
      getBySkus: () =>
        Promise.resolve(
          falta('category')
            ? []
            : [{ sku: SKU, matches: [{ categoryId: 'MLA62527' }] }],
        ),
    } as never),
    {
      execute: () =>
        falta('commission')
          ? Promise.reject(new Error('status 401'))
          : Promise.resolve({ percentage: 14, fixedFee: 0, grossAmount: null }),
    } as never,
  );
}

describe('unresolvedReasons', () => {
  it.each([
    ['product', 'product_not_found'],
    ['taxes', 'category_taxes_not_found'],
    ['commission', 'commission_unavailable'],
  ] as const)('lote de Mercado Libre sin %s: %s', async (dato, motivo) => {
    const [detail] = await build(dato).executeDetailedBulk([ML]);
    const [summary] = await build(dato).executeBulk([ML]);

    expect(detail.unresolved).toBe(true);
    expect(detail.unresolvedReasons).toEqual([motivo]);
    expect(summary.status).toMatchObject({
      resolved: false,
      unresolvedReasons: [motivo],
    });
  });

  it('un lote informa todos los datos que faltan', async () => {
    const [detail] = await build(
      'product',
      'taxes',
      'commission',
    ).executeDetailedBulk([ML]);

    expect(detail.unresolvedReasons).toEqual([
      'product_not_found',
      'category_taxes_not_found',
      'commission_unavailable',
    ]);
  });

  it.each([
    ['product', 'product_not_found'],
    ['taxes', 'category_taxes_not_found'],
  ] as const)('pedido de a uno sin %s: %s', async (dato, motivo) => {
    const detail = await build(dato).executeDetailed(ML);

    expect(detail.unresolvedReasons).toEqual([motivo]);
  });

  it.each([
    ['product', 'product_not_found'],
    ['category', 'category_not_found'],
    ['taxes', 'category_taxes_not_found'],
  ] as const)('canal externo sin %s: %s', async (dato, motivo) => {
    const summary = await build(dato).executeBySalesChannel(CHANNEL);
    const detail = await build(dato).executeDetailedBySalesChannel(CHANNEL);
    const [bulk] = await build(dato).executeDetailedBySalesChannelBulk([
      CHANNEL,
    ]);

    for (const { status } of [summary, detail, bulk]) {
      expect(status.resolved).toBe(false);
      expect(status.unresolvedReasons).toEqual([motivo]);
    }
  });

  it('no agrega el campo cuando el calculo esta completo', async () => {
    const [detail] = await build().executeDetailedBulk([ML]);
    const summary = await build().execute(ML);
    const channel = await build().executeBySalesChannel(CHANNEL);

    expect(detail).not.toHaveProperty('unresolvedReasons');
    expect(summary.status).not.toHaveProperty('unresolvedReasons');
    expect(channel.status).not.toHaveProperty('unresolvedReasons');
  });
});
