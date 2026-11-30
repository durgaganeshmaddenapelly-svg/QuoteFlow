
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import Decimal from 'decimal.js';
import { MASTER_TEMPLATE, CONTINUATION_TEMPLATE } from './template-fields.js';

type QuoteItem = {
  sku?: string;
  description: string;
  qty: string | number;
  unit?: string;
  price: string | number;
  gst: string | number;
  discount?: string | number;
  amount?: string | number;
};

type QuotePayload = {
  fields?: Record<string, unknown>;
  customer?: Record<string, any>;
  quote?: Record<string, any>;
  items?: QuoteItem[];
  totals?: Record<string, any>;
  terms?: string;
  inclusive?: boolean;
  interState?: boolean;
};

const BLUE = rgb(0.17, 0.36, 0.68);
const DARK = rgb(0.12, 0.16, 0.23);
const GREY = rgb(0.38, 0.42, 0.48);
const WHITE = rgb(1, 1, 1);
const LINE = rgb(0.72, 0.78, 0.86);

const money = (v: any) =>
  `Rs. ${new Decimal(v ?? 0).toFixed(2)}`;

const n = (v: any) => new Decimal(v ?? 0);

// Normalize stored phone values before printing. Accepts either a 10-digit
// Indian number or an existing +91-prefixed number and prints +91 only once.
function normalizeIndianPhone(value: unknown): string {
  let digits = String(value ?? '').replace(/\\D/g, '');
  if (!digits) return '';
  while (digits.startsWith('91') && digits.length > 10) {
    digits = digits.slice(2);
  }
  digits = digits.slice(-10);
  return digits ? `+91${digits}` : '';
}

function safeText(value: unknown): string {
  return String(value ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/₹/g, 'Rs.')
    .replace(/\u00a0/g, ' ');
}

function drawText(
  page: PDFPage,
  value: unknown,
  x: number,
  y: number,
  font: PDFFont,
  size = 8,
  color = DARK,
  maxWidth?: number
) {
  const text = safeText(value);
  if (!text) return;

  page.drawText(text, {
    x,
    y,
    font,
    size,
    color,
    maxWidth,
    wordBreaks: [' ', '-'],
  });
}

function wrap(
  font: PDFFont,
  value: unknown,
  size: number,
  width: number
): string[] {
  const text = safeText(value);
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;

    if (font.widthOfTextAtSize(candidate, size) <= width) {
      line = candidate;
    } else {
      if (line) lines.push(line);

      if (font.widthOfTextAtSize(word, size) > width) {
        let part = '';
        for (const char of word) {
          if (
            font.widthOfTextAtSize(part + char, size) > width &&
            part
          ) {
            lines.push(part);
            part = char;
          } else {
            part += char;
          }
        }
        line = part;
      } else {
        line = word;
      }
    }
  }

  if (line) lines.push(line);
  return lines;
}

function wordsUnderThousand(value: number): string {
  const ones = [
    'zero', 'one', 'two', 'three', 'four', 'five',
    'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen',
    'fifteen', 'sixteen', 'seventeen', 'eighteen',
    'nineteen',
  ];

  const tens = [
    '', '', 'twenty', 'thirty', 'forty',
    'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
  ];

  let result = '';

  if (value >= 100) {
    result += `${ones[Math.floor(value / 100)]} hundred`;
    value %= 100;
    if (value) result += ' ';
  }

  if (value >= 20) {
    result += tens[Math.floor(value / 10)];
    if (value % 10) result += ` ${ones[value % 10]}`;
  } else if (value > 0) {
    result += ones[value];
  }

  return result;
}

function amountWords(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  const paise = Math.round(
    (Math.abs(amount) - Math.floor(Math.abs(amount))) * 100
  );

  if (rounded === 0 && paise === 0) {
    return 'Zero rupees only';
  }

  let remaining = Math.floor(Math.abs(amount));
  const units: [number, string][] = [
    [10000000, 'crore'],
    [100000, 'lakh'],
    [1000, 'thousand'],
    [1, ''],
  ];

  let result = '';

  for (const [value, label] of units) {
    if (remaining >= value) {
      const quantity = Math.floor(remaining / value);

      result +=
        (result ? ' ' : '') +
        wordsUnderThousand(quantity) +
        (label ? ` ${label}` : '');

      remaining %= value;
    }
  }

  result = `${amount < 0 ? 'Minus ' : ''}${result} rupees`;

  if (paise > 0) {
    result += ` and ${wordsUnderThousand(paise)} paise`;
  }

  return `${result} only`;
}

