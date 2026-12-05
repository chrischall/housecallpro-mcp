/**
 * Projection of the raw estimate envelope into something an agent can read.
 *
 * The upstream response is ~4.8 KB of JSON:API-flavoured nesting, most of it
 * presentation flags (`show_service_quantity`, `layout`, `feature_flags`). This
 * keeps the fields that decide something and drops the rest — the whole document
 * stays reachable through `housecallpro_get_estimate` with `view: 'raw'`.
 *
 * Every accessor tolerates a missing wrapper. This is an undocumented API and
 * it will drift; a summary that degrades beats one that throws.
 */
import {
  asArray,
  asBoolean,
  asNumber,
  asRecord,
  asString,
  isRecord,
  projectOrRaw,
  type View,
} from '@chrischall/mcp-utils';
import type { EstimateResponse, InvoiceResponse } from './client.js';

const LABEL = 'housecallpro-mcp';

/**
 * The rungs the document reads honour — the fleet's `view` vocabulary
 * (`@chrischall/mcp-utils` `src/response/view.ts`; `chrischall/workflows`
 * `docs/fleet-conventions.md`, "Response shape").
 *
 * `compact` is `summarizeEstimate` / `summarizeInvoice`; `raw` is the upstream
 * document, unprojected.
 *
 * There is deliberately **no `full`**. The fields this server understands are
 * exactly the ones the summary names — there is no wider set it could return
 * "nothing dropped" — so `full` would be `compact` under a second name, and
 * everything past it is the upstream document, which is `raw`. A schema must
 * never advertise a rung that silently aliases another.
 */
export const HCP_VIEWS = ['compact', 'raw'] as const;

export interface EstimateLineItem {
  name?: string;
  description?: string;
  quantity?: number;
  kind?: string;
  /** Verbatim from the API: integer cents. */
  unit_price_cents?: number;
  amount_cents?: number;
  /** Derived, so an agent never has to divide — and never forgets to. */
  unit_price_usd?: number;
  amount_usd?: number;
}

export interface EstimateOptionSummary {
  id?: string;
  name?: string;
  option_number?: string;
  option_date?: string;
  status?: string;
  approval_date?: string | null;
  /** Verbatim from the API: integer cents. */
  subtotal_cents?: number;
  total_amount_cents?: number;
  /** Derived dollars. */
  subtotal_usd?: number;
  total_amount_usd?: number;
  /** `rate` is a fraction (0.0825 = 8.25%), NOT cents — never scaled. */
  tax?: { name?: string; rate?: number; amount_cents?: number; amount_usd?: number };
  line_items: EstimateLineItem[];
}

export interface EstimateSummary {
  estimate_number?: string;
  estimate_uuid?: string;
  organization_id?: string;
  customer_approval_mode?: string;
  customer_name?: string;
  customer_email?: string;
  estimate_date?: string;
  service_date?: string;
  expiration_date?: string;
  message_from_pro?: string;
  service_address?: string;
  company: {
    name?: string;
    phone?: string;
    email?: string;
    website?: string;
    address?: string;
  };
  can_pay_online?: boolean;
  signatures_enabled?: boolean;
  deposit_requirement?: string;
  /** True while any option is still open — the thing a user actually asks about. */
  awaiting_approval: boolean;
  options: EstimateOptionSummary[];
}

/** Unwrap a `{object, data}` envelope, returning undefined when it isn't one. */
function unwrap(value: unknown): Record<string, unknown> | undefined {
  return asRecord(asRecord(value)?.['data']);
}

/** Unwrap a `{object: 'list', data: [...]}` envelope into its array. */
function unwrapList(value: unknown): Record<string, unknown>[] {
  return asArray(asRecord(value)?.['data']).filter(isRecord);
}

/** `asString` keeping blank strings: the portal's own value, verbatim. */
const VERBATIM = { allowEmpty: true } as const;

/**
 * Money arrives as integer cents — verified against a live estimate whose
 * `total_amount` was 34639 for a document the portal renders as $346.39.
 * Reporting that raw would overstate every figure by 100x, so each money field
 * is emitted twice: `*_cents` verbatim and `*_usd` derived.
 *
 * Deliberately NOT applied to `tax.rate`, which is a fraction (0.0825).
 */
function toUsd(value: unknown): number | undefined {
  const cents = asNumber(value);
  return cents === undefined ? undefined : Math.round(cents) / 100;
}

export function summarizeEstimate(raw: EstimateResponse): EstimateSummary {
  const estimate = unwrap(raw['estimate']) ?? {};
  const address = unwrap(estimate['address']) ?? {};
  const options = unwrapList(raw['options']).map(summarizeOption);
  const paymentOptions = isRecord(raw['payment_options']) ? raw['payment_options'] : {};

  return {
    estimate_number: asString(estimate['estimate_number'], VERBATIM),
    estimate_uuid: asString(estimate['estimate_uuid'], VERBATIM),
    organization_id: asString(estimate['organization_id'], VERBATIM),
    customer_approval_mode: asString(estimate['customer_approval_mode'], VERBATIM),
    customer_name: asString(raw['customer_name'], VERBATIM),
    customer_email: asString(raw['customer_email'], VERBATIM),
    estimate_date: asString(raw['estimate_date'], VERBATIM),
    service_date: asString(raw['service_date'], VERBATIM),
    expiration_date: asString(estimate['expiration_date'], VERBATIM),
    message_from_pro: asString(raw['message_from_pro'], VERBATIM),
    service_address: asString(address['printable_address'], VERBATIM),
    company: {
      name: asString(raw['company_name'], VERBATIM),
      phone: asString(raw['company_phone_number'], VERBATIM),
      email: asString(raw['company_email'], VERBATIM),
      website: asString(raw['company_website'], VERBATIM),
      address: asString(raw['company_printable_address'], VERBATIM),
    },
    can_pay_online: asBoolean(paymentOptions['can_pay_online']),
    signatures_enabled: asBoolean(raw['signatures_enabled']),
    deposit_requirement: asString(raw['deposit_requirement'], VERBATIM),
    awaiting_approval: options.some((o) => o.approval_date == null && o.status !== 'Declined'),
    options,
  };
}

