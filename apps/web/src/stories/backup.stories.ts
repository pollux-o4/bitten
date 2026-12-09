import BackupPanel from '../views/BackupPanel.vue';

const meta = {
  title: 'Views/BackupPanel',
  component: BackupPanel,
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
