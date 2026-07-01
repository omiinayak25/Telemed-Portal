import { QueryClient } from '@tanstack/react-query';

/**
 * Shared TanStack Query client. Sensible defaults for a dashboard app:
 * cache server state for 30s and don't refetch aggressively on window focus.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
