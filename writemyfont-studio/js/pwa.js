/**
 * WriteMyFont Studio — PWA & Install Manager (pwa.js)
 * Handles:
 * - Service Worker registration & versioned update toast
 * - Online / Offline network status monitoring
 * - beforeinstallprompt for Android Chrome / Windows Chrome / Edge
 * - iPad / iPhone Safari detection & Share → Add to Home Screen guide
 * - Cache clearing utility
 */

import { loadPwaPrefs, savePwaPrefs } from './storage.js';

let deferredPrompt = null;
let swRegistration = null;

export function detectPlatform() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isSafari = /safari/.test(ua) && !/chrome|crios|fxios|edgios/.test(ua);
  const isAndroid = /android/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  const isInApp = /fban|fbav|instagram|line|threads/.test(ua);

  return { isIOS, isIPadOS, isSafari, isAndroid, isStandalone, isInApp };
}

export function canPromptNativeInstall() {
  return Boolean(deferredPrompt);
}

export async function triggerNativeInstall() {
  if (!deferredPrompt) return { outcome: 'unavailable' };
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return choice;
}

export function initPWA({ onUpdateAvailable, onOnlineChange, onInstallReady, onShowInstallBanner }) {
  const notifyOnline = onOnlineChange || (() => {});
  const notifyUpdate = onUpdateAvailable || (() => {});
  const notifyInstallReady = onInstallReady || (() => {});
  const notifyBanner = onShowInstallBanner || (() => {});

  // Network status
  notifyOnline(navigator.onLine);
  window.addEventListener('online', () => notifyOnline(true));
  window.addEventListener('offline', () => notifyOnline(false));

  // Android / Desktop install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notifyInstallReady(true);

    const prefs = loadPwaPrefs();
    if (!prefs.dismissedInstall) {
      notifyBanner({ mode: 'native' });
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notifyInstallReady(false);
    savePwaPrefs({ dismissedInstall: true, dismissedAt: Date.now() });
  });

  // iPad / iPhone Safari install hint (no beforeinstallprompt support on iOS)
  const plat = detectPlatform();
  if (!plat.isStandalone && plat.isIOS && plat.isSafari) {
    const prefs = loadPwaPrefs();
    if (!prefs.dismissedInstall) {
      setTimeout(() => notifyBanner({ mode: 'ios' }), 1800);
    }
  }

  // Register Service Worker
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => {
        swRegistration = reg;

        if (reg.waiting) {
          notifyUpdate(reg);
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate(reg);
            }
          });
        });
      })
      .catch((err) => {
        console.warn('[pwa] Service Worker registration failed:', err);
      });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
}

export function applyServiceWorkerUpdate() {
  if (swRegistration && swRegistration.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  } else {
    window.location.reload();
  }
}

export async function clearAllCaches() {
  const deleted = [];
  if ('caches' in window) {
    const keys = await caches.keys();
    for (const k of keys) {
      await caches.delete(k);
      deleted.push(k);
    }
  }
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const r of regs) {
      await r.unregister();
    }
  }
  return deleted;
}
