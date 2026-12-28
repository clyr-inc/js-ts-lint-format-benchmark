import { saveAuditLog } from './03-floating-promise';

export function runCrossFileAudit(): string {
  saveAuditLog('cross-file');
  return 'done';
}
