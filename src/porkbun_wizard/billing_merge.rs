use super::billing::BillingSyncSummary;
use super::jobs::PorkbunWizardJobSummary;

pub(crate) fn merge_billing_summary(
    summary: &mut PorkbunWizardJobSummary,
    billing: BillingSyncSummary,
) {
    summary.invoices_created = billing.invoices_created;
    summary.invoices_updated = billing.invoices_updated;
    summary.renewal_prices_fetched = billing.renewal_prices_fetched;
    summary.renewal_price_errors = billing.renewal_price_errors;
    summary.balance_display = billing.balance_display;
}
