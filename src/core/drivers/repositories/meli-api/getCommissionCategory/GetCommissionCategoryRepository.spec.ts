import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { GetCommissionCategoryRepository } from './GetCommissionCategoryRepository';

describe('GetCommissionCategoryRepository', () => {
  afterEach(() => jest.restoreAllMocks());

  async function sentHeaders(config: Record<string, string>) {
    const get = jest
      .spyOn(axios, 'get')
      .mockResolvedValue({ data: { percentage: 14 } });
    const configService = {
      get: (name: string) => config[name],
    } as unknown as ConfigService;

    await new GetCommissionCategoryRepository(configService).getByProduct({
      mla: 'MLA1',
      price: 1000,
      categoryId: 'MLA31040',
      listingTypeId: 'gold_special',
    });

    return get.mock.calls[0][1]?.headers;
  }

  it('manda la clave en x-internal-api-key, el header que exige meli-api', async () => {
    expect(await sentHeaders({ MELI_API_KEY: 'clave' })).toEqual({
      accept: 'application/json',
      'x-internal-api-key': 'clave',
    });
  });

  it('respeta MELI_API_KEY_HEADER si esta definida', async () => {
    expect(
      await sentHeaders({
        MELI_API_KEY: 'clave',
        MELI_API_KEY_HEADER: 'x-otro',
      }),
    ).toEqual({ accept: 'application/json', 'x-otro': 'clave' });
  });
});
