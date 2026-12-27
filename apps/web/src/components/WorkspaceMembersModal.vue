<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  VAvatar,
  VBadge,
  VButton,
  VIcon,
  VInput,
  VModal,
  VSelect,
  useToast,
  type VSelectOption,
} from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IWorkspaceMembersModalProps {
  open: boolean;
}

const props = defineProps<IWorkspaceMembersModalProps>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  'open-join': [];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const toast = useToast();

const identifier = ref('');
const newMemberRole = ref<'editor' | 'viewer'>('editor');
const newInviteRole = ref<'editor' | 'viewer'>('editor');
const roleOptions: readonly VSelectOption[] = [
  { label: '可编辑', value: 'editor' },
  { label: '仅浏览', value: 'viewer' },
];
const submittingMember = ref(false);
const creatingInvite = ref(false);
const errorMessage = ref('');

const onlineUserIds = computed<Set<number>>(
  () => new Set(workspaceStore.presence.map((p) => p.userId)),
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      errorMessage.value = '';
      if (!auth.offlineMode) {
        void workspaceStore.engine.refreshMembers();
        if (workspaceStore.canManageMembers) {
          void workspaceStore.loadInvites();
        }
      }
    }
  },
);

function getRoleLabel(role: string): string {
  if (role === 'owner') return '创建者';
  if (role === 'viewer') return '仅浏览';
  return '可编辑';
}

function getErrorText(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
  return axiosErr?.response?.data?.message || axiosErr?.message || fallback;
}

async function handleAddMember(): Promise<void> {
  const value = identifier.value.trim();
  if (!value) return;
  submittingMember.value = true;
  errorMessage.value = '';
  try {
    await workspaceStore.addMemberByIdentifier(value, newMemberRole.value);
    identifier.value = '';
    toast.success(`已将 ${value} 加入工作区（${getRoleLabel(newMemberRole.value)}）`);
  } catch (err) {
    errorMessage.value = getErrorText(err, '添加成员失败，请确认用户名或邮箱是否存在');
  } finally {
    submittingMember.value = false;
  }
}

async function handleChangeMemberRole(
  userId: number,
  displayName: string,
  nextRole: string | number | null,
): Promise<void> {
  const role = nextRole === 'viewer' ? 'viewer' : 'editor';
  errorMessage.value = '';
  try {
    await workspaceStore.updateMemberRole(userId, role);
    toast.success(`已将「${displayName}」权限调整为${getRoleLabel(role)}`);
  } catch (err) {
    errorMessage.value = getErrorText(err, '调整成员权限失败');
  }
}

async function handleRemoveMember(userId: number, displayName: string): Promise<void> {
  try {
    await workspaceStore.removeWorkspaceMember(userId);
    toast.info(userId === auth.user?.id ? '已退出该工作区' : `已移除成员「${displayName}」`);
  } catch (err) {
    errorMessage.value = getErrorText(err, '移除成员失败');
  }
}

async function handleCreateInvite(): Promise<void> {
  creatingInvite.value = true;
  errorMessage.value = '';
  try {
    const invite = await workspaceStore.createWorkspaceInvite({
      role: newInviteRole.value,
      maxUses: 0,
      expiresInHours: 168,
    });
    await copyCode(invite.code);
  } catch (err) {
    errorMessage.value = getErrorText(err, '生成邀请码失败');
  } finally {
    creatingInvite.value = false;
  }
}

async function handleRevokeInvite(code: string): Promise<void> {
  try {
    await workspaceStore.revokeWorkspaceInvite(code);
    toast.info(`已撤销邀请码 ${code}`);
  } catch (err) {
    errorMessage.value = getErrorText(err, '撤销邀请码失败');
  }
}

async function copyCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    toast.success(`已复制邀请码 ${code}，发给协作者即可加入`);
  } catch {
    toast.info(`邀请码：${code}`);
  }
}
</script>