function getField(
  payload: QuotePayload,
  key: string,
  fallback = ''
): string {
  return safeText(payload.fields?.[key] ?? fallback);
}

const TABLE_LEFT = 35;
const TABLE_RIGHT = 545;
// Nine boundaries for eight columns. The final Amount column now has
// a real width instead of being drawn at the right border.
const TABLE_COLUMNS = [35, 62, 112, 340, 375, 410, 465, 500, 545];
const ROW_GAP = 0;
const MIN_ROW_HEIGHT = 19;

function drawTableHeader(
  page: PDFPage,
  top: number,
  font: PDFFont
) {
  const columns = TABLE_COLUMNS;
  const headerHeight = 21;

  page.drawRectangle({
    x: TABLE_LEFT,
    y: top - headerHeight,
    width: TABLE_RIGHT - TABLE_LEFT,
    height: headerHeight,
    color: BLUE,
  });

  const labels = [
    'S.No', 'SKU', 'Product / Service Description', 'Qty',
    'Unit', 'Unit Price', 'GST %', 'Amount',
  ];

  labels.forEach((label, index) => {
    const left = columns[index];
    const width = columns[index + 1] - left;
    const textWidth = font.widthOfTextAtSize(label, 5.8);
    const x = index === 2
      ? left + 4
      : left + Math.max(2, (width - textWidth) / 2);
    drawText(page, label, x, top - 14, font, 5.8, WHITE, width - 4);
  });

  return columns;
}

function calculateItemAmount(item: QuoteItem, inclusive: boolean) {
  const qty = n(item.qty);
  const price = n(item.price);
  const discount = n(item.discount);
  const gst = n(item.gst);

  const gross = qty.mul(price);
  const discounted = gross.mul(
    new Decimal(1).minus(discount.div(100))
  );

  if (item.amount !== undefined) {
    return n(item.amount);
  }

  if (inclusive) {
    return discounted;
  }

  return discounted.mul(
    new Decimal(1).plus(gst.div(100))
  );
}

function rowHeightFor(item: QuoteItem, font: PDFFont, columns: number[]) {
  const descriptionLines = wrap(
    font,
    item.description,
    6.6,
    columns[3] - columns[2] - 10
  );
  return Math.max(MIN_ROW_HEIGHT, Math.min(48, descriptionLines.length * 8 + 8));
}

function canFitRows(
  items: QuoteItem[], startIndex: number, top: number,
  bottom: number, font: PDFFont, columns: number[]
) {
  let y = top - 21;
  for (let index = startIndex; index < items.length; index++) {
    y -= rowHeightFor(items[index], font, columns) + ROW_GAP;
    if (y < bottom) return false;
  }
  return true;
}

