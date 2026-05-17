export function getFraudRiskColor(score: number | null | undefined): string {
  if (score == null) return "bg-gray-100 text-gray-800 border-gray-200";
  if (score <= 30) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score <= 60) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-red-50 text-red-700 border-red-200";
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-SA', {
    style: 'currency',
    currency: 'SAR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
