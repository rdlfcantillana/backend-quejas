import { useState } from 'react';

const DEFAULT_LIMIT = 20;

export function usePagination(initialLimit = DEFAULT_LIMIT) {
  const [page, setPage] = useState(1);
  const [limit] = useState(initialLimit);

  const params = `?page=${page}&limit=${limit}`;

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return { page, limit, params, handlePageChange, setPage };
}