function drawRows(
  page: PDFPage,
  items: QuoteItem[],
  startIndex: number,
  top: number,
  bottom: number,
  font: PDFFont,
  bold: PDFFont,
  columns: number[]
) {
  let y = top - 21;
  let drawn = 0;
  const rowBoundaries = [y];
  const rowRecords: Array<{ item: QuoteItem; y: number; height: number; index: number }> = [];

  while (startIndex + drawn < items.length) {
    const item = items[startIndex + drawn];
    const descriptionLines = wrap(
      font,
      item.description,
      6.6,
      columns[3] - columns[2] - 10
    );
    const height = rowHeightFor(item, font, columns);
    if (y - height < bottom) break;

    // Paint each row white first. Grid lines are drawn once after all rows,
    // avoiding doubled borders where adjacent rows meet.
    page.drawRectangle({
      x: TABLE_LEFT,
      y: y - height,
      width: TABLE_RIGHT - TABLE_LEFT,
      height,
      color: WHITE,
      borderWidth: 0,
    });

    rowRecords.push({ item, y, height, index: startIndex + drawn + 1 });
    y -= height;
    rowBoundaries.push(y);
    drawn++;
  }

  // Draw vertical grid lines once for the complete table body.
  if (drawn > 0) {
    for (const boundary of columns) {
      page.drawLine({
        start: { x: boundary, y: rowBoundaries[0] },
        end: { x: boundary, y: rowBoundaries[rowBoundaries.length - 1] },
        thickness: 0.45,
        color: LINE,
      });
    }

    // Draw each horizontal separator once (including top and bottom edges).
    for (const boundaryY of rowBoundaries) {
      page.drawLine({
        start: { x: TABLE_LEFT, y: boundaryY },
        end: { x: TABLE_RIGHT, y: boundaryY },
        thickness: 0.45,
        color: LINE,
      });
    }
  }

  for (const record of rowRecords) {
    const { item, y: rowTop, height, index } = record;
    const descriptionLines = wrap(
      font,
      item.description,
      6.6,
      columns[3] - columns[2] - 10
    );
    const values = [
      String(index),
      item.sku ?? '',
      item.description,
      String(item.qty ?? ''),
      item.unit ?? 'Nos',
      money(item.price),
      `${n(item.gst).toString()}%`,
      money(calculateItemAmount(item, false)),
    ];

    values.forEach((value, col) => {
      const left = columns[col];
      const width = columns[col + 1] - left;
      const size = col === 2 ? 6.6 : 5.7;

      if (col === 2) {
        descriptionLines.slice(0, 5).forEach((line, lineIndex) => {
          drawText(page, line, left + 4, rowTop - 12 - lineIndex * 8, font, size, DARK, width - 8);
        });
        return;
      }

      const activeFont = col === 0 ? bold : font;
      const textWidth = activeFont.widthOfTextAtSize(safeText(value), size);
      let finalSize = size;
      if (textWidth > width - 6) {
        finalSize = Math.max(4.5, size * (width - 6) / textWidth);
      }
      const adjustedWidth = activeFont.widthOfTextAtSize(safeText(value), finalSize);
      let x = left + 3;
      if ([0, 3, 4, 6].includes(col)) {
        x = left + Math.max(2, (width - adjustedWidth) / 2);
      } else if ([5, 7].includes(col)) {
        x = left + Math.max(2, width - adjustedWidth - 4);
      }

      drawText(page, value, x, rowTop - Math.max(12, (height + finalSize) / 2), activeFont, finalSize, DARK, width - 5);
    });
  }

  return { nextY: y, drawn };
}

function calculateTotals(
  items: QuoteItem[],
  payload: QuotePayload
) {
  const inclusive = Boolean(payload.inclusive);

  let subtotal = new Decimal(0);
  let discount = new Decimal(0);
  let taxable = new Decimal(0);
  let tax = new Decimal(0);

  for (const item of items) {
    const gross = n(item.qty).mul(item.price);
    const itemDiscount = gross.mul(
      n(item.discount).div(100)
    );

    const discounted = gross.minus(itemDiscount);
    const rate = n(item.gst);

    subtotal = subtotal.plus(gross);
    discount = discount.plus(itemDiscount);

    if (inclusive) {
      const base = discounted.div(
        new Decimal(1).plus(rate.div(100))
      );

      taxable = taxable.plus(base);
      tax = tax.plus(discounted.minus(base));
    } else {
      taxable = taxable.plus(discounted);
      tax = tax.plus(discounted.mul(rate).div(100));
    }
  }

  const supplied = payload.totals ?? {};

  const finalSubtotal = n(supplied.subtotal ?? subtotal);
  const finalDiscount = n(supplied.discount ?? discount);
  const finalTaxable = n(supplied.taxable ?? taxable);
  const finalTax = n(supplied.tax ?? tax);

  const grand = n(
    supplied.grand ?? finalTaxable.plus(finalTax)
  );

  return {
    subtotal: finalSubtotal,
    discount: finalDiscount,
    taxable: finalTaxable,
    tax: finalTax,
    grand,
    words: safeText(
      supplied.amountInWords ??
      amountWords(grand.toNumber())
    ),
  };
}

