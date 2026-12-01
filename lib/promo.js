// The directory service's launch sale, in one place: the /directories/ page (lib/directories.js) and the bar at the top of every
// page (lib/header.js) both read it. The code is the founder's Stripe coupon "Launch Sale": 50% off both plans, redeemable until
// Dec 31, 2026 at 11:59 PM Central (midnight Central = 06:00 UTC on Jan 1). After that the page shows regular prices, the bar
// hides itself (public/assets/nav.js reads data-ends), and Stripe refuses the code.
//
// The bar is about OpenOrbia's own paid service, never about a tool, a launch or a place on the site, and it says what it is.

export const SALE_ENDS = Date.parse('2027-01-01T06:00:00Z');
export const SALE_ENDS_LABEL = 'Jan 1, 2027';
export const SALE_LAST_DAY_LABEL = 'Dec 31, 2026';
export const LAUNCH_PROMO = 'OPENORBIA50';
export const LAUNCH_DISCOUNT = 0.5;
export const onLaunchPrice = (now = Date.now()) => now < SALE_ENDS;

const COPY_ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="14" height="14"><path d="M8 3h11v13h-2V5H8V3Zm-3 4h10v14H5V7Zm2 2v10h6V9H7Z"/></svg>';

// The bar: the sale, the code (a button that copies it, with JavaScript), a link to the plans and a close button. Plain markup that
// is the same on every page, so the static pages carry an exact copy; nav.js hides it after the sale or once a visitor closes it.
// Changed 2026-12-01 after an outside audit: a paid-service banner above the fold sat next to "No paid placement", and a visitor
// could read it as paying for OpenOrbia placement. The top bar now says what OpenOrbia is. The sale stays on /directories/, with its
// disclaimer, and the bar can come back by setting SHOW_SALE_BAR to true (the sale bar code, styles and tests are all kept).
export const SHOW_SALE_BAR = false;

export const announcementBarHtml = () => `<div class="promo-bar" id="promo-bar" data-ends="4102444800000" data-code="announce" role="region" aria-label="Announcement">
    <span class="promo-tag"><i aria-hidden="true"></i>Every Monday</span>
    <span class="promo-txt">New free AI tools every Monday. <b>Every listing checked against official documentation.</b></span>
    <a class="promo-go" href="/how-we-check/">How we check →</a>
    <button type="button" class="promo-x" id="promo-x" aria-label="Close the announcement bar">×</button>
  </div>`;

export const saleBarHtml = () => `<div class="promo-bar" id="promo-bar" data-ends="${SALE_ENDS}" data-code="${LAUNCH_PROMO}" role="region" aria-label="Launch sale">
    <span class="promo-tag"><i aria-hidden="true"></i>Launch sale</span>
    <span class="promo-txt"><b>${Math.round(LAUNCH_DISCOUNT * 100)}% off</b> our directory submission service</span>
    <span class="promo-use">Use code</span>
    <button type="button" class="promo-code" id="promo-copy" aria-label="Copy the code ${LAUNCH_PROMO}">${LAUNCH_PROMO}${COPY_ICON}</button>
    <a class="promo-go" href="/directories/">See plans →</a>
    <button type="button" class="promo-x" id="promo-x" aria-label="Close the sale bar">×</button>
  </div>`;

// Changed 2026-12-01 (founder): no top bar on any page. Set SHOW_TOP_BAR to true to bring the announcement (or sale) bar back.
export const SHOW_TOP_BAR = false;
export const promoBarHtml = () => (!SHOW_TOP_BAR ? '' : SHOW_SALE_BAR ? saleBarHtml() : announcementBarHtml());
