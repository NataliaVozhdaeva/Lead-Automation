import { mockAuthApi, seedMockPartners } from './mockAuthApi';
import { realAuthApi } from './realAuthApi';
import { migrateProvidersToPartners } from './migratePartners';

const useMock = import.meta.env.VITE_API_MODE !== 'real';

if (useMock) {
  migrateProvidersToPartners();
  seedMockPartners();
}

export const authApi = useMock ? mockAuthApi : realAuthApi;
