import axios from 'axios';

export interface ISpaceAssetUploadResult {
  id: string;
  key: string;
  url: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

interface IEnvelope<T> {
  data?: T;
}

const assetsHttp = axios.create({
  baseURL: '/api/v1',
  timeout: 30_000,
});

function unwrap<T>(payload: IEnvelope<T> | T): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as T;
}

export async function uploadSpaceImage(options: {
  workspaceId: string;
  documentId: string;
  file: File;
  token: string;
}): Promise<ISpaceAssetUploadResult> {
  const form = new FormData();
  form.set('file', options.file, options.file.name || 'image.png');
  form.set('documentId', options.documentId);
  form.set('folder', 'img');

  const res = await assetsHttp.post<IEnvelope<ISpaceAssetUploadResult>>(
    `/space/workspaces/${encodeURIComponent(options.workspaceId)}/assets`,
    form,
    {
      headers: {
        Authorization: `Bearer ${options.token}`,
      },
    },
  );
  return unwrap(res.data);
}
