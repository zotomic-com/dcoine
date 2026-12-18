/**
 * Deterministic gate for third-party click/popunder ad listeners.
 *
 * Monetag's Onclick tag registers global activation listeners (for example
 * `window.addEventListener('mousedown', fn, true)`) and its server response can
 * register more listeners on document/body elements or via DOM property
 * handlers. Those listeners make every click on the site eligible to open an
 * ad (often several per click when multiple tags/listeners are present).
 *
 * We install this before any ad code is injected and:
 *   1. Wrap activation-event listener registration. Listeners registered by the
 *      app's own bundled code keep working untouched; every other listener is
 *      wrapped so it only runs when the interaction target is (or is inside)
 *      one of the three `data-dcoine-ad-trigger` buttons.
 *   2. Wrap activation-event DOM property handlers (`window.onmousedown`,
 *      `document.onclick`, `element.onclick`, ...) with the same gate.
 *   3. Cap gated ad handlers to one invocation per user gesture so a tag with
 *      several listeners (or duplicate listener registrations) cannot open
 *      2-3 ads for a single click.
 *   4. Allow `invalidateAdListeners()` to retire listeners from a previous ad
 *      config before new ad code is injected.
 */

const TRIGGER_ATTR = 'data-dcoine-ad-trigger';

const ACTIVATION_EVENTS = new Set([
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchend',
  'keydown',
  'keyup',
  'submit',
]);

const ACTIVATION_HANDLER_PROPS = [
  'onmousedown',
  'onmouseup',
  'onclick',
  'ondblclick',
  'onauxclick',
  'oncontextmenu',
  'onpointerdown',
  'onpointerup',
  'ontouchstart',
  'ontouchend',
  'onkeydown',
  'onkeyup',
  'onsubmit',
];

// A physical click dispatches mousedown -> mouseup -> click (and touch/pointer
// equivalents). Only the first gated ad listener in that gesture may run.
const GATED_INVOCATION_WINDOW_MS = 400;

let installed = false;
let listenerGeneration = 0;
let lastGatedInvocationAt = 0;

const isAllowedTarget = (event: Event): boolean => {
  const target = event.target;
  if (target instanceof Element && target.closest(`[${TRIGGER_ATTR}]`) !== null) {
    return true;
  }
  // `composedPath()` also covers clicks whose target is inside a shadow root.
  if (typeof event.composedPath === 'function') {
    for (const node of event.composedPath()) {
      if (node instanceof Element && node.closest(`[${TRIGGER_ATTR}]`) !== null) {
        return true;
      }
    }
  }
  return false;
};

const consumeGatedInvocation = (event: Event): boolean => {
  if (!isAllowedTarget(event)) return false;
  const now = Date.now();
  if (now - lastGatedInvocationAt < GATED_INVOCATION_WINDOW_MS) return false;
  lastGatedInvocationAt = now;
  return true;
};

const isAppFrameUrl = (rawUrl: string): boolean => {
  try {
    const url = new URL(rawUrl);
    if (url.origin !== window.location.origin) return false;
    const path = url.pathname;
    return (
      path.startsWith('/assets/') ||
      path.startsWith('/src/') ||
      path.startsWith('/@vite/') ||
      path.startsWith('/@fs/') ||
      path.startsWith('/node_modules/')
    );
  } catch {
    return false;
  }
};

const isTrustedAppStack = (stack: string): boolean => {
  if (!stack) return false;
  const urls = stack.match(/https?:\/\/[^\s)]+/g);
  if (!urls) return false;
  return urls.some(isAppFrameUrl);
};

/**
 * Read the call stack starting at the caller of `caller`. V8's
 * captureStackTrace (Chrome/Edge) removes the wrapper frame so a listener
 * registered from third-party code cannot look trusted merely because our
 * wrapper lives in the same app bundle as React.
 */
const getCallerStack = (caller: Function): string => {
  const err = new Error();
  const capture = (
    Error as unknown as {
      captureStackTrace?: (targetObject: object, constructorOpt?: Function) => void;
    }
  ).captureStackTrace;
  if (typeof capture === 'function') {
    capture(err, caller);
    return err.stack || '';
  }
  const lines = (err.stack || '').split('\n');
  const firstFrame = lines.findIndex((line) => /@|^\s*at\s/.test(line));
  if (firstFrame === -1) return '';
  // Drop the helper frame and the wrapper frame; the next frame is the caller.
  return lines.slice(firstFrame + 2).join('\n');
};

type Listener = EventListenerOrEventListenerObject;

interface GatedRecord {
  original: Listener;
  wrapper: EventListener;
  generation: number;
}

interface HandlerRecord {
  original: Function;
  wrapper: EventListener;
  generation: number;
}

const isCallableListener = (listener: Listener | null | undefined): listener is Listener => {
  if (typeof listener === 'function') return true;
  return (
    listener !== null &&
    typeof listener === 'object' &&
    typeof (listener as EventListenerObject).handleEvent === 'function'
  );
};

const objects = new WeakMap<object, number>();
let nextObjectId = 1;
const objectId = (value: object): number => {
  let id = objects.get(value);
  if (!id) {
    id = nextObjectId++;
    objects.set(value, id);
  }
  return id;
};

