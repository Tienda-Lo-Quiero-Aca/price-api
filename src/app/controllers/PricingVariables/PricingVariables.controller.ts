import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetPricingVariablesInteractor } from '../../../core/interactor/getPricingVariables/getPricingVariables';
import type { PricingVariables } from '../../../core/interactor/getPricingVariables/getPricingVariables.types';
import { ApiKeyProtected } from '../../security/api-key-protected.decorator';

@ApiTags('pricing')
@Controller('internal/pricing')
export class PricingVariablesController {
  constructor(
    private readonly getPricingVariables: GetPricingVariablesInteractor,
  ) {}

  @Get('variables')
  @ApiKeyProtected()
  @ApiOperation({
    summary:
      'Devuelve las variables vigentes del calculo: dolar, comisiones, costos fijos e impuestos',
  })
  @ApiOkResponse({
    description:
      'Variables vigentes. Los campos *Percent estan en % (25 = 25 %)',
    schema: {
      example: {
        dolar: {
          mep: 1200,
          official: 1000,
          tcTlq: 1230,
          tcAmco: 1020,
          tlqSurchargePercent: 2.5,
          amcoSurchargePercent: 2,
          source: 'criptoya',
          updatedAt: '2026-12-22T15:00:00.000Z',
          expiresAt: '2026-12-23T03:00:00.000Z',
          stale: false,
        },
        pricing: {
          targetOperatingProfitPercent: 25,
          salesTaxesPercent: 2,
          utilityPercent: 0,
          salesChannelMaxDiscountPercent: 40,
        },
        salesChannelCommissionsPercent: {
          megatone: 18.15,
          fravega: 13.915,
          oncity: 15,
        },
        costs: {
          averageShippingArs: 11000,
          usaWarehouseUsd: 20,
          volumetricWeightMultiplier: 1.35,
        },
        courier: {
          fixedUsd: 3,
          usdPerVolumetricKg: 10.50775,
          productCostPercent: 1,
        },
        importDuties: {
          exemptionUsd: 400,
          freightUsdPerKg: 2.5,
          productCostSurchargePercent: 1,
        },
      },
    },
  })
  getVariables(): Promise<PricingVariables> {
    return this.getPricingVariables.execute();
  }
}