<template>
  <v-modal
    :open="open"
    title="成员与多人协作邀请"
    width="560px"
    @update:open="emit('update:open', $event)"
  >
    <div v-if="auth.offlineMode" class="vs-members__offline">
      <v-icon name="info" :size="18" />
      <p>
        当前处于离线演示模式。请切换并登录账号，即可邀请其他协作者加入同一工作区并实时共享光标与编辑内容。
      </p>
    </div>

    <div v-else class="vs-members">
      <p v-if="errorMessage" class="vs-members__error">{{ errorMessage }}</p>

      <section v-if="workspaceStore.canManageMembers" class="vs-members__section">
        <div class="vs-members__section-title">按用户名或邮箱直接添加</div>
        <form class="vs-members__add-row" @submit.prevent="handleAddMember">
          <v-input
            v-model="identifier"
            placeholder="输入用户名或邮箱，如 alice"
            class="vs-members__input"
          />
          <v-select
            :model-value="newMemberRole"
            :options="roleOptions"
            size="sm"
            class="vs-members__select"
            @update:model-value="newMemberRole = $event === 'viewer' ? 'viewer' : 'editor'"
          />
          <v-button
            type="submit"
            variant="primary"
            size="sm"
            :loading="submittingMember"
            :disabled="!identifier.trim()"
          >
            添加
          </v-button>
        </form>
      </section>

      <section class="vs-members__section">
        <div class="vs-members__section-head">
          <span class="vs-members__section-title">
            工作区成员 ({{ workspaceStore.members.length }})
          </span>
          <span class="vs-members__hint"> 当前在线 {{ onlineUserIds.size }} 人 </span>
        </div>

        <ul class="vs-members__list">
          <li
            v-for="member in workspaceStore.members"
            :key="member.userId"
            class="vs-members__item"
          >
            <div class="vs-members__item-left">
              <v-avatar
                :name="member.displayName || member.username"
                :color="member.color"
                size="sm"
                :status="onlineUserIds.has(member.userId) ? 'online' : 'offline'"
              />
              <div class="vs-members__item-meta">
                <span class="vs-members__item-name">
                  {{ member.displayName || member.username }}
                  <span v-if="member.userId === auth.user?.id" class="vs-members__self"
                    >（我）</span
                  >
                </span>
                <span class="vs-members__item-sub">
                  @{{ member.username }}
                  <template v-if="member.email"> · {{ member.email }}</template>
                </span>
              </div>
            </div>

            <div class="vs-members__item-right">
              <v-select
                v-if="workspaceStore.canManageMembers && member.role !== 'owner'"
                :model-value="member.role === 'viewer' ? 'viewer' : 'editor'"
                :options="roleOptions"
                size="sm"
                class="vs-members__role-select"
                @update:model-value="
                  handleChangeMemberRole(
                    member.userId,
                    member.displayName || member.username,
                    $event,
                  )
                "
              />
              <v-badge
                v-else
                :tone="
                  member.role === 'owner'
                    ? 'accent'
                    : member.role === 'viewer'
                      ? 'warning'
                      : 'default'
                "
              >
                {{ getRoleLabel(member.role) }}
              </v-badge>
              <v-button
                v-if="
                  member.role !== 'owner' &&
                  (workspaceStore.canManageMembers || member.userId === auth.user?.id)
                "
                variant="ghost"
                size="sm"
                @click="handleRemoveMember(member.userId, member.displayName || member.username)"
              >
                {{ member.userId === auth.user?.id ? '退出' : '移除' }}
              </v-button>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="workspaceStore.canManageMembers" class="vs-members__section">
        <div class="vs-members__section-head">
          <span class="vs-members__section-title">邀请码加入（7 天有效）</span>
          <div class="vs-members__invite-create">
            <v-select
              :model-value="newInviteRole"
              :options="roleOptions"
              size="sm"
              class="vs-members__role-select"
              @update:model-value="newInviteRole = $event === 'viewer' ? 'viewer' : 'editor'"
            />
            <v-button
              variant="secondary"
              size="sm"
              icon="plus"
              :loading="creatingInvite"
              @click="handleCreateInvite"
            >
              生成邀请码
            </v-button>
          </div>
        </div>

        <div v-if="workspaceStore.invites.length === 0" class="vs-members__empty">
          暂无有效邀请码，选择「可编辑」或「仅浏览」权限后生成邀请码发给协作者即可加入同一空间。
        </div>

        <ul v-else class="vs-members__invite-list">
          <li
            v-for="invite in workspaceStore.invites"
            :key="invite.code"
            class="vs-members__invite-item"
          >
            <div class="vs-members__invite-code-wrap">
              <div class="vs-members__invite-code-row">
                <code class="vs-members__invite-code">{{ invite.code }}</code>
                <v-badge :tone="invite.role === 'viewer' ? 'warning' : 'success'">
                  {{ getRoleLabel(invite.role) }}
                </v-badge>
              </div>
              <span class="vs-members__invite-meta">
                已使用 {{ invite.usedCount }} 次
                <template v-if="invite.maxUses > 0"> / {{ invite.maxUses }}</template>
                · 创建者 {{ invite.creatorName }}
              </span>
            </div>
            <div class="vs-members__invite-actions">
              <v-button variant="ghost" size="sm" @click="copyCode(invite.code)">复制</v-button>
              <v-button variant="ghost" size="sm" @click="handleRevokeInvite(invite.code)">
                撤销
              </v-button>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <template #footer>
      <div class="vs-members__footer">
        <v-button
          v-if="!auth.offlineMode"
          variant="ghost"
          icon="plus"
          @click="
            emit('update:open', false);
            emit('open-join');
          "
        >
          输入邀请码加入其他空间
        </v-button>
        <v-button variant="secondary" @click="emit('update:open', false)">关闭</v-button>
      </div>
    </template>
  </v-modal>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

