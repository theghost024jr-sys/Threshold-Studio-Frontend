import assert from "node:assert/strict";
import test from "node:test";

test("the approach follows scroll and stops moving when reduced motion is enabled", async () => {
  const original = new Map(
    ["document", "window"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  );
  const attributes = new Map();
  const properties = new Map();
  const listeners = new Map();
  const motionListeners = new Map();
  let top = 0;
  const style = {
    setProperty(name, value) { properties.set(name, String(value)); },
    removeProperty(name) { properties.delete(name); }
  };
  const arrival = {
    offsetHeight: 2200,
    style,
    getBoundingClientRect: () => ({ top }),
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name)
  };
  const field = { style, addEventListener() {} };
  const motion = {
    matches: false,
    addEventListener: (name, callback) => motionListeners.set(name, callback)
  };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { querySelector: (selector) => selector === "[data-return-field]" ? field : arrival }
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      innerHeight: 1000,
      matchMedia: () => motion,
      addEventListener: (name, callback) => listeners.set(name, callback),
      requestAnimationFrame: (callback) => callback()
    }
  });

  try {
    await import("../scripts/return-hub-field.js");
    assert.equal(attributes.has("data-spatial-ready"), true);
    assert.equal(properties.get("--travel"), "0");

    top = -600;
    listeners.get("scroll")();
    assert.equal(properties.get("--travel"), "0.5");

    motion.matches = true;
    motionListeners.get("change")();
    assert.equal(attributes.has("data-spatial-ready"), false);
    assert.equal(properties.has("--travel"), false);
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
