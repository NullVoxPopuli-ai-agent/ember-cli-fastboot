import { GlobalRegistrator } from '@happy-dom/global-registrator';

/**
 * Makes this realm a browser window, with happy-dom:
 * `window === globalThis`, and `document`, `location`, `Node`, ... are globals.
 *
 * Classic scripts need `window === globalThis`:
 * they set `window.x` and then read `x` as a global.
 *
 * With `globalThis.constructor === Window`, Ember's own environment check
 * sees a browser:
 *
 *   isBrowser → true
 *   isInteractive → true
 *   document → the global document
 *
 * So the renderer needs no boot flags.
 *
 * Call it once per realm, before the app's modules evaluate,
 * because modules can read `document` at the top level.
 */
export function installBrowser() {
  if (!GlobalRegistrator.isRegistered) {
    GlobalRegistrator.register({
      url: 'http://localhost/',
      settings: {
        disableJavaScriptFileLoading: true,
        disableJavaScriptEvaluation: true,
        disableCSSFileLoading: true,
        disableIframePageLoading: true,
        handleDisabledFileLoadingAsSuccess: true,
        navigator: { userAgent: 'FastBoot' },
      },
    });

    Object.defineProperty(globalThis, 'constructor', {
      value: globalThis.Window,
      writable: true,
      configurable: true,
    });

    serializeControlState(globalThis);
  }

  return globalThis;
}

/**
 * Glimmer writes `value`, `checked`, and `selected` as properties,
 * which is right in a browser: the property is the live state.
 *
 * The HTML of a render has only attributes,
 * so `<input value={{this.name}}>` would arrive empty.
 *
 * Here each write of one of those properties also writes the attribute:
 *
 * - `<input>`: `value` and `checked`
 * - `<textarea>`: `value` becomes the text
 * - `<option>`: `selected`
 */
function serializeControlState(window) {
  reflect(window.HTMLInputElement, 'value', function (value) {
    this.setAttribute('value', value == null ? '' : String(value));
  });

  reflect(window.HTMLInputElement, 'checked', function (value) {
    this.toggleAttribute('checked', Boolean(value));
  });

  reflect(window.HTMLTextAreaElement, 'value', function (value) {
    this.textContent = value == null ? '' : String(value);
  });

  reflect(window.HTMLOptionElement, 'selected', function (value) {
    this.toggleAttribute('selected', Boolean(value));
  });
}

function reflect(owner, property, write) {
  let descriptor = descriptorOf(owner.prototype, property);
  let set = descriptor.set;

  Object.defineProperty(owner.prototype, property, {
    ...descriptor,
    set(value) {
      set.call(this, value);
      write.call(this, value);
    },
  });
}

/**
 * happy-dom can define the property on a parent class,
 * so this looks up the prototype chain.
 */
function descriptorOf(prototype, property) {
  for (let object = prototype; object; object = Object.getPrototypeOf(object)) {
    let descriptor = Object.getOwnPropertyDescriptor(object, property);

    if (descriptor) return descriptor;
  }

  throw new Error(`FastBoot found no \`${property}\` property to serialize`);
}

/**
 * Puts the head of an HTML page into the document, and empties the body.
 *
 * Config modules read `<meta>` tags from the head when they evaluate,
 * so the head of `index.html` must be there before the app loads.
 */
export function loadHead(document, html) {
  let parsed = new document.defaultView.DOMParser().parseFromString(html, 'text/html');

  document.head.innerHTML = parsed.head.innerHTML;
  document.body.innerHTML = '';
}

/**
 * Removes everything that a render left in the document:
 *
 * - nodes in `<head>` and `<body>`
 * - attributes on `<html>` and `<body>`
 */
export function resetDocument(document) {
  document.head.innerHTML = '';
  document.body.innerHTML = '';

  for (let element of [document.documentElement, document.body]) {
    while (element.attributes.length > 0) {
      element.removeAttribute(element.attributes[0].name);
    }
  }
}

export function attributesOf(element) {
  let result = {};

  for (let i = 0; i < element.attributes.length; i++) {
    let attribute = element.attributes[i];

    result[attribute.name] = attribute.value;
  }

  return result;
}
