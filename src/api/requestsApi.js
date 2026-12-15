import { mockRequestsApi } from './mockRequestsApi';
import { realRequestsApi } from './realRequestsApi';

const useMock = import.meta.env.VITE_API_MODE !== 'real';

export const requestsApi = useMock ? mockRequestsApi : realRequestsApi;
