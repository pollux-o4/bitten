// SHARE-003 방장 포트: 전역 스토어와 api를 GenPort 모양으로. 방장 묶음(App)만 import한다(참가자 묶음 경계: guest-no-owner).
import { promptOverridden } from '@bitten/contracts';
import { computed } from 'vue';
import CustomAdd from '../views/CustomAdd.vue';
import CustomSetup from '../views/CustomSetup.vue';
import ImageOptionField from '../views/ImageOptionField.vue';
import { api } from './api';
import { engineChoice, type GenPort } from './gen-port';
import { useProLock } from './plan';
import { useBitten } from './store';
import { active, details, engineLabel, state } from './store/state';

/** 방장: 전역 스토어와 api 그대로. 홈 여러 칸이 고른 엔진을 함께 보도록 App이 하나만 만들어 꽂는다. */
export const ownerGen = (): GenPort => {
  const { detail, runCustom } = useBitten();
  const engines = computed(() => state.health?.engines ?? []);
  // LIC-002: 여러 엔진은 Pro. 잠겼으면 첫 엔진만 고를 수 있다(host 402 전에 막는다).
  const locked = useProLock('multiEngine');
  const pickable = computed(() => (locked.value ? engines.value.slice(0, 1) : engines.value));
  return {
    role: 'owner',
    loaded: computed(() => state.loaded),
    engines,
    ram: computed(() => state.health?.ram),
    jobs: computed(() => state.jobs),
    active,
    pictures: computed(() =>
      state.assets.map((a) => ({
        id: a.id,
        prompt: a.prompt,
        src: api.fileUrl(a.id),
        thumb: api.fileUrl(a.id, 'thumb'),
        ...(a.width && a.height ? { ratio: a.width / a.height } : {}),
      })),
    ),
    engineLabel,
    previewUrl: api.previewUrl,
    failText: (j) => j.error ?? '',
    customs: computed(() => state.customs),
    options: (w) => details.get(w)?.options,
    overridden: (c) => promptOverridden(details.get(c.workflow)?.options ?? [], c.exposed, c.values),
    load: detail,
    run: runCustom,
    pickable,
    engine: engineChoice(pickable),
    error: computed(() => state.error),
    space: api.space,
    imageField: ImageOptionField,
    editors: { add: CustomAdd, setup: CustomSetup },
  };
};
