async function checkCreditLimit(amount: number): Promise<boolean> {
  return amount < 10000;
}

export function canApproveOrder(amount: number): boolean {
  if (checkCreditLimit(amount)) {
    return true;
  }
  return false;
}
