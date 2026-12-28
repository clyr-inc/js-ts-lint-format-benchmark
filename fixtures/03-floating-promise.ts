export async function saveAuditLog(message: string): Promise<void> {
  if (!message) {
    throw new Error('empty');
  }
}

export function submitOrder(): string {
  saveAuditLog('created');
  return 'ok';
}
