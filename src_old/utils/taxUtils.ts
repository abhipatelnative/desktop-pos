export interface GstRule {
  min_price?: number;
  min?: number;
  max_price?: number | null;
  max?: number | null;
  tax_percentage?: number;
  percentage?: number;
}

export interface TaxResolutionResult {
  taxPercentage: number;
  source: 'master' | 'company' | 'none';
  warning?: string;
}

/**
 * Resolves the GST percentage based on a tiered priority:
 * 1. Master Property Specific Rules
 * 2. Company Global Tax Slabs
 * 3. Warning (No slab found)
 */
export const resolveTaxPercentage = (
  price: number,
  masterRules?: GstRule[] | string,
  companySlabs?: GstRule[] | string
): TaxResolutionResult => {
  // Parse rules if they are strings (JSON from DB)
  const parsedMasterRules: GstRule[] = typeof masterRules === 'string' 
    ? JSON.parse(masterRules) 
    : (masterRules || []);
    
  const parsedCompanySlabs: GstRule[] = typeof companySlabs === 'string'
    ? JSON.parse(companySlabs)
    : (companySlabs || []);

  // Priority 1: Master Property Rules
  if (parsedMasterRules.length > 0) {
    const rule = parsedMasterRules.find(r => {
      const min = r.min_price ?? r.min ?? 0;
      const max = r.max_price ?? r.max ?? Infinity;
      return price >= min && price <= max;
    });
    // @ts-ignore
    if (rule) return { taxPercentage: rule.tax_percentage ?? rule.percentage ?? 0, source: 'master' };
  }

  // Priority 2: Company Settings Slabs
  if (parsedCompanySlabs.length > 0) {
    const slab = parsedCompanySlabs.find(s => {
      const min = s.min_price ?? s.min ?? 0;
      const max = s.max_price ?? s.max ?? Infinity;
      return price >= min && price <= max;
    });
    // @ts-ignore
    if (slab) return { taxPercentage: slab.tax_percentage ?? slab.percentage ?? 0, source: 'company' };
  }

  // Missing Configuration
  return { 
    taxPercentage: 0, 
    source: 'none', 
    warning: "Set proper GST slab" 
  };
};
