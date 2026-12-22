import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  GetCommissionCategoryParams,
  IGetCommissionCategoryRepository,
} from 'src/core/adapters/meli-api/getCommissionCategory/IGetCommissionCategoryRepository';
import { MeliCommissionCategoryEntity } from 'src/core/entitis/meli-api/getCommissionCategory/MeliCommissionCategory';
import { DependencyError } from '../../../../errors/DependencyError';

type MeliCommissionApiResponse = {
  percentage?: number;
  percentage_fee?: number;
  fixed_fee?: number | null;
  fixed_fee_amount?: number | null;
  gross_amount?: number | null;
  sale_fee_amount?: number | null;
  sale_fee_details?: {
    financing_add_on_fee?: number;
    percentage_fee?: number;
    meli_percentage_fee?: number;
    fixed_fee?: number | null;
    gross_amount?: number | null;
  };
};

@Injectable()
export class GetCommissionCategoryRepository
  implements IGetCommissionCategoryRepository
{
  private static readonly REQUEST_TIMEOUT_MS = 10_000;

  constructor(private readonly configService: ConfigService) {}

  async getByProduct(
    params: GetCommissionCategoryParams,
  ): Promise<MeliCommissionCategoryEntity> {
    if (!params.mla?.trim()) {
      throw new BadRequestException('mla is required');
    }

    if (typeof params.price !== 'number' || params.price <= 0) {
      throw new BadRequestException('price must be a number greater than 0');
    }

    if (!params.categoryId?.trim()) {
      throw new BadRequestException('categoryId is required');
    }

    if (!params.listingTypeId?.trim()) {
      throw new BadRequestException('listingTypeId is required');
    }

    let response;

    try {
      response = await axios.get<MeliCommissionApiResponse>(
        `${this.getBaseUrl()}/meli/products/${params.mla}/commission`,
        {
          timeout: GetCommissionCategoryRepository.REQUEST_TIMEOUT_MS,
          headers: this.getHeaders(),
          params: {
            price: params.price,
            category_id: params.categoryId,
            listing_type_id: params.listingTypeId,
          },
        },
      );
    } catch (error) {
      throw DependencyError.fromAxios('meli-api', error);
    }

    return {
      percentage:
        response.data.sale_fee_details?.meli_percentage_fee ??
        response.data.sale_fee_details?.percentage_fee ??
        response.data.percentage ??
        response.data.percentage_fee ??
        0,
      fixedFee:
        response.data.fixed_fee ??
        response.data.fixed_fee_amount ??
        response.data.sale_fee_details?.fixed_fee ??
        null,
      grossAmount:
        response.data.gross_amount ??
        response.data.sale_fee_amount ??
        response.data.sale_fee_details?.gross_amount ??
        null,
      totalPercentage:
        response.data.sale_fee_details?.percentage_fee ??
        response.data.percentage_fee ??
        response.data.percentage ??
        null,
      financingAddOnFee:
        response.data.sale_fee_details?.financing_add_on_fee ?? null,
    };
  }

  private getBaseUrl(): string {
    return (
      this.configService.get<string>('MELI_API_BASE_URL') ??
      'https://api.meli.loquieroaca.com'
    );
  }

  private getHeaders(): Record<string, string> {
    const apiKey = this.configService.get<string>('MELI_API_KEY');
    const apiKeyHeader =
      this.configService.get<string>('MELI_API_KEY_HEADER') ??
      'x-internal-api-key';

    return {
      accept: 'application/json',
      ...(apiKey ? { [apiKeyHeader]: apiKey } : {}),
    };
  }
}
