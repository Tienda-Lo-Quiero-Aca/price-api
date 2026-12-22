import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { calculateCostosCalculados } from './calculators/calculateCostosCalculados';
import { calculateDatosBase } from './calculators/calculateDatosBase';
import { calculateEmo } from './calculators/calculateEmo';
import { calculatePrecio } from './calculators/calculatePrecio';
import { calculateResultados } from './calculators/calculateResultados';
import { calculateCostosOperativos } from './calculators/calculateCostosOperativos';
import { calculateValorDolar } from './calculators/calculateValorDolar';
import { GET_PROFITABILITY_CONFIG } from './getProfitability.config';
import { GetCategoryBySkuInteractor } from './fetchers/getCategoryBySku';
import { GetCommissionCategoryInteractor } from './fetchers/getCommissionCategory';

import { GetDolarValueInteractor } from './fetchers/getDolarValue';
import { GetPriceSkuInteractor } from './fetchers/getPriceSku';
import { GetTaxesInteractor } from './fetchers/getTaxes';
import {
  GetProfitabilityBySalesChannelRequest,
  GetProfitabilityDetailedResult,
  GetProfitabilityRequest,
  PricingFetchersResult,
  SalesChannel,
  UnresolvedReason,
} from './getProfitability.types';
import { GetProfitabilityBySalesChannelResponseDto } from 'src/app/controllers/GetProfitability/dto/get-profitability-by-sales-channel-response.dto';
import { GetProfitabilityBySalesChannelDetailsResponseDto } from 'src/app/controllers/GetProfitability/dto/get-profitability-by-sales-channel-details-response.dto';
import { GetProfitabilityResponseDto } from 'src/app/controllers/GetProfitability/dto/get-profitability-response.dto';
import { MadreHttpError } from 'src/core/drivers/repositories/madre-api/http/errors/MadreHttpError';
import { MeliCommissionCategoryEntity } from 'src/core/entitis/meli-api/getCommissionCategory/MeliCommissionCategory';
import { DolarEntity } from 'src/core/entitis/getDolar/DolarEntity';
import { MadreProductStatusDto } from 'src/core/entitis/madre-api/getPrice/dto/MadreProductStatusDto';
import { TaxCategory } from 'src/core/entitis/madre-api/getTaxes/TaxCategory';

@Injectable()
export class GetProfitabilityInteractor {
  private static readonly VALID_SKU_PATTERN = /^B0[A-Z0-9]{8}$/;

  private readonly logger = new Logger(GetProfitabilityInteractor.name);

  constructor(
    private readonly getPriceSkuInteractor: GetPriceSkuInteractor,
    private readonly getDolarValueInteractor: GetDolarValueInteractor,
    private readonly getTaxesInteractor: GetTaxesInteractor,
    private readonly getCategoryBySkuInteractor: GetCategoryBySkuInteractor,
    private readonly getCommissionCategoryInteractor: GetCommissionCategoryInteractor,
  ) {}

  async execute(
    body: GetProfitabilityRequest,
  ): Promise<GetProfitabilityResponseDto> {
    const detail = await this.executeDetailed(body);
    return this.buildProfitabilityResponse(detail);
  }

  async executeBulk(
    bodies: GetProfitabilityRequest[],
  ): Promise<GetProfitabilityResponseDto[]> {
    const details = await this.executeDetailedBulk(bodies);
    return details.map((detail) => this.buildProfitabilityResponse(detail));
  }

