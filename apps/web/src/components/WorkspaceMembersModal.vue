<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { VAvatar, VBadge, VButton, VIcon, VInput, VModal, useToast } from 'vork-ui';
import { useAuthStore } from '@/store/auth-store';
import { useWorkspaceStore } from '@/store/workspace-store';

export interface IWorkspaceMembersModalProps {
  open: boolean;
}

const props = defineProps<IWorkspaceMembersModalProps>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const auth = useAuthStore();
const workspaceStore = useWorkspaceStore();
const toast = useToast();

const identifier = ref('');
const newMemberRole = ref<'member' | 'admin'>('member');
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
  if (role === 'owner') return '拥有者';
  if (role === 'admin') return '管理员';
  return '成员';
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
    toast.success(`已将 ${value} 加入工作区`);
  } catch (err) {
    errorMessage.value = getErrorText(err, '添加成员失败，请确认用户名或邮箱是否存在');
  } finally {
    submittingMember.value = false;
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
      role: 'member',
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
        当前处于本地离线演示模式。请切换并登录 <strong>Vork Server</strong> 账号，即可邀请其他协作者加入同一工作区并实时共享光标与编辑内容。
      </p>
    </div>

    <div v-else class="vs-members">
      <p v-if="errorMessage" class="vs-members__error">{{ errorMessage }}</p>

      <section v-if="workspaceStore.canManageMembers" class="vs-members__section">
        <div class="vs-members__section-title">按用户名或邮箱直接添加</div>
        <form class="vs-members__add-row" @submit.prevent="handleAddMember">
          <v-input
            v-model="identifier"
            placeholder="输入 Vork Server 用户名或邮箱，如 alice"
            class="vs-members__input"
          />
          <select v-model="newMemberRole" class="vs-members__select" aria-label="成员角色">
            <option value="member">普通成员</option>
            <option value="admin">管理员</option>
          </select>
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
          <span class="vs-members__hint">
            当前在线 {{ workspaceStore.presence.length }} 个会话
          </span>
        </div>

        <ul class="vs-members__list">
          <li v-for="member in workspaceStore.members" :key="member.userId" class="vs-members__item">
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
                  <span v-if="member.userId === auth.user?.id" class="vs-members__self">（我）</span>
                </span>
                <span class="vs-members__item-sub">
                  @{{ member.username }}
                  <template v-if="member.email"> · {{ member.email }}</template>
                </span>
              </div>
            </div>

            <div class="vs-members__item-right">
              <v-badge :tone="member.role === 'owner' ? 'accent' : 'default'">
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
          <v-button
            variant="secondary"
            size="sm"
            icon="plus"
            :loading="creatingInvite"
            @click="handleCreateInvite"
          >
            生成新邀请码
          </v-button>
        </div>

        <div v-if="workspaceStore.invites.length === 0" class="vs-members__empty">
          暂无有效邀请码，点击右上角「生成新邀请码」后发给协作者即可加入同一空间。
        </div>

        <ul v-else class="vs-members__invite-list">
          <li
            v-for="invite in workspaceStore.invites"
            :key="invite.code"
            class="vs-members__invite-item"
          >
            <div class="vs-members__invite-code-wrap">
              <code class="vs-members__invite-code">{{ invite.code }}</code>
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
      <v-button variant="secondary" @click="emit('update:open', false)">关闭</v-button>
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
  height: 34px;
  padding: 0 8px;
  border-radius: $radius-md;
  border: 1px solid $color-border;
  background: $color-bg-surface;
  color: $color-text-primary;
  font-size: 12.5px;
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
</style>