function summarizeOption(option: Record<string, unknown>): EstimateOptionSummary {
  const tax = unwrap(option['tax']);

  return {
    id: asString(option['id'], VERBATIM),
    name: asString(option['name'], VERBATIM),
    option_number: asString(option['option_number'], VERBATIM),
    option_date: asString(option['option_date'], VERBATIM),
    status: asString(option['status'], VERBATIM),
    approval_date: (asString(option['approval_date'], VERBATIM) ?? null) as string | null,
    subtotal_cents: asNumber(option['sub_total']),
    total_amount_cents: asNumber(option['total_amount']),
    subtotal_usd: toUsd(option['sub_total']),
    total_amount_usd: toUsd(option['total_amount']),
    ...(tax
      ? {
          tax: {
            name: asString(tax['name'], VERBATIM),
            rate: asNumber(tax['rate']),
            amount_cents: asNumber(tax['amount']),
            amount_usd: toUsd(tax['amount']),
          },
        }
      : {}),
    line_items: unwrapList(option['line_items']).map((item) => ({
      name: asString(item['name'], VERBATIM),
      description: asString(item['description'], VERBATIM),
      quantity: asNumber(item['quantity']),
      kind: asString(item['kind'], VERBATIM),
      unit_price_cents: asNumber(item['unit_price']),
      amount_cents: asNumber(item['amount']),
      unit_price_usd: toUsd(item['unit_price']),
      amount_usd: toUsd(item['amount']),
    })),
  };
}

export interface InvoiceSummary {
  invoice_number?: string;
  status?: string;
  /** Derived from the balance, not the status string — the field that decides. */
  is_paid: boolean;
  /** Verbatim from the API: integer cents. */
  subtotal_cents?: number;
  total_cents?: number;
  due_cents?: number;
  /** Derived: the document states no tax, so it is `total - subtotal`. */
  tax_cents?: number;
  /** Derived dollars. */
  subtotal_usd?: number;
  total_usd?: number;
  due_usd?: number;
  tax_usd?: number;
  can_pay_online?: boolean;
  invoice_count?: number;
  company: {
    name?: string;
    phone?: string;
    email?: string;
    website?: string;
    organization_id?: string;
  };
}

/**
 * Projection of the consumer invoice document.
 *
 * Unlike the estimate, this one is flat — no `{object, data}` wrappers — and it
 * carries no line items at all: a paid invoice renders as a summary in the
 * portal, and the API gives exactly that. Money is integer cents here too.
 */
export function summarizeInvoice(raw: InvoiceResponse): InvoiceSummary {
  const company = isRecord(raw['company_info']) ? raw['company_info'] : {};
  const payment = isRecord(raw['payment_options']) ? raw['payment_options'] : {};

  const subtotal = asNumber(raw['subtotal']);
  const total = asNumber(raw['total']);
  const due = asNumber(raw['due_amount']);

  // The document states no tax. total - subtotal is the only way to surface
  // the figure the portal shows, so it is derived rather than left missing.
  const tax = total !== undefined && subtotal !== undefined ? total - subtotal : undefined;

  return {
    invoice_number: asString(raw['invoice_number'], VERBATIM),
    status: asString(raw['status'], VERBATIM),
    is_paid: due === 0,
    subtotal_cents: subtotal,
    total_cents: total,
    due_cents: due,
    tax_cents: tax,
    subtotal_usd: toUsd(subtotal),
    total_usd: toUsd(total),
    due_usd: toUsd(due),
    tax_usd: toUsd(tax),
    can_pay_online: asBoolean(payment['can_pay_online']),
    invoice_count: asNumber(raw['invoice_count']),
    company: {
      name: asString(company['name'], VERBATIM),
      phone: asString(company['phone_number'], VERBATIM),
      email: asString(company['email'], VERBATIM),
      website: asString(company['website'], VERBATIM),
      organization_id: asString(company['organization_uuid'], VERBATIM),
    },
  };
}

/**
 * The estimate document at `view`.
 *
 * `projectOrRaw` rather than a bare call, because compact is the DEFAULT on a
 * reverse-engineered API: if the upstream shape drifts far enough that the
 * projection loses its footing, the whole document goes back (with a line on
 * stderr) instead of an empty summary — which a caller cannot tell apart from
 * an estimate that has nothing on it.
 */
export function viewEstimate(view: View, raw: EstimateResponse): EstimateResponse | EstimateSummary {
  return view === 'raw'
    ? raw
    : projectOrRaw(raw, summarizeEstimate, {
        label: LABEL,
        context: 'GET /alpha/customer_estimates/{token}',
      });
}

/** The invoice document at `view`. Same contract as {@link viewEstimate}. */
export function viewInvoice(view: View, raw: InvoiceResponse): InvoiceResponse | InvoiceSummary {
  return view === 'raw'
    ? raw
    : projectOrRaw(raw, summarizeInvoice, {
        label: LABEL,
        context: 'GET /api/invoices/consumer/v1/invoices/{token}',
      });
}
