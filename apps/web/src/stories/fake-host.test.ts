// 가짜 host 응답이 실제 계약(contracts 스키마)을 지키는지. 어긋나면 Storybook이 실제와 다른 화면을 보여 준다.
import {
  API,
  AssetDto,
  AssetListItemDto,
  AssistSettingsDto,
  CustomDto,
  DiscoveredEngineDto,
  EngineConfigDto,
  EngineDto,
  HealthDto,
  JobDto,
  MemberShelfDto,
  ModelFilePageDto,
  ModelKindDto,
  PlanDto,
  RemoteDto,
  SpaceDto,
  StorageDto,
  WorkflowDto,
} from '@bitten/contracts';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { ROUTES, SCENARIOS } from './fake-host';

const SCHEMAS: Record<keyof typeof ROUTES, v.GenericSchema> = {
  [API.health]: HealthDto,
  [API.engines]: v.array(EngineConfigDto),
  [API.memberEngines]: v.array(EngineDto),
  [API.discover]: v.array(DiscoveredEngineDto),
  [API.workflows]: v.array(WorkflowDto),
  [API.customs]: v.array(CustomDto),
  [API.jobs]: v.array(JobDto),
  [API.assets]: v.array(AssetListItemDto),
  [API.storage]: StorageDto,
  [API.space]: SpaceDto,
  [API.remote]: RemoteDto,
  [API.plan]: PlanDto,
  [API.assist]: AssistSettingsDto,
  [API.modelKinds]: v.array(ModelKindDto),
  [API.modelFiles]: ModelFilePageDto,
  // 참여자 DTO는 contracts에 인터페이스만 있어 모양만 맞춘다(MemberMeDto·MemberWorkflowDto).
  [API.memberMe]: v.object({ name: v.string() }),
  [API.memberWorkflows]: v.array(v.object({ id: v.string(), name: v.string(), exposed: v.array(v.string()) })),
  [API.memberJobs]: v.array(JobDto),
  [API.memberShelf]: MemberShelfDto,
};

describe('UI-001 가짜 host는 계약을 지킨다', () => {
  it.each(SCENARIOS.filter((s) => s !== 'offline'))('ui_001_fake_contract: %s', (s) => {
    for (const [path, route] of Object.entries(ROUTES)) {
      const body = route(s);
      if (body === undefined) continue; // 이 시나리오에서 실패(404)하는 경로
      const r = v.safeParse(SCHEMAS[path as keyof typeof ROUTES], body);
      expect(r.issues?.map((i) => `${path}: ${i.message}`) ?? []).toEqual([]);
    }
  });
});
