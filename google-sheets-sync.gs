/**
 * AF TOP-UPS → Google Sheets automatic order sync
 *
 * 1) Open/create the Google Sheet you want to use.
 * 2) Extensions → Apps Script.
 * 3) Paste this file into Code.gs.
 * 4) Set SHEET_NAME if you want a specific tab.
 * 5) Deploy → New deployment → Web app.
 *    Execute as: Me
 *    Who has access: Anyone
 * 6) Give the resulting /exec URL to the AF TOP-UPS setup.
 *
 * The endpoint upserts by Order Number, so INSERT/UPDATE events do not
 * create duplicate rows. Delivered profit is calculated only for Delivered.
 */

const SHEET_NAME = 'Orders';

const HEADERS = [
  'Order Number','Status','Created At','Updated At','Delivered At',
  'Customer Email','Order Origin','PUBG Name','Player ID',
  'Payment Method','Payment Details','Items','Subtotal','Discount','Total',
  'Purchase Cost','Delivered Profit','Promo Code','Track ID','Rejection Reason',
  'User ID','Order ID','Field Answers','Pack Refs'
];

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok:true, service:'AF TOP-UPS Google Sheets Sync' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData && e.postData.contents || '{}');
    const record = payload.record || payload.order || payload;
    if (!record || !record.order_number) {
      return json_({ok:false,error:'Missing order_number'});
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    ensureHeader_(sheet);

    const row = rowFromOrder_(record);
    const orderNumber = String(record.order_number);
    const last = sheet.getLastRow();
    let targetRow = 0;

    if (last >= 2) {
      const values = sheet.getRange(2,1,last-1,1).getValues();
      for (let i = 0; i < values.length; i++) {
        if (String(values[i][0]) === orderNumber) {
          targetRow = i + 2;
          break;
        }
      }
    }

    if (targetRow) {
      sheet.getRange(targetRow,1,1,row.length).setValues([row]);
    } else {
      sheet.appendRow(row);
      targetRow = sheet.getLastRow();
    }

    formatSheet_(sheet);
    return json_({ok:true,order_number:orderNumber,row:targetRow});
  } catch (err) {
    return json_({ok:false,error:String(err && err.message || err)});
  }
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1,1,1,HEADERS.length).setValues([HEADERS]);
    return;
  }
  const current = sheet.getRange(1,1,1,HEADERS.length).getValues()[0];
  if (current.join('\u001f') !== HEADERS.join('\u001f')) {
    sheet.getRange(1,1,1,HEADERS.length).setValues([HEADERS]);
  }
}

function rowFromOrder_(o) {
  const status = String(o.status || '');
  const total = num_(o.total);
  const cost = num_(o.purchase_cost ?? o.cost);
  const profit = status === 'delivered' && cost !== null && total !== null
    ? total - cost
    : '';

  return [
    o.order_number || '',
    status,
    o.created_at || '',
    o.updated_at || '',
    o.delivered_at || '',
    o.customer_email || '',
    o.order_origin || '',
    o.pubg_name || '',
    o.player_id || '',
    o.payment_method || '',
    safeJson_(o.payment_details),
    safeJson_(o.items),
    num_(o.subtotal) ?? '',
    num_(o.discount) ?? '',
    total ?? '',
    cost ?? '',
    profit,
    o.promo_code || '',
    o.track_id || '',
    o.rejection_reason || '',
    o.user_id || '',
    o.id || '',
    safeJson_(o.field_answers),
    safeJson_(o.pack_refs)
  ];
}

function num_(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function safeJson_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch (_) { return String(v); }
}

function formatSheet_(sheet) {
  sheet.setFrozenRows(1);
  sheet.getRange(1,1,1,HEADERS.length).setFontWeight('bold');
  sheet.autoResizeColumns(1, HEADERS.length);
  if (sheet.getLastRow() >= 2) {
    sheet.getRange(2,13,sheet.getLastRow()-1,5).setNumberFormat('0.00');
  }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
