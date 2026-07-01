import { useQuery } from '@tanstack/react-query';
import { getDoctors, getSpecializations } from '../services/api';

/** Cached list of approved doctors, optionally filtered by specialization. */
export function useDoctors(specialization) {
  return useQuery({
    queryKey: ['doctors', specialization || 'all'],
    queryFn: async () => (await getDoctors(specialization || undefined)).data,
  });
}

/** Cached list of distinct specializations. */
export function useSpecializations() {
  return useQuery({
    queryKey: ['specializations'],
    queryFn: async () => (await getSpecializations()).data,
  });
}
