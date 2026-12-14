"use strict";

// Unit tests for scripts/manifest.mjs: the Brave manifest the build writes, and
// the committed Chrome manifest it is made from.
// Run with: npm test  (== node --test tests/)

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { braveManifest } from "../scripts/manifest.mjs";

/** The committed manifest, read from disk so the tests check the real file. */
const realBase = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

describe("the committed manifest", () => {
	test("is the Chrome MV3 manifest of this fork, with the key that pins the unpacked id", () => {
		assert.equal(realBase.manifest_version, 3);
		assert.match(realBase.name, /for Chrome$/);
		assert.match(realBase.description, /for Chrome/);
		assert.ok(realBase.key, "manifest.json should carry the key");
	});

	test("asks for the favicon store the tiles are drawn from", () => {
		assert.ok(realBase.permissions.includes("favicon"));
	});
});

describe("braveManifest", () => {
	test("names the build for Brave, in name and description", () => {
		const brave = braveManifest(realBase);
		assert.equal(brave.name, realBase.name.replace("for Chrome", "for Brave"));
		assert.equal(brave.description, realBase.description.replace("for Chrome", "for Brave"));
		assert.match(brave.name, /for Brave$/);
	});

	test("changes nothing else", () => {
		const brave = braveManifest(realBase);
		assert.deepEqual({ ...brave, name: "", description: "" }, { ...realBase, name: "", description: "" });
	});

	test("keeps the key: it is Chrome's pin for the unpacked id", () => {
		assert.equal(braveManifest(realBase).key, realBase.key);
	});

	test("keeps the version scripts/sync-version.mjs puts there", () => {
		assert.equal(braveManifest(realBase).version, realBase.version);
	});

	test("leaves the manifest it reads alone", () => {
		const base = { name: "X for Chrome", description: "for Chrome", permissions: ["tabs"] };
		const brave = braveManifest(base);
		assert.equal(base.name, "X for Chrome");
		assert.equal(base.description, "for Chrome");
		assert.notEqual(brave, base);
	});

	test("a manifest without the Chrome wording is still a usable object", () => {
		const brave = braveManifest({ name: "Tab Manager Plus", description: "Tabs" });
		assert.equal(brave.name, "Tab Manager Plus");
		assert.equal(brave.description, "Tabs");
	});
});
