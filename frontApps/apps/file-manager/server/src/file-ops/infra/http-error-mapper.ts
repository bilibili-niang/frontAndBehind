import { toFileOpsError } from '../domain/file-ops.errors';

export function toClientError(error: unknown): { status: number; message: string; code?: string } {
  const normalized = toFileOpsError(error);
  if (normalized.code === 'FILE_NOT_FOUND') return { status: 404, message: normalized.message, code: normalized.code };
  if (normalized.code === 'RECYCLE_NOT_CONFIGURED') return { status: 400, message: normalized.message, code: normalized.code };
  if (normalized.code === 'INVALID_PATH') return { status: 400, message: normalized.message, code: normalized.code };
  if (normalized.code === 'TARGET_CONFLICT') return { status: 409, message: normalized.message, code: normalized.code };
  if (normalized.code === 'PERMISSION_DENIED') return { status: 403, message: normalized.message, code: normalized.code };
  return { status: 500, message: normalized.message, code: normalized.code };
}