function drawSummary(
  page: PDFPage,
  y: number,
  totals: ReturnType<typeof calculateTotals>,
  font: PDFFont,
  bold: PDFFont,
  terms: string
) {
  const x = 358;
  const width = 187;
  const height = 86;

  page.drawRectangle({
    x,
    y: y - height,
    width,
    height,
    color: WHITE,
    borderColor: LINE,
    borderWidth: 0.7,
  });

  const rows = [
    ['Subtotal', money(totals.subtotal)],
    ['Discount', money(totals.discount)],
    ['Taxable Amount', money(totals.taxable)],
    ['GST / IGST', money(totals.tax)],
    ['Grand Total', money(totals.grand)],
  ];

  let rowY = y - 13;
  rows.forEach(([label, value], index) => {
    drawText(page, label, x + 8, rowY, index === 4 ? bold : font, 7.2);
    const valueWidth = bold.widthOfTextAtSize(value, 7.0);
    drawText(page, value, x + width - valueWidth - 8, rowY, bold, 7.0, DARK, valueWidth + 1);
    rowY -= 15;
  });

  // Amount in words is deliberately larger and bold for clear visibility.
  drawText(page, 'AMOUNT IN WORDS', 37, y - 13, bold, 8.4, BLUE);
  const wordLines = wrap(bold, totals.words, 8.2, 300);
  wordLines.slice(0, 3).forEach((line, index) => {
    drawText(page, line, 37, y - 29 - index * 11, bold, 8.2, DARK, 300);
  });

  const normalizedTerms = safeText(terms).trim();
  const termParagraphs = (normalizedTerms || [
    'Items once purchased can only be returned or exchanged if proven defective.',
    'Payment Terms: Payment is final and cannot be returned.',
    'Warranty: As per specified on the product purchased.',
  ].join('\n')).split(/\r?\n/).map(line => line.trim()).filter(Boolean);

  // Keep the terms close to the summary and preserve each supplied paragraph.
  const wordsBlockHeight = 31 + Math.max(0, Math.min(2, wordLines.length - 1)) * 11;
  const termsY = Math.min(y - 101, y - wordsBlockHeight - 15);
  drawText(page, 'TERMS & CONDITIONS', 37, termsY, bold, 8.0, BLUE);

  let paragraphY = termsY - 14;
  for (const paragraph of termParagraphs) {
    const lines = wrap(font, paragraph, 7.4, 500);
    for (const line of lines) {
      drawText(page, line, 37, paragraphY, font, 7.4, DARK, 500);
      paragraphY -= 10;
    }
  }

  const closingY = paragraphY - 8;
  drawText(page, 'Regards,', 37, closingY, bold, 7.4);
  drawText(page, 'Durga Ganesh | Chief of sales', 37, closingY - 12, font, 7.4);
  drawText(page, 'Tejaswini Electronics lmt.', 37, closingY - 24, font, 7.4);
}

function drawContinuationPage(
  page: PDFPage,
  quoteRef: string,
  pageNo: number,
  font: PDFFont,
  bold: PDFFont
) {
  drawText(
    page,
    `Quotation Ref: ${quoteRef} | Continued`,
    36,
    720,
    bold,
    8,
    BLUE
  );

  drawText(
    page,
    `Page ${pageNo}`,
    510,
    720,
    font,
    7,
    GREY
  );

  return drawTableHeader(page, 690, font);
}

