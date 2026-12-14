import type { FieldError } from '../errors/index.js';

/**
 * Every successful response uses this envelope, so clients can rely on one
 * shape regardless of the endpoint.
 */
export interface ApiSuccessResponse<T = undefined> {
  success: true;
  statusCode: number;
  message: string;
  data?: T;
}

/** Cursor-free page metadata returned alongside list payloads. */
export interface Pagination {
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  itemsPerPage?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
}

/** Success envelope for endpoints that return a page of items. */
export interface ApiPaginatedResponse<T> extends ApiSuccessResponse<T> {
  pagination: Pagination;
}

/**
 * Every failed response uses this envelope. `errors` is present only for
 * validation failures; `stack` is present only outside production.
 */
export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  errors?: FieldError[];
  stack?: string;
}
