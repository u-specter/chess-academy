/**
 * Список пакетов, код которых входит в приложение: licenses.json рядом с index.html.
 * Файл пишет сборка (scripts/licenses-plugin.ts); в режиме разработки его нет.
 */
export interface ShippedPackage {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Разбирает licenses.json. Что угодно другое (например, index.html вместо файла) — ошибка с русским текстом. */
export function parsePackages(data: unknown): ShippedPackage[] {
  if (!Array.isArray(data)) throw new Error('файл списка библиотек повреждён');
  return data.map((item: unknown, i) => {
    const o = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    if (!isText(o.name) || !isText(o.version) || !isText(o.license)) {
      throw new Error(`файл списка библиотек повреждён (запись ${i + 1})`);
    }
    return { name: o.name, version: o.version, license: o.license };
  });
}

export async function loadPackages(fetcher: typeof fetch = fetch): Promise<ShippedPackage[]> {
  const res = await fetcher('./licenses.json');
  if (!res.ok) throw new Error(`файл списка библиотек не найден (${res.status})`);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    // Без сборки сервер отдаёт index.html вместо JSON
    throw new Error('список библиотек есть только в собранном приложении');
  }
  return parsePackages(data);
}
