/** WF-002 찾기 조건의 화면 이름(문구 원본은 copy). */
import { type IconName, t } from '@bitten/ui';
import type { TemplateFacet, TemplateKind, TemplateSort, TemplateTask } from './templateFilter';

export const KIND_LABEL: Record<TemplateKind, string> = {
  image: t('official.kind.image'),
  video: t('official.kind.video'),
  audio: t('official.kind.audio'),
  '3d': t('official.kind.model'),
  llm: t('official.kind.text'),
};
export const KIND_ICON: Record<TemplateKind, IconName> = {
  image: 'landscape',
  video: 'film',
  audio: 'wave',
  '3d': 'cube',
  llm: 'quill',
};
export const TASK_LABEL: Record<TemplateTask, string> = {
  text: t('official.task.text'),
  reference: t('official.task.reference'),
  edit: t('official.task.edit'),
  enhance: t('official.task.enhance'),
  control: t('official.task.control'),
};
export const SORT_LABEL: Record<TemplateSort, string> = {
  best: t('official.sort.best'),
  popular: t('official.sort.popular'),
  newest: t('official.sort.newest'),
  size: t('official.sort.size'),
  name: t('official.sort.name'),
};

/** 켠 조건 하나의 이름. 표에 없는 값(모델 계열 등)은 값 자체가 이름이다. */
const PICK_LABEL: Partial<Record<TemplateFacet, Readonly<Record<string, string>>>> = {
  kind: KIND_LABEL,
  runs: { local: t('official.runs.local'), api: t('official.runs.api') },
  ready: { ready: t('official.item.ready') },
  tasks: TASK_LABEL,
};
export const pickLabel = (facet: TemplateFacet, value: string) => PICK_LABEL[facet]?.[value] ?? value;
