"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthUser } from "@/shared/chat";
import { authApi } from "@/features/chat/api";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

export function useAuth() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => authApi.me(),
    staleTime: 60_000,
    retry: false,
  });

  const setUser = (user: AuthUser | null) => {
    queryClient.setQueryData(AUTH_QUERY_KEY, { user });
  };

  return {
    user: query.data?.user ?? null,
    isLoading: query.isPending,
    setUser,
    refetch: query.refetch,
  };
}
