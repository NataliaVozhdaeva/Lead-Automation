import { mockChatApi } from './mockChatApi';
import { realChatApi } from './realChatApi';

const useMock = import.meta.env.VITE_API_MODE !== 'real';

export const chatApi = useMock ? mockChatApi : realChatApi;
