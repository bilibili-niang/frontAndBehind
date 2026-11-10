/**
 * 用户角色分配
 * 左侧用户列表 + 右侧穿梭框为选中用户分配角色
 */
import { defineComponent, ref, onMounted, computed } from "vue";
import {
  Card,
  Transfer,
  Tag,
  Button,
  message,
  Spin,
  Empty,
} from "@pkg/ui";
import request from '../../../api/request'
import { reqResolve } from "@pkg/utils";
import { useSearchTable } from "../../../components/search-table";
import { getRoleList, getUserRoles, type Role } from "../../../api/permission";
import "./index.scss";

export default defineComponent({
  name: "UserRoleManagement",
  setup() {
    const loading = ref(false);

    // 用户角色分配相关
    const selectedUserId = ref<string>("");
    const userAssignedRoles = ref<Role[]>([]);
    const allRoles = ref<Role[]>([]);
    const targetKeys = ref<string[]>([]);

    // 加载角色列表（失败提示由 api 层 getRoleList 的 reqToast 提供）
    const loadRoles = async () => {
      const res = await getRoleList();
      const data = res?.getData() as any;
      const records = (data?.records || []) as Role[];
      allRoles.value = records.filter((r: Role) => r.status === 1);
    };

    onMounted(() => {
      loadRoles();
    });

    // 加载用户的角色（失败提示由 api 层 getUserRoles 的 reqToast 提供）
    const loadUserRoles = async (userId: string) => {
      loading.value = true;
      try {
        const res = await getUserRoles(userId);
        const list = (res?.getData() || []) as Role[];
        userAssignedRoles.value = list;
        targetKeys.value = list.map((r: Role) => r.id);
      } finally {
        loading.value = false;
      }
    };

    // 保存用户角色
    const saveUserRoles = async () => {
      if (!selectedUserId.value) {
        message.warning("请选择用户");
        return;
      }
      await reqResolve(
        request.post("/api/role/assign", {
          userId: selectedUserId.value,
          roleIds: targetKeys.value,
        }) as any
      ).reqToast({ successMsg: "保存用户角色成功", errorMsg: "保存用户角色失败" });
    };

    // 用户列表相关
    const { Table: UserTable } = useSearchTable({
      title: "用户列表",
      requestURL: "/api/user/list",
      table: {
        columns: [
          {
            title: "用户名",
            dataIndex: "userName",
            width: 120,
          },
          {
            title: "角色",
            dataIndex: "roles",
            width: 180,
            customRender: ({ text }: { text: Role[] | string | undefined }) => {
              // 后端约定 user.roles: Role[]；若为裸 roleId 字符串则降级展示
              const list: Role[] = Array.isArray(text)
                ? text
                : text
                  ? [{ id: text, displayName: text } as any]
                  : []
              if (list.length === 0) return <span>-</span>
              const visible = list.slice(0, 2)
              const remaining = list.length - 2
              return (
                <span>
                  {visible.map((r) => (
                    <Tag color="blue">{r.displayName}</Tag>
                  ))}
                  {remaining > 0 && <Tag color="default">+{remaining}</Tag>}
                </span>
              )
            },
          },
          {
            title: "手机号",
            dataIndex: "phoneNumber",
            width: 120,
          },
          {
            title: "状态",
            dataIndex: "status",
            width: 80,
            customRender: ({ text }: { text: number }) => {
              return (
                <Tag color={text === 1 ? "success" : "default"}>
                  {text === 1 ? "启用" : "禁用"}
                </Tag>
              );
            },
          },
        ],
        rowSelection: {
          type: "radio",
          onChange: (_selectedRowKeys: any, selectedRows: any[]) => {
            if (selectedRows.length > 0) {
              selectedUserId.value = selectedRows[0].id;
              loadUserRoles(selectedRows[0].id);
            }
          },
        },
      },
    });

    // Transfer 数据源
    const roleTransferData = computed(() => {
      return allRoles.value.map((role: Role) => ({
        key: role.id,
        title: role.displayName,
        description: role.description || role.name,
      }));
    });

    return () => (
      <Card class="user-role-card">
        <Spin spinning={loading.value}>
          <div class="user-role-page">
            {/* 用户列表 - 左侧固定宽度或自适应 */}
            <div class="user-role-left">
              {/* 使用 SearchTable 组件，确保它能自适应高度 */}
              <div class="user-role-table-wrap">
                <UserTable />
              </div>
            </div>

            {/* 角色分配 - 右侧 */}
            <div class="user-role-right">
              <h3 class="user-role-title">
                分配角色{" "}
                {selectedUserId.value ? (
                  <Tag color="blue">已选择用户</Tag>
                ) : (
                  <Tag>请选择左侧用户</Tag>
                )}
              </h3>
              {selectedUserId.value ? (
                <div class="user-role-transfer">
                  <Transfer
                    dataSource={roleTransferData.value}
                    titles={["可选角色", "已分配角色"]}
                    targetKeys={targetKeys.value}
                    onChange={(keys: any) => {
                      targetKeys.value = keys;
                    }}
                    render={(item: any) => item.title}
                  />
                  <div class="user-role-action">
                    <Button
                      type="primary"
                      onClick={saveUserRoles}
                      disabled={!selectedUserId.value}
                      size="large"
                    >
                      保存用户角色配置
                    </Button>
                  </div>
                </div>
              ) : (
                <div class="user-role-empty">
                  <Empty description="请先在左侧列表中选择一个用户进行分配" />
                </div>
              )}
            </div>
          </div>
        </Spin>
      </Card>
    );
  },
});
