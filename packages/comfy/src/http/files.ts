// 엔진 input/·output/ 이미지 파일.
import type { ComfyPort, ImageRef } from '@bitten/domain';
import type { ComfyClient } from './client.ts';

export function createFiles(client: ComfyClient): Pick<ComfyPort, 'upload' | 'inputExists' | 'image'> {
  return {
    async upload(bytes: Uint8Array, name: string): Promise<string> {
      const form = new FormData();
      form.set('image', new Blob([bytes as Uint8Array<ArrayBuffer>]), name);
      form.set('subfolder', 'bitten');
      form.set('type', 'input');
      form.set('overwrite', 'true');
      const res = await client.ok('/upload/image', { method: 'POST', body: form });
      const data = (await res.json()) as { name: string; subfolder?: string };
      return data.subfolder ? `${data.subfolder}/${data.name}` : data.name;
    },

    async inputExists(name: string): Promise<boolean> {
      const slash = name.lastIndexOf('/');
      const q = new URLSearchParams({
        type: 'input',
        filename: slash >= 0 ? name.slice(slash + 1) : name,
        ...(slash >= 0 ? { subfolder: name.slice(0, slash) } : {}),
      });
      const res = await client.request(`/view?${q}`);
      return res.ok;
    },

    async image(ref: ImageRef): Promise<Uint8Array> {
      const q = new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type });
      const res = await client.ok(`/view?${q.toString()}`);
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}
