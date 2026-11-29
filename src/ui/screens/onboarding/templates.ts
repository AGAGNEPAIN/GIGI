/**
 * Templates offered at the fixed-charges and variable-spending steps. They carry a label and a category, never an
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

/** Variable envelopes: a label and the category shown in the budget. */
export interface VariableTemplate {
  id: string;
  label: string;
  /** Message key of the category label. */
  category: string;
}

const vtpl = (id: string, category: string): VariableTemplate => ({
  id,
  label: `onboarding.variableTemplate.${id}`,
  category: `onboarding.variableCategory.${category}`,
});

export const VARIABLE_TEMPLATES: VariableTemplate[] = [
  vtpl('groceries', 'groceries'),
  vtpl('fuel', 'transport'),
  vtpl('leisure', 'leisure'),
  vtpl('restaurants', 'leisure'),
];

/** Category given to a free item the user adds. */
export const OTHER_FIXED_CATEGORY = 'onboarding.category.other';
export const OTHER_VARIABLE_CATEGORY = 'onboarding.variableCategory.other';
export const ANNUAL_CATEGORY = 'onboarding.category.annual';
