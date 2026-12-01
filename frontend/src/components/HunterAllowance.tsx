export type ToolBudget = { limits: { monthly: number; daily: number; userDaily: number }; monthlyUsed: number; dailyUsed: number; userDailyUsed: number };
export const toolExhausted = (budget: ToolBudget | null) => !!budget && (budget.monthlyUsed >= budget.limits.monthly || budget.dailyUsed >= budget.limits.daily || budget.userDailyUsed >= budget.limits.userDaily);
export function ToolAllowance({ budget }: { budget: ToolBudget | null }) {
  return budget && <p className="my-3 text-xs leading-5 text-muted">App attempts this month: {budget.monthlyUsed}/{budget.limits.monthly}. App today: {budget.dailyUsed}/{budget.limits.daily}. Your attempts today: {budget.userDailyUsed}/{budget.limits.userDaily}. These limits are separate from Hunter's credit balance. Failed live attempts count; saved and cached reads do not.</p>;
}
