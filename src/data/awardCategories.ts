// Campaign award categories. Keys match the CHECK on campaign_votes.category.
export const AWARD_CATEGORIES = [
  { key: 'best_painted', label: 'Best Painted', subtitle: 'Visual Excellence' },
  { key: 'best_conversion', label: 'Best Conversion', subtitle: "Artisan's Merit" },
  { key: 'best_lore', label: 'Best Lore', subtitle: "Archivist's Seal" },
  { key: 'best_sportsmanship', label: 'Best Sportsmanship', subtitle: 'Command Temperament' },
] as const;

export type AwardCategoryKey = typeof AWARD_CATEGORIES[number]['key'];
