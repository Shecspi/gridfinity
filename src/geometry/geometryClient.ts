import type { ExportDims } from '../domain/export';
import type {
  BinDims,
  ExportResponse,
  GeometryRequest,
  GeometryResponse,
  PreviewResponse,
} from './protocol';

export interface ExportRequestPlan {
  files: Array<{ name: string; dims: ExportDims }>;
  archiveName: string;
  single: boolean;
}

interface PendingRequest {
  resolve: (response: GeometryResponse) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let requestCounter = 0;
const pending = new Map<number, PendingRequest>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<GeometryResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    request.resolve(response);
  };
  worker.onerror = (event) => {
    const error = new Error(event.message || 'Ошибка модуля геометрии');
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function send(request: GeometryRequest): Promise<GeometryResponse> {
  let target: Worker;
  try {
    target = getWorker();
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject });
    target.postMessage(request);
  });
}

export async function requestPreview(dims: BinDims): Promise<PreviewResponse> {
  requestCounter += 1;
  const response = await send({ id: requestCounter, type: 'preview', dims });
  if (!response.ok) throw new Error(response.error);
  if (response.type !== 'preview') throw new Error('Неожиданный ответ модуля геометрии');
  return response;
}

export async function requestExport(plan: ExportRequestPlan): Promise<ExportResponse> {
  requestCounter += 1;
  const response = await send({ id: requestCounter, type: 'export', ...plan });
  if (!response.ok) throw new Error(response.error);
  if (response.type !== 'export') throw new Error('Неожиданный ответ модуля геометрии');
  return response;
}
