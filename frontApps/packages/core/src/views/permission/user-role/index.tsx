// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（8 处 TS2322 报错），统一在 ui 库重构时再放开
/**
 * 用户角色与权限管理
 * 包含两个 Tab：
 * 1. 用户角色分配 - 为用户分配角色
 * 2. 角色权限管理 - 管理角色的权限
 */
import { defineComponent, ref, onMounted, computed } from "vue";
import {
  Tabs,
  TabPane,
  Card,
  Transfer,
  Table,
  Tag,
  Button,
  message,
  Spin,
  Empty,
} from "@pkg/ui";
import { request } from "@pkg/core";
import { reqResolve } from "@pkg/utils";
import { useSearchTable } from "../../../components/search-table";
import {
  type Role,
  type Permission,
} from "../../../api/permission";
import "./index.scss";

export default defineComponent({
  name: "UserRoleManagement",
  setup() {
    const activeTab = ref("user-role");
    const loading = ref(false);

    // 用户角色分配相关
    const selectedUserId = ref<string>("");
    const userAssignedRoles = ref<Role[]>([]);
    const allRoles = ref<Role[]>([]);
    const targetKeys = ref<string[]>([]);

    // 角色权限相关
    const selectedRoleId = ref<string>("");
    const roleAssignedPermissions = ref<Permission[]>([]);
    const allPermissions = ref<Permission[]>([]);
    const permissionTargetKeys = ref<string[]>([]);

    // 加载数据
    const loadRoles = async () => {
      // 后端 /api/role/list 响应包了一层: { code, success, msg, data: { records, total, ... } }
      // 通过 request 直接调用以便 reqResolve 能正确识别 success 字段
      const res = await reqResolve<{ records: Role[]; total: number; current: number; size: number; pages: number }>(
        request.get("/api/role/list") as any
      )
      const data = res.getData() as any
      const records = (data?.records || []) as Role[]
      allRoles.value = records.filter((r: Role) => r.status === 1)
    };

    const loadPermissions = async () => {
      const res = await reqResolve<Permission[]>(
        request.get("/api/permission/list") as any
      )
      const data = res.getData() as any
      const records = (Array.isArray(data) ? data : (data?.records || [])) as Permission[]
      allPermissions.value = records.filter((p: Permission) => p.status === 1)
    };

    onMounted(() => {
      loadRoles();
      loadPermissions();
    });

    // 加载用户的角色
    const loadUserRoles = async (userId: string) => {
      loading.value = true;
      try {
        // getUserRoles 返回的是裸数组（未包 success），保留 try/catch
        const res = await request.get<any>(`/api/role/user/${userId}`);
        const list = (Array.isArray(res) ? res : (res?.data || [])) as Role[];
        userAssignedRoles.value = list;
        targetKeys.value = list.map((r: Role) => r.id);
      } catch (err) {
        message.error("获取用户角色失败");
      } finally {
        loading.value = false;
      }
    };

    // 加载角色的权限
    const loadRolePerms = async (roleId: string) => {
      loading.value = true;
      try {
        const res = await request.get<any>(`/api/role/permission/${roleId}`);
        const list = (Array.isArray(res) ? res : (res?.data || [])) as Permission[];
        roleAssignedPermissions.value = list;
        permissionTargetKeys.value = list.map((p: Permission) => p.id);
      } catch (err) {
        message.error("获取角色权限失败");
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

    // 保存角色权限
    const saveRolePermissions = async () => {
      if (!selectedRoleId.value) {
        message.warning("请选择角色");
        return;
      }
      await reqResolve(
        request.post("/api/role/permission", {
          roleId: selectedRoleId.value,
          permissionIds: permissionTargetKeys.value,
        }) as any
      ).reqToast({ successMsg: "保存角色权限成功", errorMsg: "保存角色权限失败" });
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

    // 角色选择变化
    const handleRoleRowClick = (record: Role) => {
      selectedRoleId.value = record.id;
      loadRolePerms(record.id);
    };

    // Transfer 数据源
    const roleTransferData = computed(() => {
      return allRoles.value.map((role: Role) => ({
        key: role.id,
        title: role.displayName,
        description: role.description || role.name,
      }));
    });

    const permissionTransferData = computed(() => {
      return allPermissions.value.map((perm: Permission) => ({
        key: perm.id,
        title: perm.displayName,
        description: `${perm.resource}:${perm.action}`,
      }));
    });

    return () => (
      <Card class="user-role-card">
        <Tabs v-model:activeKey={activeTab.value}>
          {/* Tab 1: 用户分配 */}
          <TabPane key="user-role" tab="用户分配">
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
          </TabPane>

          {/* Tab 2: 权限管理 */}
          <TabPane key="role-permission" tab="权限管理">
            <Spin spinning={loading.value}>
              <div class="user-role-page">
                {/* 角色列表 */}
                <div class="perm-role-list">
                  <h3 class="user-role-title">角色列表</h3>
                  <div class="user-role-table-wrap">
                    <Table
                      columns={[
                        {
                          title: "角色名称",
                          dataIndex: "displayName",
                        },
                      ]}
                      dataSource={allRoles.value}
                      rowKey="id"
                      size="small"
                      onRow={(record: Role) => ({
                        onClick: () => handleRoleRowClick(record),
                        class:
                          selectedRoleId.value === record.id
                            ? "clickable-row selected"
                            : "clickable-row",
                      })}
                      pagination={false}
                    />
                  </div>
                </div>

                {/* 权限分配 */}
                <div class="user-role-right">
                  <h3 class="user-role-title">
                    分配权限{" "}
                    {selectedRoleId.value ? (
                      <Tag color="blue">已选择角色</Tag>
                    ) : (
                      <Tag>请选择左侧角色</Tag>
                    )}
                  </h3>
                  {selectedRoleId.value ? (
                    <div class="user-role-transfer">
                      <Transfer
                        dataSource={permissionTransferData.value}
                        titles={["可选权限", "已分配权限"]}
                        targetKeys={permissionTargetKeys.value}
                        onChange={(keys: any) => {
                          permissionTargetKeys.value = keys;
                        }}
                        render={(item: any) => item.title}
                        showSearch
                      />
                      <div class="user-role-action">
                        <Button
                          type="primary"
                          onClick={saveRolePermissions}
                          disabled={!selectedRoleId.value}
                          size="large"
                        >
                          保存角色权限配置
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div class="user-role-empty">
                      <Empty description="请先在左侧列表中选择一个角色进行分配" />
                    </div>
                  )}
                </div>
              </div>
            </Spin>
          </TabPane>
        </Tabs>
      </Card>
    );
  },
});
