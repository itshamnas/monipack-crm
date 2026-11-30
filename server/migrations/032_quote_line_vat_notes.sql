-- VAT per quotation line (NULL = the quotation's rate) and a free notes area on the quotation
ALTER TABLE quotation_items ADD COLUMN IF NOT EXISTS vat_rate NUMERIC(5,2);
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS notes TEXT;