.vs-members {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.vs-members__offline {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border-radius: $radius-md;
  background: $color-bg-elevated;
  color: $color-text-secondary;
  font-size: 13px;
  line-height: 1.6;

  p {
    margin: 0;
  }
}

.vs-members__error {
  margin: 0;
  padding: 8px 12px;
  border-radius: $radius-sm;
  background: rgba(220, 38, 38, 0.08);
  color: #dc2626;
  font-size: 12.5px;
}

.vs-members__section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vs-members__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.vs-members__section-title {
  font-size: 12.5px;
  font-weight: 600;
  color: $color-text-secondary;
}

.vs-members__hint {
  font-size: 11.5px;
  color: $color-text-muted;
}

.vs-members__add-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.vs-members__input {
  flex: 1;
}

.vs-members__select {
  width: 112px;
  flex-shrink: 0;
}

.vs-members__role-select {
  width: 96px;
  flex-shrink: 0;
}

.vs-members__invite-create {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vs-members__invite-code-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vs-members__list,
.vs-members__invite-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 210px;
  overflow-y: auto;
}

.vs-members__item,
.vs-members__invite-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: $radius-md;
  border: 1px solid $color-border-subtle;
  background: $color-bg-surface;
}

.vs-members__item-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.vs-members__item-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.vs-members__item-name {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.vs-members__self {
  font-weight: 400;
  color: $color-text-muted;
}

.vs-members__item-sub {
  font-size: 11.5px;
  color: $color-text-muted;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vs-members__item-right,
.vs-members__invite-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.vs-members__invite-code-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.vs-members__invite-code {
  font-family: var(--vk-font-mono);
  font-size: 13px;
  font-weight: 600;
  color: $color-accent;
}

.vs-members__invite-meta {
  font-size: 11.5px;
  color: $color-text-muted;
}

.vs-members__empty {
  padding: 12px;
  border-radius: $radius-md;
  border: 1px dashed $color-border;
  font-size: 12.5px;
  color: $color-text-muted;
  text-align: center;
}

.vs-members__footer {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