export async function createQuotationPdf(
  payload: QuotePayload
) {
  const root = process.cwd();

  const masterPath = path.resolve(root, MASTER_TEMPLATE);
  const continuationPath = path.resolve(
    root,
    CONTINUATION_TEMPLATE
  );

  const [mainBytes, continuationBytes] = await Promise.all([
    fs.readFile(masterPath),
    fs.readFile(continuationPath),
  ]);

  const mainTemplate = await PDFDocument.load(mainBytes);
  const continuationTemplate = await PDFDocument.load(
    continuationBytes
  );

  const pdf = await PDFDocument.create();

  const [mainPage] = await pdf.copyPages(mainTemplate, [0]);
  pdf.addPage(mainPage);

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(
    StandardFonts.HelveticaBold
  );

  const fields = payload.fields ?? {};
  const customer = payload.customer ?? {};
  const quote = payload.quote ?? {};

  const quoteRef = getField(
    payload,
    'quotation_ref',
    quote.ref ?? ''
  );

  const date = getField(
    payload,
    'quotation_date',
    quote.date ?? ''
  );

  const validUntil = getField(
    payload,
    'valid_until',
    quote.valid ?? ''
  );

  // Fill existing quotation fields.
  drawText(mainPage, quoteRef, 105, 688, font, 8);
  drawText(mainPage, date, 500, 688, font, 7.5, DARK, 55);
  drawText(mainPage, validUntil, 92, 672, font, 8);

  drawText(
    mainPage,
    customer.name ?? fields.customer_name,
    100,
    628,
    font,
    8,
    DARK,
    190
  );

  drawText(
    mainPage,
    normalizeIndianPhone(customer.phone ?? fields.customer_phone),
    375,
    618,
    font,
    8,
    DARK,
    120
  );

  drawText(
    mainPage,
    customer.address ?? fields.customer_address,
    88,
    612,
    font,
    7,
    DARK,
    220
  );

  drawText(
    mainPage,
    customer.gstin ?? fields.customer_gstin,
    375,
    603,
    font,
    8,
    DARK,
    120
  );

  drawText(
    mainPage,
    customer.state ?? fields.customer_state,
    145,
    600,
    font,
    8,
    DARK,
    170
  );

  // The acknowledgement is permanent and appears before the table.
  // It is already printed on the supplied main template.

  const acknowledgement =
    "Dear Sir,\n\n" +
    "We inform that these are the following list of items you've purchased. " +
    "All the details and pricing are given below in the table. " +
    "Please read the quotation thoroughly to avoid further confusion.\n\n" +
    "Note: This is a computer generated quotation and valid.";

  // The main template already contains the acknowledgement.
  // Do not draw it a second time.

  const items = (payload.items ?? []).filter(
    item => safeText(item.description).trim()
  );

  const totals = calculateTotals(items, payload);

  const terms =
    (typeof payload.terms === 'string' && payload.terms.trim()) ||
    "Items once purchased can only be returned or exchanged if proven defective.\n" +
    "Payment Terms: Payment is final and cannot be returned.\n" +
    "Warranty: As per specified on the product purchased.";

  // Clear the old totals and closing section only.
  // The header, customer panel, acknowledgement, table heading,
  // footer and product images remain untouched.
  mainPage.drawRectangle({
    x: 30,
    y: 90,
    width: 552,
    height: 370,
    color: WHITE,
  });

  // The original table heading is at approximately y=481.
  // Draw only the selected product rows underneath it.
  const mainColumns = TABLE_COLUMNS;

  const firstPageTop = 481;
  const fullPageBottom = 180;
  const finalPageBottom = 385;

  // If every item fits while reserving room for totals and closing,
  // keep the entire quotation on page 1. Otherwise use the full body area.
  const firstPageCanFinish = canFitRows(
    items, 0, firstPageTop, finalPageBottom, font, mainColumns
  );
  const firstPageRows = drawRows(
    mainPage,
    items,
    0,
    firstPageTop,
    firstPageCanFinish ? finalPageBottom : fullPageBottom,
    font,
    bold,
    mainColumns
  );

  let nextItem = firstPageRows.drawn;

  if (nextItem === items.length) {
    drawSummary(mainPage, firstPageRows.nextY - 10, totals, font, bold, terms);
  } else {
    let pageNo = 2;

    while (nextItem < items.length) {
      const [continuationPage] = await pdf.copyPages(continuationTemplate, [0]);
      pdf.addPage(continuationPage);

      // Remove any pre-printed sample rows/closing text from the continuation template.
      continuationPage.drawRectangle({
        x: 30, y: 90, width: 552, height: 580, color: WHITE,
      });
      const columns = drawContinuationPage(
        continuationPage, quoteRef, pageNo, font, bold
      );

      // Reserve the lower portion for totals only when all remaining rows
      // can fit on this page. Otherwise fill the page and continue again.
      const canFinishHere = canFitRows(
        items, nextItem, 690, finalPageBottom, font, columns
      );
      const result = drawRows(
        continuationPage,
        items,
        nextItem,
        690,
        canFinishHere ? finalPageBottom : fullPageBottom,
        font,
        bold,
        columns
      );

      if (result.drawn === 0) {
        throw new Error(
          'An item row could not fit on the continuation page. Please shorten the product description.'
        );
      }

      nextItem += result.drawn;

      if (nextItem === items.length) {
        drawSummary(continuationPage, result.nextY - 10, totals, font, bold, terms);
      }

      pageNo++;
    }
  }

  return await pdf.save();
}
