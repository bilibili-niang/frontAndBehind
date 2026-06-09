export type FileOpsErrorCode =
  | 'INVALID_PATH'
  | 'FILE_NOT_FOUND'
  | 'TARGET_CONFLICT'
  | 'RECYCLE_NOT_CONFIGURED'
  | 'PERMISSION_DENIED'
  | 'UNKNOWN';

export class FileOpsError extends Error {
  code: FileOpsErrorCode;
  cause?: unknown;

  constructor(code: FileOpsErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'FileOpsError';
    this.code = code;
    this.cause = cause;
  }
}

export function toFileOpsError(error: unknown): FileOpsError {
  if (error instanceof FileOpsError) return error;
  const message = error instanceof Error ? error.message : 'Unknown file operation error';
  if (/not found|不存在|ENOENT/i.test(message)) {
    return new FileOpsError('FILE_NOT_FOUND', message, error);
  }
  if (/permission|EACCES|EPERM|权限/i.test(message)) {
    return new FileOpsError('PERMISSION_DENIED', message, error);
  }
  return new FileOpsError('UNKNOWN', message, error);
}
