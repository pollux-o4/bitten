// SHARE-001 방장에게 부탁하기(새 링크·첫 초대): 문장을 공유 시트로, 없으면 복사. 복사됐는지만 화면이 안다.
import { ref } from 'vue';
import { shareOrCopy } from './clipboard';

export function useAsk(text: () => string) {
  const copied = ref(false);
  const ask = async () => {
    copied.value = (await shareOrCopy(text())) === 'copied';
  };
  return { copied, ask };
}
