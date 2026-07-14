//! Parse Hetzner invoice PDFs into structured billing data.

use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct HetznerInvoiceExtract {
    pub invoice: InvoiceMeta,
    pub seller: Party,
    pub buyer: Party,
    pub items: Vec<InvoiceItem>,
    pub summary: InvoiceSummary,
    pub currency: String,
    pub payment_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct InvoiceMeta {
    pub number: String,
    pub date: String,
    pub customer_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Party {
    pub name: String,
    pub address: Address,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub contact: Option<Contact>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Address {
    pub street: String,
    pub city: String,
    pub country: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Contact {
    pub tel: String,
    pub fax: String,
    pub email: String,
    pub website: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct InvoiceItem {
    pub position: i64,
    pub product_code: String,
    pub description: String,
    pub unit: String,
    pub quantity: i64,
    pub unit_price_excl_vat: f64,
    pub total_excl_vat: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct InvoiceSummary {
    pub subtotal_excl_vat: f64,
    pub tax: TaxSummary,
    pub total_incl_vat: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TaxSummary {
    pub rate: f64,
    pub amount: f64,
    pub code: String,
}

pub fn extract_text_from_pdf(bytes: &[u8]) -> Result<String, String> {
    pdf_extract::extract_text_from_mem(bytes).map_err(|error| error.to_string())
}

pub fn parse_invoice_text(text: &str) -> Result<HetznerInvoiceExtract, String> {
    let customer_id = capture_one(text, r"Customer ID:\s*(K\d+)")?;
    let invoice_number = capture_one(text, r"Invoice no\.:\s*(\d+)")?;
    let invoice_date_raw = capture_one(text, r"Invoice date:\s*(\d{2}/\d{2}/\d{4})")?;
    let invoice_date = parse_invoice_date(&invoice_date_raw)?;

    let seller = parse_seller(text)?;
    let buyer = parse_buyer(text)?;
    let (summary, currency) = parse_summary(text)?;
    let payment_note = parse_payment_note(text);
    let items = parse_items(text)?;

    Ok(HetznerInvoiceExtract {
        invoice: InvoiceMeta {
            number: invoice_number,
            date: invoice_date,
            customer_id,
        },
        seller,
        buyer,
        items,
        summary,
        currency,
        payment_note,
    })
}

pub fn parse_invoice_pdf(bytes: &[u8]) -> Result<HetznerInvoiceExtract, String> {
    let text = extract_text_from_pdf(bytes)?;
    parse_invoice_text(&text)
}

fn capture_one(text: &str, pattern: &str) -> Result<String, String> {
    let regex = Regex::new(pattern).map_err(|error| error.to_string())?;
    regex
        .captures(text)
        .and_then(|caps| caps.get(1))
        .map(|value| value.as_str().trim().to_string())
        .ok_or_else(|| format!("missing field matching `{pattern}`"))
}

fn parse_invoice_date(value: &str) -> Result<String, String> {
    let parts: Vec<_> = value.split('/').collect();
    if parts.len() != 3 {
        return Err(format!("invalid invoice date: {value}"));
    }
    Ok(format!("{}-{}-{}", parts[2], parts[1], parts[0]))
}

fn parse_seller(text: &str) -> Result<Party, String> {
    capture_one(
        text,
        r"(Hetzner Online GmbH\s*[•|]\s*Industriestr\.\s*25\s*[•|]\s*91710 Gunzenhausen\s*[•|]\s*Germany)",
    )?;

    let tel = capture_one(text, r"Tel\.:\s*(\+?\d[\d\s-]+)").unwrap_or_default();
    let fax = capture_one(text, r"Fax\.:\s*(\+?\d[\d\s-]+)").unwrap_or_default();
    let email = capture_one(text, r"([a-zA-Z0-9._%+-]+@hetzner\.com)").unwrap_or_default();
    let website = capture_one(text, r"(www\.hetzner\.com)").unwrap_or_default();

    Ok(Party {
        name: "Hetzner Online GmbH".to_string(),
        address: Address {
            street: "Industriestr. 25".to_string(),
            city: "91710 Gunzenhausen".to_string(),
            country: "Germany".to_string(),
        },
        contact: Some(Contact {
            tel: tel.trim().to_string(),
            fax: fax.trim().to_string(),
            email,
            website,
        }),
    })
}

fn parse_buyer(text: &str) -> Result<Party, String> {
    let lines: Vec<&str> = text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();

    let header_idx = lines
        .iter()
        .position(|line| line.contains("Hetzner Online GmbH"))
        .ok_or_else(|| "buyer block not found".to_string())?;

    let mut buyer_lines = Vec::new();
    for line in lines.iter().skip(header_idx + 1) {
        if line.starts_with("Tel.:")
            || line.starts_with("Fax.:")
            || line.contains('@')
            || line.starts_with("www.")
            || line.starts_with("Customer ID:")
        {
            break;
        }
        buyer_lines.push(*line);
    }

    if buyer_lines.len() < 3 {
        return Err("buyer address incomplete".to_string());
    }

    let name = buyer_lines[0].to_string();
    let street = buyer_lines[1].to_string();
    let city = buyer_lines[2].to_string();
    let country = buyer_lines.get(3).copied().unwrap_or("Unknown").to_string();

    Ok(Party {
        name,
        address: Address {
            street,
            city,
            country,
        },
        contact: None,
    })
}

fn parse_summary(text: &str) -> Result<(InvoiceSummary, String), String> {
    let regex = Regex::new(r"(?m)SA\s+(\d+)\s*%\s*€\s*([\d.,]+)\s*€\s*([\d.,]+)\s*€\s*([\d.,]+)")
        .map_err(|error| error.to_string())?;

    let caps = regex
        .captures(text)
        .ok_or_else(|| "invoice tax summary not found".to_string())?;

    let rate = parse_amount(caps.get(1).expect("tax rate").as_str())?;
    let subtotal = parse_amount(caps.get(2).expect("subtotal").as_str())?;
    let tax_amount = parse_amount(caps.get(3).expect("tax amount").as_str())?;
    let total = parse_amount(caps.get(4).expect("total").as_str())?;

    Ok((
        InvoiceSummary {
            subtotal_excl_vat: subtotal,
            tax: TaxSummary {
                rate,
                amount: tax_amount,
                code: "SA".to_string(),
            },
            total_incl_vat: total,
        },
        "EUR".to_string(),
    ))
}

fn parse_payment_note(text: &str) -> Option<String> {
    text.lines()
        .map(str::trim)
        .find(|line| {
            line.contains("invoice amount")
                && (line.contains("debited") || line.contains("credit card"))
        })
        .map(ToString::to_string)
}

fn parse_items(text: &str) -> Result<Vec<InvoiceItem>, String> {
    let detail_start = text
        .rfind("Pos")
        .or_else(|| text.rfind("count Product"))
        .ok_or_else(|| "invoice line items not found".to_string())?;
    let detail = &text[detail_start..];

    if let Some(items) = parse_items_inline(detail) {
        return Ok(items);
    }

    parse_items_multiline(detail)
}

fn parse_items_inline(detail: &str) -> Option<Vec<InvoiceItem>> {
    let inline_regex = Regex::new(
        r"(?m)^(\d+)\s+(\d+)\s+(.+?)\s+Months\s+(\d+)\s+€\s*([\d.,]+)\s+€\s*([\d.,]+)\s*$",
    )
    .ok()?;

    let lines: Vec<&str> = detail
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();

    let mut items = Vec::new();
    for (index, line) in lines.iter().enumerate() {
        let Some(caps) = inline_regex.captures(line) else {
            continue;
        };
        let Some(position) = caps
            .get(1)
            .and_then(|value| value.as_str().trim().parse::<i64>().ok())
        else {
            continue;
        };
        let Some(product_code) = caps.get(3).map(|value| value.as_str().trim().to_string()) else {
            continue;
        };
        let Some(quantity) = caps
            .get(4)
            .and_then(|value| value.as_str().trim().parse::<i64>().ok())
        else {
            continue;
        };
        let Some(unit_price) = caps
            .get(5)
            .and_then(|value| parse_amount(value.as_str()).ok())
        else {
            continue;
        };
        let Some(total) = caps
            .get(6)
            .and_then(|value| parse_amount(value.as_str()).ok())
        else {
            continue;
        };
        let description = lines[..index]
            .iter()
            .rev()
            .find(|candidate| {
                !inline_regex.is_match(candidate)
                    && !candidate.contains("Unit Price")
                    && !candidate.contains("Pos")
                    && !candidate.contains("Subtotal")
            })
            .map(|value| (*value).to_string())
            .unwrap_or_else(|| product_code.clone());

        items.push(InvoiceItem {
            position,
            product_code,
            description,
            unit: "Months".to_string(),
            quantity,
            unit_price_excl_vat: unit_price,
            total_excl_vat: total,
        });
    }

    if items.is_empty() {
        return None;
    }

    items.sort_by_key(|item| item.position);
    Some(items)
}

fn parse_items_multiline(detail: &str) -> Result<Vec<InvoiceItem>, String> {
    let item_regex = Regex::new(
        r"(?s)(?:^|\n)([^\n]+?)\n(\d+)\n(\d+)\s+(.+?)\nMonths\n(\d+)\n€\s*([\d.,]+)\n€\s*([\d.,]+)",
    )
    .map_err(|error| error.to_string())?;

    let mut items = Vec::new();
    for caps in item_regex.captures_iter(detail) {
        let description = caps
            .get(1)
            .map(|value| value.as_str().trim().to_string())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| {
                caps.get(4)
                    .expect("product code")
                    .as_str()
                    .trim()
                    .to_string()
            });
        let position = caps
            .get(2)
            .expect("position")
            .as_str()
            .trim()
            .parse::<i64>()
            .map_err(|error| error.to_string())?;
        let product_code = caps
            .get(4)
            .expect("product code")
            .as_str()
            .trim()
            .to_string();
        let quantity = caps
            .get(5)
            .expect("quantity")
            .as_str()
            .trim()
            .parse::<i64>()
            .map_err(|error| error.to_string())?;
        let unit_price = parse_amount(caps.get(6).expect("unit price").as_str())?;
        let total = parse_amount(caps.get(7).expect("total").as_str())?;

        items.push(InvoiceItem {
            position,
            product_code,
            description,
            unit: "Months".to_string(),
            quantity,
            unit_price_excl_vat: unit_price,
            total_excl_vat: total,
        });
    }

    if items.is_empty() {
        return Err("no invoice line items parsed".to_string());
    }

    items.sort_by_key(|item| item.position);
    Ok(items)
}

fn parse_amount(value: &str) -> Result<f64, String> {
    let normalized = value.trim().replace(',', "");
    normalized
        .parse::<f64>()
        .map_err(|error| format!("invalid amount `{value}`: {error}"))
}

#[cfg(test)]
mod tests {
    use super::parse_invoice_pdf;
    use std::path::PathBuf;

    fn sample_pdf_bytes() -> Vec<u8> {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("data/Hetzner_2026-02-01_084000661619.pdf");
        std::fs::read(path).expect("sample invoice pdf")
    }

    #[test]
    fn hetzner_invoice_pdf_parse_sample() {
        let extract = parse_invoice_pdf(&sample_pdf_bytes()).expect("parse sample pdf");
        assert_eq!(extract.invoice.number, "084000661619");
        assert_eq!(extract.invoice.date, "2026-02-01");
        assert_eq!(extract.invoice.customer_id, "K0557052823");
        assert_eq!(extract.seller.name, "Hetzner Online GmbH");
        // Buyer name/address come from the local sample PDF under data/ (gitignored).
        // Do not assert personal identifiers here — only that parse filled the fields.
        assert!(!extract.buyer.name.trim().is_empty());
        assert!(!extract.buyer.address.street.trim().is_empty());
        assert!(!extract.buyer.address.city.trim().is_empty());
        assert!(!extract.buyer.address.country.trim().is_empty());
        assert_eq!(extract.items.len(), 3);
        assert_eq!(extract.items[0].product_code, "AX52 Dedicated Server");
        assert_eq!(extract.items[0].unit_price_excl_vat, 62.3);
        assert_eq!(extract.items[1].product_code, "Additional subnet /29");
        assert_eq!(extract.items[2].product_code, "Primary IPv4");
        assert_eq!(extract.summary.subtotal_excl_vat, 77.6);
        assert_eq!(extract.summary.tax.rate, 20.0);
        assert_eq!(extract.summary.tax.amount, 15.52);
        assert_eq!(extract.summary.total_incl_vat, 93.12);
        assert_eq!(extract.currency, "EUR");
        assert!(extract
            .payment_note
            .as_deref()
            .unwrap_or("")
            .contains("credit card"));
    }
}
