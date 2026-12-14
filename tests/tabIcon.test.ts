"use strict";

// Unit tests for src/helpers/tabIcon.ts: the icons of the tabs a suspender
// extension holds.
// Run with: npm test  (== node --test tests/)

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { suspendedTabIcon, suspendedTabPage, storedFavicon, extensionTabIcon } from "../src/helpers/tabIcon.ts";

// The Marvellous Suspender, as its suspended tabs really look: the page's own
// icon and address in the fragment (percent-encoded, as its page is)
const ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAA";
const SUSPENDED = "chrome-extension://noogafoofpebimajpfpamcfhoaiemoja/suspended.html#ttl=Wikipedia&pos=0&uri=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FTab&favicon=" + encodeURIComponent(ICON);

describe("suspendedTabIcon", () => {
	test("takes the page's own icon out of the fragment", () => {
		assert.equal(suspendedTabIcon(SUSPENDED), ICON);
	});

	test("a percent-encoded icon comes back as it was", () => {
		assert.equal(suspendedTabIcon("chrome-extension://abc/suspended.html#favicon=" + encodeURIComponent(ICON)), ICON);
	});

	test("a base64 + is kept, not turned into a space", () => {
		// a form decoder would turn the + into a space and break the image
		const raw = "chrome-extension://abc/suspended.html#favicon=data:image/png;base64,iVBOR+AbC";
		assert.equal(suspendedTabIcon(raw), "data:image/png;base64,iVBOR+AbC");
	});

	test("nothing for a page that is not a suspender's", () => {
		assert.equal(suspendedTabIcon("https://en.wikipedia.org/wiki/Tab"), "");
		assert.equal(suspendedTabIcon("chrome-extension://noogafoofpebimajpfpamcfhoaiemoja/options.html#favicon=" + encodeURIComponent(ICON)), "");
	});

	test("nothing for an icon that is not an image", () => {
		const fake = "chrome-extension://noogafoofpebimajpfpamcfhoaiemoja/suspended.html#favicon=" + encodeURIComponent("javascript:alert(1)");
		assert.equal(suspendedTabIcon(fake), "");
	});

	test("a broken escape does not lose the value", () => {
		const broken = "chrome-extension://abc/suspended.html#favicon=data:image/png;base64,%zz";
		assert.equal(suspendedTabIcon(broken), "data:image/png;base64,%zz");
	});
});

describe("suspendedTabPage", () => {
	test("takes the page's address out of the fragment", () => {
		assert.equal(suspendedTabPage(SUSPENDED), "https://en.wikipedia.org/wiki/Tab");
	});

	test("also reads the query, and the older url= key", () => {
		assert.equal(suspendedTabPage("chrome-extension://abc/suspended.html?url=https%3A%2F%2Fx.test%2Fa"), "https://x.test/a");
	});

	test("only http, https and file addresses", () => {
		assert.equal(suspendedTabPage("chrome-extension://abc/suspended.html#uri=javascript%3Aalert(1)"), "");
		assert.equal(suspendedTabPage("chrome-extension://abc/suspended.html#uri=chrome%3A%2F%2Fsettings"), "");
	});

	test("nothing for a page that is not a suspender's", () => {
		assert.equal(suspendedTabPage("https://x.test/suspended.html#uri=https%3A%2F%2Fy.test"), "");
	});
});

describe("extensionTabIcon", () => {
	// A suspension the Marvellous Suspender made without storing the icon in
	// the address: the suspender page sets it in <link rel=icon> and the tab
	// reports it back as a data: url (tampermonkey.net/documentation.php, 2858 bytes)
	const PAGE_ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAA";
	const SUSPENDED_NO_ICON = "chrome-extension://noogafoofpebimajpfpamcfhoaiemoja/suspended.html#ttl=Documentation%20%7C%20Tampermonkey&pos=376&uri=https%3A%2F%2Fwww.tampermonkey.net%2Fdocumentation.php";

	test("takes the tab's own data: icon for an extension page", () => {
		assert.equal(extensionTabIcon(SUSPENDED_NO_ICON, PAGE_ICON), PAGE_ICON);
	});

	test("it does on any chrome-extension page, not just a suspender's", () => {
		assert.equal(extensionTabIcon("chrome-extension://abc/dashboard.html", PAGE_ICON), PAGE_ICON);
	});

	test("a non-image favIconUrl has no icon to take", () => {
		assert.equal(extensionTabIcon(SUSPENDED_NO_ICON, "https://x.test/favicon.ico"), "");
		assert.equal(extensionTabIcon(SUSPENDED_NO_ICON, "chrome-extension://abc/img/icon.png"), "");
		assert.equal(extensionTabIcon(SUSPENDED_NO_ICON, ""), "");
		assert.equal(extensionTabIcon(SUSPENDED_NO_ICON, undefined), "");
	});

	test("an ordinary page's favIconUrl is not taken", () => {
		assert.equal(extensionTabIcon("https://example.com/", PAGE_ICON), "");
		assert.equal(extensionTabIcon("chrome://settings/", PAGE_ICON), "");
	});

	test("address case does not matter", () => {
		assert.equal(extensionTabIcon("CHROME-EXTENSION://abc/suspended.html", PAGE_ICON), PAGE_ICON);
	});
});

describe("storedFavicon", () => {
	test("asks the extension's own favicon store for the page", () => {
		assert.equal(storedFavicon("abc", "https://x.test/a?b=c&d=e"),
			"chrome-extension://abc/_favicon/?pageUrl=https%3A%2F%2Fx.test%2Fa%3Fb%3Dc%26d%3De&size=64");
	});
});
