import { onUnmounted, ref, type Ref } from 'vue';
import type { SpaceSyncEngine } from '@vork-stack/space-client';

export function useLiveQuery<T>(
  engine: SpaceSyncEngine,
  queryFn: () => Promise<T>,
  initialValue: T,
): { data: Ref<T>; loading: Ref<boolean>; refresh: () => Promise<void> } {
  const data = ref<T>(initialValue) as Ref<T>;
  const loading = ref<boolean>(true);

  async function refresh(): Promise<void> {
    loading.value = true;
    try {
      data.value = await queryFn();
    } finally {
      loading.value = false;
    }
  }

  void refresh();
  const stop = engine.subscribe(() => {
    void refresh();
  });

  onUnmounted(() => {
    stop();
  });

  return { data, loading, refresh };
}
