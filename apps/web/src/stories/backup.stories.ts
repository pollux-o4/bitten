import BackupPanel from '../views/BackupPanel.vue';

const meta = {
  title: 'App/방장/설정/일반/백업',
  component: BackupPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'BAK-001' },
};

export default meta;

export const Empty = {
  args: { initialState: 'idle' },
};

export const Progress = {
  args: { initialState: 'progress' },
};

export const Done = {
  args: {
    initialState: 'done',
    initialResult: { added: 1238, skipped: 2, customs: 8 },
  },
};

export const ErrorState = {
  args: { initialState: 'error' },
};