  async executeDetailedBulk(
    bodies: GetProfitabilityRequest[],
  ): Promise<GetProfitabilityDetailedResult[]> {
    const uniqueSkus = [...new Set(bodies.map((item) => item.sku.trim()))];
    const uniqueCategoryIds = [
      ...new Set(bodies.map((item) => item.categoryId.trim())),
    ];

    // Los tres primeros fetchers son compartidos por todo el lote: si fallan no
    // hay nada calculable para ningun item y el lote entero debe fallar. La
    // comision, en cambio, se pide item por item contra meli-api: un fallo
    // puntual invalida solo ese item y no tumba a los otros 49.
    const [officialDolar, productStatuses, taxesByCategory, commissionResults] =
      await Promise.all([
        this.getDolarValueInteractor.execute(),
        this.getPriceSkuInteractor.executeMany(uniqueSkus),
        this.getTaxesInteractor.executeMany(uniqueCategoryIds),
        Promise.all(
          bodies.map(async (body) => {
            const key = this.buildCommissionKey(body);

            try {
              return {
                key,
                commissionCategory:
                  await this.getCommissionCategoryInteractor.execute({
                    mla: body.mla,
                    price: body.salePrice,
                    categoryId: body.categoryId,
                    listingTypeId: body.publicationType,
                  }),
              };
            } catch (error) {
              this.logger.error(
                `Commission lookup failed for mla ${body.mla} (sku ${body.sku}): ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
              return { key, commissionCategory: null };
            }
          }),
        ),
      ]);

    const commissionsByRequest = new Map(
      commissionResults
        .filter((result) => result.commissionCategory !== null)
        .map((result) => [result.key, result.commissionCategory!] as const),
    );
    const failedCommissions = commissionResults.filter(
      (result) => result.commissionCategory === null,
    ).length;

    if (failedCommissions > 0) {
      this.logger.error(
        `Bulk profitability: ${failedCommissions} of ${bodies.length} items could not resolve their Mercado Libre commission; they are returned with status.resolved = false`,
      );
    }

    // El item cuya comision fallo no quedo en el mapa, asi que cae en el
    // resultado en cero de buildDetailedResultFromResolvedData, que lo marca
    // con unresolved=true. Los consumidores lo distinguen por status.resolved:
    // no es "no rentable", es "no se pudo calcular".
    return bodies.map((body) =>
      this.buildDetailedResultFromResolvedData({
        body,
        productStatus: productStatuses.get(body.sku) ?? null,
        taxes: taxesByCategory.get(body.categoryId) ?? null,
        officialDolar,
        commissionCategory: commissionsByRequest.get(this.buildCommissionKey(body)),
      }),
    );
  }

  async executeDetailedBySalesChannelBulk(
    bodies: GetProfitabilityBySalesChannelRequest[],
  ): Promise<GetProfitabilityBySalesChannelDetailsResponseDto[]> {
    const uniqueSkus = [...new Set(bodies.map((item) => item.sku.trim()))];
    const [categoriesBySku, productStatuses, officialDolar] = await Promise.all([
      this.getCategoryBySkuInteractor.executeMany(uniqueSkus),
      this.getPriceSkuInteractor.executeMany(uniqueSkus),
      this.getDolarValueInteractor.execute(),
    ]);

    const uniqueCategoryIds = [
      ...new Set(
        bodies
          .map((body) => categoriesBySku.get(body.sku))
          .filter((categoryId): categoryId is string => Boolean(categoryId)),
      ),
    ];
    const taxesByCategory =
      await this.getTaxesInteractor.executeMany(uniqueCategoryIds);

    return bodies.map((body) => {
      const categoryId = categoriesBySku.get(body.sku);

      if (!categoryId) {
        this.logger.warn(
          `Returning zeroed profitability detail because categoryId was not found for sku ${body.sku}`,
        );
        return this.mapSalesChannelDetailResponse(
          body,
          this.buildZeroedDetailedResult(
            {
              mla: '',
              categoryId: '',
              publicationType: body.salesChannel,
              sku: body.sku,
              salePrice: body.salePrice,
              meliContributionPercentage: 0,
            },
            productStatuses.has(body.sku)
              ? ['category_not_found']
              : ['product_not_found', 'category_not_found'],
          ),
        );
      }

      const detail = this.buildDetailedResultFromResolvedData({
        body: {
          mla: '',
          categoryId,
          publicationType: body.salesChannel,
          sku: body.sku,
          salePrice: body.salePrice,
          meliContributionPercentage: 0,
        },
        productStatus: productStatuses.get(body.sku) ?? null,
        taxes: taxesByCategory.get(categoryId) ?? null,
        officialDolar,
        commissionCategory: this.buildSalesChannelCommission(body.salesChannel),
      });

      return this.mapSalesChannelDetailResponse(body, detail);
    });
  }

  async executeBySalesChannel(
    body: GetProfitabilityBySalesChannelRequest,
  ): Promise<GetProfitabilityBySalesChannelResponseDto> {
    const detail = await this.executeDetailedBySalesChannelInternal(body);
    const response = this.buildProfitabilityResponse(detail);
    const profitable = this.isSalesChannelProfitable(detail);

    return {
      input: {
        sku: body.sku,
        salePrice: body.salePrice,
        salesChannel: body.salesChannel,
      },
      prices: response.prices,
      economics: response.economics,
      status: {
        profitable,
        shouldPause: !profitable,
        resolved: detail.unresolved !== true,
        ...(detail.unresolvedReasons && {
          unresolvedReasons: detail.unresolvedReasons,
        }),
      },
    };
  }

  private buildProfitabilityResponse(
    detail: GetProfitabilityDetailedResult,
  ): GetProfitabilityResponseDto {
    const cost = detail.precio.suggestedPrice;
    const profitAmount = Number(
      (detail.prices.sellerNetPrice - cost).toFixed(2),
    );
    const profitabilityPercent =
      detail.prices.sellerNetPrice > 0
        ? Number(
            ((profitAmount / detail.prices.sellerNetPrice) * 100).toFixed(2),
          )
        : 0;
    const marginPercent =
      cost > 0 ? Number(((profitAmount / cost) * 100).toFixed(2)) : 0;
    const profitable = this.isProfitable({
      detail,
    });

    return {
      input: detail.input,
      prices: detail.prices,
      economics: {
        cost,
        profitAmount,
        profitabilityPercent,
        marginPercent,
      },
      status: {
        profitable,
        shouldPause: !profitable,
        resolved: detail.unresolved !== true,
        ...(detail.unresolvedReasons && {
          unresolvedReasons: detail.unresolvedReasons,
        }),
      },
    };
  }

  async executeDetailedBySalesChannel(
    body: GetProfitabilityBySalesChannelRequest,
  ): Promise<GetProfitabilityBySalesChannelDetailsResponseDto> {
    const detail = await this.executeDetailedBySalesChannelInternal(body);
    return this.mapSalesChannelDetailResponse(body, detail);
  }

  private async executeDetailedBySalesChannelInternal(
    body: GetProfitabilityBySalesChannelRequest,
  ): Promise<GetProfitabilityDetailedResult> {
    let categoryId: string | null;

    try {
      categoryId = await this.getCategoryBySkuInteractor.execute(body.sku);
    } catch (error) {
      if (this.shouldReturnZeroedResult(error)) {
        this.logger.warn(
          `Returning zeroed profitability detail because category lookup failed: ${JSON.stringify({
            sku: body.sku,
            salesChannel: body.salesChannel,
            reason:
              error instanceof Error ? error.message : 'Unknown Madre error',
          })}`,
        );
        return this.buildZeroedDetailedResult(
          {
            mla: '',
            categoryId: '',
            publicationType: body.salesChannel,
            sku: body.sku,
            salePrice: body.salePrice,
            meliContributionPercentage: 0,
          },
          ['category_not_found'],
        );
      }

      throw error;
    }

    if (!categoryId) {
      this.logger.warn(
        `Returning zeroed profitability detail because categoryId was not found for sku ${body.sku}`,
      );
      return this.buildZeroedDetailedResult(
        {
          mla: '',
          categoryId: '',
          publicationType: body.salesChannel,
          sku: body.sku,
          salePrice: body.salePrice,
          meliContributionPercentage: 0,
        },
        ['category_not_found'],
      );
    }

    return this.calculateDetailedResult({
      body: {
        mla: '',
        categoryId,
        publicationType: body.salesChannel,
        sku: body.sku,
        salePrice: body.salePrice,
        meliContributionPercentage: 0,
      },
      commissionCategory: this.buildSalesChannelCommission(body.salesChannel),
    });
  }

  private isProfitable({
    detail,
  }: {
    detail: GetProfitabilityDetailedResult;
  }): boolean {
    const missingRequiredValue = this.findMissingRequiredValue(detail);
    if (missingRequiredValue) {
      this.logger.warn(
        `Product marked as not profitable because a required pricing value is missing: ${JSON.stringify({
          sku: detail.input.sku,
          field: missingRequiredValue,
        })}`,
      );
      return false;
    }

    if (
      detail.datosBase.weightKg <= 0 ||
      detail.datosBase.volumetricWeightKg <= 0
    ) {
      this.logger.warn(
        `Product marked as not profitable because weight is missing or zero: ${JSON.stringify({
          sku: detail.input.sku,
          weightKg: detail.datosBase.weightKg,
          volumetricWeightKg: detail.datosBase.volumetricWeightKg,
        })}`,
      );
      return false;
    }

    if (!GetProfitabilityInteractor.VALID_SKU_PATTERN.test(detail.input.sku)) {
      this.logger.warn(
        `Product marked as not profitable because sku has an invalid format: ${detail.input.sku}`,
      );
      return false;
    }

    return true;
  }

  private findMissingRequiredValue(
    detail: GetProfitabilityDetailedResult,
  ): string | null {
    const requiredNumericFields: Array<[string, number]> = [
      ['prices.salePrice', detail.prices.salePrice],
      ['prices.sellerNetPrice', detail.prices.sellerNetPrice],
      ['datosBase.weightKg', detail.datosBase.weightKg],
      ['datosBase.volumetricWeightKg', detail.datosBase.volumetricWeightKg],
      [
        'costosOperativos.commissionMpPercentage',
        detail.costosOperativos.commissionMpPercentage,
      ],
      ['costosOperativos.precioAmzAmount', detail.costosOperativos.precioAmzAmount],
      ['costosOperativos.depositoUsaAmount', detail.costosOperativos.depositoUsaAmount],
      ['costosOperativos.costosAmcoAmount', detail.costosOperativos.costosAmcoAmount],
      ['costosOperativos.imptosAmcoAmount', detail.costosOperativos.imptosAmcoAmount],
      ['emo.ivaCatAranc', detail.emo.ivaCatAranc],
      ['emo.sumaTasasYDer', detail.emo.sumaTasasYDer],
      ['precio.suggestedPrice', detail.precio.suggestedPrice],
    ];

    for (const [field, value] of requiredNumericFields) {
      if (!Number.isFinite(value)) {
        return field;
      }
    }

    return null;
  }

  async executeDetailed(
    body: GetProfitabilityRequest,
  ): Promise<GetProfitabilityDetailedResult> {
    const commissionCategory =
      await this.getCommissionCategoryInteractor.execute({
        mla: body.mla,
        price: body.salePrice,
        categoryId: body.categoryId,
        listingTypeId: body.publicationType,
      });

    return this.calculateDetailedResult({
      body,
      commissionCategory,
    });
  }

  private async calculateDetailedResult({
    body,
    commissionCategory,
  }: {
    body: GetProfitabilityRequest;
    commissionCategory: MeliCommissionCategoryEntity;
  }): Promise<GetProfitabilityDetailedResult> {
    let productStatus;
    let taxes;

    try {
      productStatus = await this.getPriceSkuInteractor.execute(body.sku);

      if (!productStatus) {
        throw new NotFoundException(
          `No product status found for sku ${body.sku}`,
        );
      }

      taxes = await this.getTaxesInteractor.execute(body.categoryId);
    } catch (error) {
      if (this.shouldReturnZeroedResult(error)) {
        this.logger.warn(
          `Returning zeroed profitability detail because Madre data is missing: ${JSON.stringify({
            sku: body.sku,
            categoryId: body.categoryId,
            reason:
              error instanceof Error ? error.message : 'Unknown Madre error',
          })}`,
        );
        // Se piden en orden: si ya hay producto, lo que falto son los impuestos.
        return this.buildZeroedDetailedResult(body, [
          productStatus ? 'category_taxes_not_found' : 'product_not_found',
        ]);
      }

      throw error;
    }

    const officialDolar = await this.getDolarValueInteractor.execute();
    return this.buildDetailedResultFromResolvedData({
      body,
      productStatus,
      taxes,
      officialDolar,
      commissionCategory,
    });
  }

  private buildSalesChannelCommission(
    salesChannel: SalesChannel,
  ): MeliCommissionCategoryEntity {
    return {
      percentage:
        GET_PROFITABILITY_CONFIG.salesChannelCommissions[salesChannel],
      fixedFee: null,
      grossAmount: null,
    };
  }

  private mapSalesChannelDetailResponse(
    body: GetProfitabilityBySalesChannelRequest,
    detail: GetProfitabilityDetailedResult,
  ): GetProfitabilityBySalesChannelDetailsResponseDto {
    const profitable = this.isSalesChannelProfitable(detail);

    return {
      input: {
        sku: body.sku,
        salePrice: body.salePrice,
        salesChannel: body.salesChannel,
      },
      prices: detail.prices,
      datosBase: detail.datosBase,
      tiposDeCambio: detail.tiposDeCambio,
      costosOperativos: detail.costosOperativos,
      emo: detail.emo,
      costosCalculados: detail.costosCalculados,
      resultados: detail.resultados,
      precio: detail.precio,
      status: {
        profitable,
        shouldPause: !profitable,
        resolved: detail.unresolved !== true,
        ...(detail.unresolvedReasons && {
          unresolvedReasons: detail.unresolvedReasons,
        }),
      },
    };
  }

  private isSalesChannelProfitable(
    detail: GetProfitabilityDetailedResult,
  ): boolean {
    const discountPercent = this.parsePercent(detail.precio.discount);

    if (
      discountPercent <= 0 ||
      discountPercent > GET_PROFITABILITY_CONFIG.salesChannelMaxDiscountPercent
    ) {
      return false;
    }

    const requiredPositiveFields: Array<[string, number]> = [
      ['prices.salePrice', detail.prices.salePrice],
      ['prices.sellerNetPrice', detail.prices.sellerNetPrice],
      ['datosBase.weightKg', detail.datosBase.weightKg],
      ['datosBase.volumetricWeightKg', detail.datosBase.volumetricWeightKg],
      ['tiposDeCambio.tcAmco', detail.tiposDeCambio.tcAmco],
      ['tiposDeCambio.tcTlq', detail.tiposDeCambio.tcTlq],
      [
        'costosOperativos.commissionMpPercentage',
        detail.costosOperativos.commissionMpPercentage,
      ],
      ['costosOperativos.precioAmzAmount', detail.costosOperativos.precioAmzAmount],
      ['costosOperativos.depositoUsaAmount', detail.costosOperativos.depositoUsaAmount],
      ['costosOperativos.costosAmcoAmount', detail.costosOperativos.costosAmcoAmount],
      ['costosOperativos.imptosAmcoAmount', detail.costosOperativos.imptosAmcoAmount],
      ['emo.ivaCatAranc', detail.emo.ivaCatAranc],
      ['emo.sumaTasasYDer', detail.emo.sumaTasasYDer],
      ['precio.suggestedPrice', detail.precio.suggestedPrice],
    ];

    return requiredPositiveFields.every(([, value]) => value > 0);
  }

  private parsePercent(value: string): number {
    const normalizedValue = Number.parseFloat(value.replace('%', '').trim());
    return Number.isFinite(normalizedValue) ? normalizedValue : 0;
  }

  private shouldReturnZeroedResult(error: unknown): boolean {
    if (error instanceof NotFoundException) {
      return true;
    }

    return error instanceof MadreHttpError && error.statusCode === 404;
  }

  private buildDetailedResultFromResolvedData({
    body,
    productStatus,
    taxes,
    officialDolar,
    commissionCategory,
  }: {
    body: GetProfitabilityRequest;
    productStatus: MadreProductStatusDto | null;
    taxes: TaxCategory | null;
    officialDolar: DolarEntity;
    commissionCategory?: MeliCommissionCategoryEntity;
  }): GetProfitabilityDetailedResult {
    if (!productStatus || !taxes || !commissionCategory) {
      this.logger.warn(
        `Returning zeroed profitability detail because resolved data is missing: ${JSON.stringify({
          sku: body.sku,
          categoryId: body.categoryId,
          hasProductStatus: Boolean(productStatus),
          hasTaxes: Boolean(taxes),
          hasCommissionCategory: Boolean(commissionCategory),
        })}`,
      );
      const reasons: UnresolvedReason[] = [];
      if (!productStatus) reasons.push('product_not_found');
      if (!taxes) reasons.push('category_taxes_not_found');
      if (!commissionCategory) reasons.push('commission_unavailable');

      return this.buildZeroedDetailedResult(body, reasons);
    }

    const fetchers: PricingFetchersResult = {
      body,
      productStatus,
      officialDolar,
      taxes,
      commissionCategory,
    };

    const datosBase = calculateDatosBase(fetchers);
    const tiposDeCambio = calculateValorDolar(fetchers.officialDolar);
    const emo = calculateEmo(fetchers);
    const costosOperativos = calculateCostosOperativos(
      fetchers,
      datosBase,
      tiposDeCambio,
      emo,
    );
    const costosCalculados = calculateCostosCalculados(
      datosBase,
      costosOperativos,
    );
    const resultados = calculateResultados(
      datosBase,
      costosOperativos,
      costosCalculados,
    );
    const precio = calculatePrecio(datosBase, costosOperativos);
    const salePrice = body.salePrice;
    const meliContributionPercentage = body.meliContributionPercentage ?? 0;
    const meliContributionAmount = Number(
      (datosBase.sellerNetPrice - salePrice).toFixed(2),
    );

    return {
      input: {
        mla: body.mla,
        categoryId: body.categoryId,
        publicationType: body.publicationType,
        sku: body.sku,
        salePrice,
        meliContributionPercentage,
      },
      prices: {
        salePrice,
        meliContributionPercentage,
        meliContributionAmount,
        sellerNetPrice: datosBase.sellerNetPrice,
      },
      datosBase,
      tiposDeCambio,
      costosOperativos,
      emo,
      costosCalculados,
      resultados: {
        totalCosts: resultados.totalCosts,
        operatingProfit: resultados.operatingProfit,
        operatingProfitPercent: `${(
          resultados.operatingProfitPercent * 100
        ).toFixed(1)}%`,
      },
      precio,
    };
  }

  private buildCommissionKey(body: GetProfitabilityRequest): string {
    return [
      body.mla,
      body.categoryId,
      body.publicationType,
      body.salePrice,
    ].join('|');
  }

  private buildZeroedDetailedResult(
    body: GetProfitabilityRequest,
    unresolvedReasons: UnresolvedReason[],
  ): GetProfitabilityDetailedResult {
    const salePrice = body.salePrice;
    const meliContributionPercentage = body.meliContributionPercentage ?? 0;

    return {
      unresolved: true,
      unresolvedReasons,
      input: {
        mla: body.mla,
        categoryId: body.categoryId,
        publicationType: body.publicationType,
        sku: body.sku,
        salePrice,
        meliContributionPercentage,
      },
      prices: {
        salePrice: 0,
        meliContributionPercentage: 0,
        meliContributionAmount: 0,
        sellerNetPrice: 0,
      },
      datosBase: {
        sku: body.sku,
        weightKg: 0,
        volumetricWeightKg: 0,
        sellerNetPrice: 0,
        categoryId: body.categoryId,
      },
      tiposDeCambio: {
        tcAmco: 0,
        tcTlq: 0,
      },
      costosOperativos: {
        commissionMpPercentage: 0,
        envioMlAmount: 0,
        precioAmzAmount: 0,
        depositoUsaAmount: 0,
        costosAmcoAmount: 0,
        imptosAmcoAmount: 0,
      },
      emo: {
        ivaCatAranc: 0,
        sumaTasasYDer: 0,
      },
      costosCalculados: {
        utilidadAmount: 0,
        impuestosMeliAmount: 0,
        comisionMpAmount: 0,
      },
      resultados: {
        totalCosts: 0,
        operatingProfit: 0,
        operatingProfitPercent: '0.0%',
      },
      precio: {
        suggestedPrice: 0,
        discount: '0.00%',
      },
    };
  }
}
