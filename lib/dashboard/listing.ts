export type SearchParamsInput = Record<string, string | string[] | undefined>;

export function getSearchParam(searchParams: SearchParamsInput, key: string, fallback = '') {
  const value = searchParams[key];
  if (Array.isArray(value)) {
    return value[0] ?? fallback;
  }
  return value ?? fallback;
}

export function getPageParam(searchParams: SearchParamsInput, key = 'page') {
  const value = parseInt(getSearchParam(searchParams, key, '1'), 10);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export function buildQueryString(
  searchParams: SearchParamsInput,
  updates: Record<string, string | number | null | undefined>
) {
  const next = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        if (entry) next.append(key, entry);
      });
      return;
    }

    if (value) {
      next.set(key, value);
    }
  });

  Object.entries(updates).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      next.delete(key);
      return;
    }

    next.set(key, String(value));
  });

  const output = next.toString();
  return output ? `?${output}` : '';
}

export function getPagination(page: number, totalCount: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);

  return {
    page: safePage,
    pageSize,
    totalCount,
    totalPages,
    offset: (safePage - 1) * pageSize,
  };
}
