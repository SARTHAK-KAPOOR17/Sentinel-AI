import { keepPreviousData, QueryCache, QueryClient, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { createContext, use } from 'react';
import * as api from './api.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
export const ALERTS_PER_PAGE = 50;

// An answer of "401" means that the session has ended. The pages then notice that
// nobody is signed in, and show the sign-in form.
const noticeEndOfSession = (error) => {
  if (error.status === 401) queryClient.setQueryData(['user'], null);
};
const isWorthRetrying = (count, error) => count < 2 && (error.status === 0 || error.status >= 500);

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: noticeEndOfSession }),
  defaultOptions: { queries: { retry: isWorthRetrying } }
});

async function loadUser() {
  const user = await api.getUser();
  const before = queryClient.getQueryData(['user']);
  // Someone else has signed in, in another tab. Start over, so that nothing gets mixed up.
  if (before && user && user.id !== before.id) window.location.reload();
  return user;
}

// Asking now and then also keeps the session alive while a page stays open.
export const useUser = () => useQuery({ queryKey: ['user'], queryFn: loadUser, staleTime: MINUTE, refetchInterval: 60 * MINUTE });
const useOptionsQuery = () => useQuery({ queryKey: ['options'], queryFn: api.getOptions, staleTime: Infinity });
export const useOptions = () => useOptionsQuery().data ?? {};
export const useIsLoadingOptions = () => useOptionsQuery().isPending;
export const useDemo = () => useQuery({ queryKey: ['demo'], queryFn: api.getDemo, refetchInterval: 10 * SECOND });

// The user of the pages that need an account. They get it from the check that lets them
// in, so that none of them is ever drawn without a user, not even as a session ends.
export const UserContext = createContext(null);
export const useSignedInUser = () => use(UserContext);

// Whether live updates arrive. Without them, the pages ask again and again.
export const LiveContext = createContext(true);
export function useServers() {
  const isLive = use(LiveContext);
  return useQuery({ queryKey: ['servers'], queryFn: api.getServers, refetchInterval: isLive ? false : 15 * SECOND });
}

export const useActivity = () => useQuery({ queryKey: ['activity'], queryFn: api.getActivity, refetchInterval: MINUTE }).data;

// Each new reading is added to the live charts as it arrives (see live.js), so they
// ask only now and then, for readings that came late.
const REFRESH = { live: MINUTE, '1h': 20 * SECOND };
export function useHistory(id, range) {
  const isLive = use(LiveContext);
  return useQuery({
    queryKey: ['history', id, range],
    queryFn: () => api.getHistory(id, range),
    refetchInterval: range === 'live' && !isLive ? 15 * SECOND : (REFRESH[range] ?? 2 * MINUTE),
    // While another range loads, the charts keep showing the last one.
    placeholderData: keepPreviousData
  });
}

// The past stays as it was. Only a period that is not over yet can still change.
export const useReplay = (from, isOver) =>
  useQuery({ queryKey: ['replay', from], queryFn: () => api.getReplay(from), enabled: from !== null, staleTime: isOver ? Infinity : 0, refetchInterval: isOver ? false : MINUTE, placeholderData: keepPreviousData });

export const useAlerts = (filter) =>
  useInfiniteQuery({
    queryKey: ['alerts', filter],
    queryFn: ({ pageParam: before }) => api.getAlerts({ ...filter, before }),
    initialPageParam: undefined,
    getNextPageParam: (page) => (page.length < ALERTS_PER_PAGE ? undefined : page.at(-1).id)
  });

// For forms and buttons: runs a request once, and knows whether it is still running
// or has failed.
export const useAction = (mutationFn, onSuccess) => useMutation({ mutationFn, onSuccess, onError: noticeEndOfSession });

export function setUser(user) {
  // Nothing of the last user may appear for the next one.
  if (user?.id !== queryClient.getQueryData(['user'])?.id) queryClient.removeQueries({ type: 'inactive' });
  queryClient.setQueryData(['user'], user);
}

// Loads the start page anew, so that nothing of the user stays in memory.
export const leave = (notice) => window.location.assign(notice ? `/login?notice=${notice}` : '/');
export const signOut = async () => {
  await api.signOut();
  leave();
};

export const reloadServers = () =>
  Promise.all([queryClient.invalidateQueries({ queryKey: ['servers'] }), queryClient.invalidateQueries({ queryKey: ['activity'] })]);
