import type { ApiError } from '../api/client';

/** Extract a human-readable message from an unknown catch value. */
export function extractErrorMessage(err: unknown): string {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? (err as ApiError).status
      : undefined;
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as ApiError).message)
        : String(err);

  const isRateLimited =
    status === 429 || /rate.?limit|too many requests|429/i.test(raw);
  if (isRateLimited && !/[\u4e00-\u9fff]/.test(raw)) {
    return '当前同时访问或体验人数较多，触发限流保护，请稍等几秒后重试';
  }
  return raw;
}
