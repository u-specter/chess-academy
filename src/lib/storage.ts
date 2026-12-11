/** Состояние хранилища браузера. На iPhone без persist() данные PWA могут быть вытеснены. */
export interface StorageStatus {
  readonly supported: boolean;
  readonly persisted: boolean | null;
  readonly usageBytes: number | null;
  readonly quotaBytes: number | null;
}

export async function readStorageStatus(nav: Navigator = navigator): Promise<StorageStatus> {
  const sm = nav.storage;
  if (!sm || typeof sm.persisted !== 'function') {
    return { supported: false, persisted: null, usageBytes: null, quotaBytes: null };
  }
  const [persisted, estimate] = await Promise.all([
    sm.persisted(),
    typeof sm.estimate === 'function' ? sm.estimate() : Promise.resolve<StorageEstimate>({}),
  ]);
  return {
    supported: true,
    persisted,
    usageBytes: estimate.usage ?? null,
    quotaBytes: estimate.quota ?? null,
  };
}

/** Просит браузер не вытеснять данные. Возвращает итог или null, если API нет. */
export async function requestPersist(nav: Navigator = navigator): Promise<boolean | null> {
  const sm = nav.storage;
  if (!sm || typeof sm.persist !== 'function') return null;
  return sm.persist();
}

export function isStandalone(win: Window = window): boolean {
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || win.matchMedia('(display-mode: standalone)').matches;
}
