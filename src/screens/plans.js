// Conceptual membership tiers only. No billing is wired in this prototype.
export const PLANS = [
  { id: 'pass', name: 'Day Pass', price: 'Free', per: '', note: 'Drop in when you like', perks: ['Open gym, one set at a time', 'Six starter stations', 'Streak tracking'] },
  { id: 'monthly', name: 'Monthly', price: '$9', per: 'per month', note: 'The full club', perks: ['The complete weekly split', 'All twelve stations', 'Progressive overload engine', 'Strength analytics and PR board'] },
  { id: 'annual', name: 'Annual', price: '$79', per: 'per year', note: 'Two months on the house', perks: ['Everything in Monthly', 'Two months free', 'First access to new stations'] },
];
