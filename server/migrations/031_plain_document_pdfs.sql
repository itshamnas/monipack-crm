-- Customer document PDFs (CR, VAT, photos) are made without the Monipack watermark.
-- PDFs made earlier (with the watermark) are re-made the next time they are opened.
ALTER TABLE customer_files ADD COLUMN IF NOT EXISTS pdf_plain BOOLEAN NOT NULL DEFAULT false;
