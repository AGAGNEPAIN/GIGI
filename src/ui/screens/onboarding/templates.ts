/**
 * Templates offered at the fixed-charges step. They carry a label and a category, never an
 * amount: the user always types the amounts. Labels are message keys (French texts live in messages.ts).
 */
export type CategoryId =
  | 'housing'
  | 'energy'
  | 'telecom'
  | 'insurance'
  | 'transport'
  | 'subscriptions'
  | 'taxes'
  | 'loans';

export interface Template {
  id: string;
  /** Message key of the label. */
  label: string;
  category: CategoryId;
}

export const CATEGORY_ORDER: CategoryId[] = [
  'housing',
  'energy',
  'telecom',
  'insurance',
  'transport',
  'subscriptions',
  'taxes',
  'loans',
];

export const categoryKey = (c: CategoryId): string => `onboarding.category.${c}`;

const tpl = (id: string, category: CategoryId): Template => ({
  id,
  label: `onboarding.template.${id}`,
  category,
});

export const FIXED_TEMPLATES: Template[] = [
  tpl('rent', 'housing'),
  tpl('condo', 'housing'),
  tpl('power', 'energy'),
  tpl('gas', 'energy'),
  tpl('water', 'energy'),
  tpl('internet', 'telecom'),
  tpl('mobile', 'telecom'),
  tpl('carInsurance', 'insurance'),
  tpl('homeInsurance', 'insurance'),
  tpl('healthInsurance', 'insurance'),
  tpl('publicTransport', 'transport'),
  tpl('parking', 'transport'),
  tpl('subscriptions', 'subscriptions'),
  tpl('gym', 'subscriptions'),
  tpl('incomeTax', 'taxes'),
  tpl('propertyTax', 'taxes'),
  tpl('mortgage', 'loans'),
  tpl('consumerLoan', 'loans'),
  tpl('carLoan', 'loans'),
];

/** Category given to a free item the user adds. */
export const OTHER_FIXED_CATEGORY = 'onboarding.category.other';
export const ANNUAL_CATEGORY = 'onboarding.category.annual';