const captureFlag = (options?: boolean | EventListenerOptions): boolean =>
  typeof options === 'boolean' ? options : Boolean(options?.capture);

const listenerKey = (type: string, listener: object, capture: boolean): string =>
  `${type}|${capture ? 1 : 0}|${objectId(listener)}`;

export const installAdClickGate = (): void => {
  if (installed || typeof window === 'undefined' || typeof EventTarget === 'undefined') return;
  installed = true;

  const originalAddEventListener = EventTarget.prototype.addEventListener;
  const originalRemoveEventListener = EventTarget.prototype.removeEventListener;

  const gatedByTarget = new WeakMap<EventTarget, Map<string, GatedRecord>>();

  const wrappedAddEventListener = function (
    this: EventTarget,
    type: string,
    listener: Listener | null,
    options?: boolean | AddEventListenerOptions
  ) {
    if (!ACTIVATION_EVENTS.has(type) || !isCallableListener(listener)) {
      return originalAddEventListener.call(this, type, listener, options);
    }

    const stack = getCallerStack(wrappedAddEventListener);
    if (isTrustedAppStack(stack)) {
      return originalAddEventListener.call(this, type, listener, options);
    }

    const capture = captureFlag(options);
    const key = listenerKey(type, listener, capture);
    let records = gatedByTarget.get(this);
    if (!records) {
      records = new Map();
      gatedByTarget.set(this, records);
    }

    const existing = records.get(key);
    if (existing) {
      return originalAddEventListener.call(this, type, existing.wrapper, options);
    }

    const record: GatedRecord = {
      original: listener,
      wrapper: () => {},
      generation: listenerGeneration,
    };
    record.wrapper = (event: Event) => {
      if (record.generation !== listenerGeneration) return;
      if (!consumeGatedInvocation(event)) return;
      if (typeof listener === 'function') {
        listener.call(this, event);
      } else {
        listener.handleEvent(event);
      }
    };
    records.set(key, record);
    return originalAddEventListener.call(this, type, record.wrapper, options);
  };

  const wrappedRemoveEventListener = function (
    this: EventTarget,
    type: string,
    listener: Listener | null,
    options?: boolean | EventListenerOptions
  ) {
    if (isCallableListener(listener)) {
      const records = gatedByTarget.get(this);
      if (records) {
        const key = listenerKey(type, listener, captureFlag(options));
        const record = records.get(key);
        if (record && record.original === listener) {
          records.delete(key);
          return originalRemoveEventListener.call(this, type, record.wrapper, options);
        }
      }
    }
    return originalRemoveEventListener.call(this, type, listener, options);
  };

  EventTarget.prototype.addEventListener =
    wrappedAddEventListener as typeof EventTarget.prototype.addEventListener;
  EventTarget.prototype.removeEventListener =
    wrappedRemoveEventListener as typeof EventTarget.prototype.removeEventListener;

  // Gate DOM0-style activation handlers as well (`window.onmousedown = ...`,
  // `document.onclick = ...`, `element.onclick = ...`).
  const patchHandlerDescriptor = (
    target: object,
    prop: string,
    descriptor: PropertyDescriptor
  ): void => {
    if (!descriptor.get || !descriptor.set || !descriptor.configurable) return;
    const originalGet = descriptor.get;
    const originalSet = descriptor.set;
    const records = new WeakMap<object, HandlerRecord>();

    Object.defineProperty(target, prop, {
      configurable: true,
      enumerable: descriptor.enumerable,
      get(this: object) {
        const raw = originalGet.call(this);
        const record = records.get(this);
        return record && raw === record.wrapper ? record.original : raw;
      },
      set(this: object, value: unknown) {
        if (typeof value !== 'function') {
          records.delete(this);
          originalSet.call(this, value);
          return;
        }
        const original = value as Function;
        const record: HandlerRecord = {
          original,
          wrapper: () => {},
          generation: listenerGeneration,
        };
        record.wrapper = function (this: EventTarget, event: Event) {
          if (record.generation !== listenerGeneration) return;
          if (!consumeGatedInvocation(event)) return;
          return original.call(this, event);
        };
        records.set(this, record);
        originalSet.call(this, record.wrapper);
      },
    });
  };

  const patchActivationHandlers = (target: object): void => {
    for (const prop of ACTIVATION_HANDLER_PROPS) {
      const descriptor = Object.getOwnPropertyDescriptor(target, prop);
      if (descriptor) patchHandlerDescriptor(target, prop, descriptor);
    }
  };

  patchActivationHandlers(window);
  patchActivationHandlers(Document.prototype);
  if (typeof HTMLElement !== 'undefined') patchActivationHandlers(HTMLElement.prototype);
  if (typeof SVGElement !== 'undefined') patchActivationHandlers(SVGElement.prototype);
  if (typeof MathMLElement !== 'undefined') patchActivationHandlers(MathMLElement.prototype);
};

/**
 * Retire any gated ad listeners/handlers registered so far. Called before the
 * admin-managed ad code is replaced so old and new tags never stack popunders.
 */
export const invalidateAdListeners = (): void => {
  listenerGeneration += 1;
};

/** Re-exported for tests / selectors. */
export const AD_TRIGGER_ATTRIBUTE = TRIGGER_ATTR;
