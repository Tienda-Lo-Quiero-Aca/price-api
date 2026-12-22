import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UNRESOLVED_REASONS } from 'src/core/interactor/getProfitability/getProfitability.types';
import type { UnresolvedReason } from 'src/core/interactor/getProfitability/getProfitability.types';

class SalesChannelProfitabilityInputDto {
  @ApiProperty({ example: 'B0F47N62NN' })
  sku: string;

  @ApiProperty({ example: 731399 })
  salePrice: number;

  @ApiProperty({
    example: 'megatone',
    enum: ['megatone', 'fravega', 'oncity'],
  })
  salesChannel: string;
}

class SalesChannelProfitabilityPricesDto {
  @ApiProperty({ example: 731399 })
  salePrice: number;

  @ApiProperty({ example: 0 })
  meliContributionPercentage: number;

  @ApiProperty({ example: 0 })
  meliContributionAmount: number;

  @ApiProperty({ example: 731399 })
  sellerNetPrice: number;
}

class SalesChannelProfitabilityEconomicsDto {
  @ApiProperty({ example: 585091.07 })
  cost: number;

  @ApiProperty({ example: 146307.93 })
  profitAmount: number;

  @ApiProperty({
    example: 20.01,
    description:
      'Porcentaje disponible entre sellerNetPrice y cost. Coincide con precio.discount del detalle.',
  })
  profitabilityPercent: number;

  @ApiProperty({
    example: 25,
    description: 'Rentabilidad sobre costo. Formula: profitAmount / cost * 100.',
  })
  marginPercent: number;
}

class SalesChannelProfitabilityStatusDto {
  @ApiProperty({ example: true })
  profitable: boolean;

  @ApiProperty({ example: false })
  shouldPause: boolean;

  @ApiProperty({
    example: true,
    description:
      'false cuando price-api no pudo calcular la rentabilidad y devolvio ceros de relleno ' +
      '(SKU ausente en madre, categoria sin impuestos, comision de Meli no resuelta). ' +
      'Con resolved=false, profitable/shouldPause/economics NO son una medicion: son el default. ' +
      'Los consumidores no deberian tomar decisiones de precio con este flag en false.',
  })
  resolved: boolean;

  @ApiPropertyOptional({
    enum: UNRESOLVED_REASONS,
    isArray: true,
    example: ['category_taxes_not_found'],
    description:
      'Que dato falto para poder calcular. Solo viene cuando resolved es false.',
  })
  unresolvedReasons?: UnresolvedReason[];
}

export class GetProfitabilityBySalesChannelResponseDto {
  @ApiProperty({ type: SalesChannelProfitabilityInputDto })
  input: SalesChannelProfitabilityInputDto;

  @ApiProperty({ type: SalesChannelProfitabilityPricesDto })
  prices: SalesChannelProfitabilityPricesDto;

  @ApiProperty({ type: SalesChannelProfitabilityEconomicsDto })
  economics: SalesChannelProfitabilityEconomicsDto;

  @ApiProperty({ type: SalesChannelProfitabilityStatusDto })
  status: SalesChannelProfitabilityStatusDto;
}
