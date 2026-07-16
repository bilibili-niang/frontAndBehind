import "./index.scss";
import { defineComponent, ref, computed, onMounted, watch } from "vue";
import {
  Card,
  Descriptions,
  DescriptionsItem,
  Divider,
  Checkbox,
  Select,
  SelectOption,
  Table,
  TableColumnType,
  Tag,
  Progress,
  Alert,
  Flex,
  Button,
  message,
} from "@pkg/ui";
import { Icon } from "@pkg/ui";
import { ensureExtendedThemeStyles } from "@/styles/global-styles";
import { useConfigStore } from "@/stores/config";
import { useIndexingStore } from "@/stores/indexing";
import { configApi } from "@/api";
import DatabaseConfigDialog from "@/components/DatabaseConfigDialog/index.vue";
import RecycleBinConfigContent from "./components/RecycleBinConfigContent/index.tsx";

import ExcludeRuleCard from "./components/ExcludeRuleCard/index.tsx";
import { useCrud } from "@pkg/core";
import {
  SCHEDULE_OPTIONS,
  FILE_OPEN_COLUMNS,
  FILE_OPEN_VIEWER_LABELS,
  FILE_OPEN_VIEWER_OPTIONS,
} from "@/constants/settings";
import type {
  FileOpenConfig,
  LocalExcludeRule,
  ExcludeRuleFormPayload,
  DatabaseStats,
} from "@/types/settings";
import {
  loadExcludeRules,
  addExcludeRule,
  updateExcludeRule,
  deleteExcludeRule,
  loadFileOpenConfigs,
  updateFileOpenConfig as saveFileOpenConfig,
} from "@/services/settings";

export default defineComponent({
  name: "SettingsPage",
  setup() {
    const configStore = useConfigStore();
    const indexingStore = useIndexingStore();

    // 配置状态
    const config = ref({
      mysql: {
        host: "localhost",
        port: 3306,
        username: "",
        password: "",
        database: "file_manager",
      },
      indexing: {
        excludeC: true,
        excludeNodeModules: true,
        lastIndexed: null as string | null,
        schedule: "0 2 * * *",
      },
      paths: { recycleBinPath: "" },
    });

    const enableSchedule = ref(false);
    const showConfigDialog = ref(false);
    const showClearIndexDialog = ref(false);
    const showFileOpenConfigDialog = ref(false);
    const databaseStats = ref<DatabaseStats | null>(null);

    // 索引状态
    const indexing = computed(() => indexingStore.isIndexing);
    const indexedFileCount = computed(
      () => databaseStats.value?.tableCounts?.files || 0,
    );
    const indexProgress = computed(() => ({
      show: indexingStore.isIndexing,
      percentage: indexingStore.progress,
      currentFile: indexingStore.currentFile,
      totalFiles: indexingStore.totalFiles,
      currentPath: indexingStore.currentPath,
    }));

    const lastIndexedTime = computed(() => {
      const source =
        databaseStats.value?.lastIndexed || config.value.indexing.lastIndexed;
      if (!source) return "从未索引";
      const date = new Date(source);
      if (Number.isNaN(date.getTime())) return String(source);
      return date.toLocaleString("zh-CN");
    });

    // 文件打开配置
    const fileOpenConfigs = ref<FileOpenConfig[]>([]);

    // 排除规则
    const excludeRules = ref<LocalExcludeRule[]>([]);
    const { onCreate: onCreateExcludeRule } = useCrud<ExcludeRuleFormPayload>({
      title: "排除规则",
      createTitle: "新增排除规则",
      width: 720,
      defaultValue() {
        return {
          rule_type: "directory",
          pattern: "",
          description: "",
          is_regex: false,
        };
      },
      schema: {
        type: "object",
        properties: {
          rule_type: {
            title: "规则类型",
            type: "string",
            required: true,
            widget: "select",
            config: {
              options: [
                { label: "目录名", value: "directory" },
                { label: "路径模式", value: "path_pattern" },
              ],
            },
          },
          pattern: {
            title: "匹配模式",
            type: "string",
            required: true,
            config: { placeholder: "如: node_modules 或 \\.log$" },
          },
          description: {
            title: "规则描述",
            type: "string",
            config: { placeholder: "描述（可选）" },
          },
          is_regex: {
            title: "匹配选项",
            type: "boolean",
            widget: "switch",
            config: { checkedText: "正则", uncheckedText: "普通" },
          },
        },
        required: ["rule_type", "pattern"],
      } as any,
    });

    // 处理规则启用/禁用
    const handleToggleEnabled = async (
      rule: LocalExcludeRule,
      enabled: boolean,
    ) => {
      const previous = rule.is_enabled;
      rule.is_enabled = enabled;
      try {
        await updateExcludeRule(rule.id, enabled);
        message.info(
          '排除规则已更新；如需清理历史索引结果，请执行"强制重新索引"',
        );
      } catch (error) {
        rule.is_enabled = previous;
        console.error("Failed to update exclude rule:", error);
        message.error("更新规则失败");
      }
    };

    // 处理规则删除
    const handleDeleteRule = async (id: number) => {
      try {
        await deleteExcludeRule(id);
        message.success("规则删除成功");
        message.info(
          '规则变更不会自动清理历史索引；如需生效到存量数据，请执行"强制重新索引"',
        );
        excludeRules.value = await loadExcludeRules();
      } catch (error) {
        console.error("Failed to delete exclude rule:", error);
        message.error("删除规则失败");
      }
    };

    function openAddExcludeRuleDialog() {
      onCreateExcludeRule(async (value: ExcludeRuleFormPayload) => {
        try {
          await addExcludeRule(value);
          message.info(
            '规则已新增；如需清理历史索引结果，请执行"强制重新索引"',
          );
          excludeRules.value = await loadExcludeRules();
          return { code: 200, data: value, msg: "规则添加成功" };
        } catch (error) {
          console.error("Failed to add exclude rule:", error);
          throw error as Error;
        }
      });
    }

    // 生命周期
    onMounted(async () => {
      await ensureExtendedThemeStyles();
      await configStore.loadConfig();
      if (configStore.config) {
        config.value = { ...configStore.config };
        if (!config.value.paths) config.value.paths = { recycleBinPath: "" };
        enableSchedule.value = !!config.value.indexing.schedule;
      }

      await loadFileCount();
      try {
        excludeRules.value = await loadExcludeRules();
      } catch (error) {
        console.error("Failed to load exclude rules:", error);
        message.error("加载排除规则失败");
      }
      await refreshDatabaseStats();
    });

    // 文件打开配置弹窗
    watch(showFileOpenConfigDialog, (newVal) => {
      if (newVal) {
        loadFileOpenConfigs()
          .then((configs) => {
            fileOpenConfigs.value = configs;
          })
          .catch((error) => {
            console.error("[Settings] 获取文件打开配置失败:", error);
          });
      }
    });

    // 方法
    async function loadFileCount() {
      try {
        await indexingStore.refreshFileCounts();
      } catch (error) {
        console.error("[Settings] 获取文件总数失败:", error);
      }
    }

    async function refreshDatabaseStats() {
      try {
        const response = await configApi.getDatabaseStats();
        if (response.success) databaseStats.value = response.stats;
      } catch (error) {
        console.error("[Settings] 获取数据库统计失败:", error);
      }
    }

    async function stopIndex() {
      try {
        await indexingStore.stopIndexing();
        message.info("索引已停止");
      } catch (error) {
        console.error("Stop index failed:", error);
        message.error("停止索引失败：" + (error as Error).message);
      }
    }

    async function clearIndex() {
      try {
        await indexingStore.clearIndex();
        message.success("索引数据已清除");
        await refreshDatabaseStats();
      } catch (error) {
        console.error("Clear index failed:", error);
        message.error("清除索引失败：" + (error as Error).message);
      }
    }

    async function saveSettings() {
      try {
        if (!enableSchedule.value) config.value.indexing.schedule = "";
        const plainConfig = JSON.parse(JSON.stringify(config.value));
        await configStore.saveConfig(plainConfig);
        message.success("设置已保存！");
      } catch (error) {
        console.error("Save settings failed:", error);
        message.error("保存设置失败：" + (error as Error).message);
      }
    }

    async function handleFileOpenConfigChange(
      item: FileOpenConfig,
      openMethod: FileOpenConfig["open_method"],
      internalViewer: FileOpenConfig["internal_viewer"],
    ) {
      try {
        await saveFileOpenConfig(item, openMethod, internalViewer);
        message.success("配置已更新");
        fileOpenConfigs.value = await loadFileOpenConfigs();
      } catch (error) {
        console.error("[Settings] 更新配置失败:", error);
        message.error("更新配置失败");
      }
    }

    return () => (
      <div class="settings-container">
        <Card class="settings-card" bordered={false}>
          {/* 索引排除规则 */}
          <div class="settings-section">
            <ExcludeRuleCard
              rules={excludeRules.value}
              maxDisplay={10}
              onAdd={openAddExcludeRuleDialog}
              onToggleEnabled={handleToggleEnabled}
              onDelete={handleDeleteRule}
            />
          </div>

          <Divider />

          {/* 垃圾桶设置 */}
          <div class="settings-section">
            <h3 class="settings-section-title">垃圾桶设置</h3>
            <RecycleBinConfigContent
              v-model={config.value.paths.recycleBinPath}
            />
          </div>

          <Divider />

          {/* 定时索引 */}
          <div class="settings-section">
            <h3 class="settings-section-title">定时索引</h3>
            <Checkbox v-model:checked={enableSchedule.value}>
              启用定时索引
            </Checkbox>
            {enableSchedule.value && (
              <Select
                v-model:value={config.value.indexing.schedule}
                class="schedule-select"
              >
                {SCHEDULE_OPTIONS.map((option) => (
                  <SelectOption key={option.value} value={option.value}>
                    {option.label}
                  </SelectOption>
                ))}
              </Select>
            )}
          </div>

          <Divider />

          {/* 数据库配置 */}
          <div class="settings-section">
            <h3 class="settings-section-title">数据库配置</h3>
            <Button
              variant="outlined"
              onClick={() => {
                showConfigDialog.value = true;
              }}
            >
              <Icon name="settings" />
              修改数据库配置
            </Button>

            <div class="db-maintenance-panel">
              {databaseStats.value && (
                <div class="db-maintenance-meta">
                  <span>数据库文件：{databaseStats.value.fileSizeMB} MB</span>
                  <span>
                    文件索引：{databaseStats.value.tableCounts.files || 0}
                  </span>
                  <span>
                    内容索引：
                    {databaseStats.value.tableCounts.file_contents || 0}
                  </span>
                  <span>
                    搜索历史：
                    {databaseStats.value.tableCounts.search_history || 0}
                  </span>
                </div>
              )}
              <div class="db-maintenance-actions">
                <Button onClick={refreshDatabaseStats}>刷新统计</Button>
              </div>
            </div>
          </div>

          <Divider />

          {/* 索引操作 */}
          <div class="settings-section">
            {indexProgress.value.show && (
              <Card class="progress-card" bordered={false}>
                <Progress
                  percent={indexProgress.value.percentage}
                  strokeColor="#1976d2"
                />
                <div class="progress-info">
                  <div>
                    当前文件: {indexProgress.value.currentFile} /{" "}
                    {indexProgress.value.totalFiles}
                  </div>
                  <div class="text-truncate">
                    正在索引: {indexProgress.value.currentPath}
                  </div>
                </div>
              </Card>
            )}
          </div>

          <Divider />

          {/* 索引信息 */}
          <div class="settings-section">
            <h3 class="settings-section-title">索引信息</h3>
            <Descriptions column={1} bordered size="small">
              <DescriptionsItem label="上次索引时间">
                {lastIndexedTime.value}
              </DescriptionsItem>
              <DescriptionsItem label="索引文件总数">
                {indexedFileCount.value}
              </DescriptionsItem>
            </Descriptions>
          </div>

          <Divider />

          {/* 文件打开方式配置 */}
          <div class="settings-section">
            <h3 class="settings-section-title">文件打开方式配置</h3>
            <Button
              variant="outlined"
              onClick={() => {
                showFileOpenConfigDialog.value = true;
              }}
            >
              <Icon name="settings" />
              配置文件打开方式
            </Button>
          </div>

          {/* 底部保存按钮 */}
          <div class="settings-footer">
            <Button type="primary" size="large" onClick={saveSettings}>
              保存设置
            </Button>
          </div>
        </Card>

        {/* 数据库配置弹窗 */}
        <DatabaseConfigDialog v-model:open={showConfigDialog.value} />

        {/* 文件打开方式配置弹窗 */}
        {showFileOpenConfigDialog.value && (
          <div class="file-open-modal">
            <Table
              dataSource={fileOpenConfigs.value}
              columns={FILE_OPEN_COLUMNS}
              pagination={false}
              size="small"
            >
              {{
                bodyCell: ({
                  column,
                  record,
                }: {
                  column: TableColumnType;
                  record: FileOpenConfig;
                }) => {
                  if (column.key === "open_method") {
                    return (
                      <Tag
                        color={
                          record.open_method === "internal" ? "blue" : "default"
                        }
                      >
                        {record.open_method === "internal"
                          ? "内部打开"
                          : "系统默认"}
                      </Tag>
                    );
                  }
                  if (column.key === "internal_viewer") {
                    if (record.open_method === "internal") {
                      return (
                        <span>
                          {FILE_OPEN_VIEWER_LABELS[
                            record.internal_viewer as keyof typeof FILE_OPEN_VIEWER_LABELS
                          ] ||
                            record.internal_viewer ||
                            "-"}
                        </span>
                      );
                    }
                    return <span class="text-gray">-</span>;
                  }
                  if (column.key === "actions") {
                    return (
                      <Flex gap="small" align="center">
                        <Select
                          value={record.open_method}
                          class="file-open-select"
                          onChange={(val: string) =>
                            handleFileOpenConfigChange(
                              record,
                              val as FileOpenConfig["open_method"],
                              record.internal_viewer,
                            )
                          }
                        >
                          <SelectOption value="internal">内部打开</SelectOption>
                          <SelectOption value="system">系统默认</SelectOption>
                        </Select>
                        {record.open_method === "internal" && (
                          <Select
                            value={record.internal_viewer}
                            class="file-open-select"
                            onChange={(val: string | null) =>
                              handleFileOpenConfigChange(
                                record,
                                record.open_method,
                                val,
                              )
                            }
                          >
                            {FILE_OPEN_VIEWER_OPTIONS.map((option) => (
                              <SelectOption
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectOption>
                            ))}
                          </Select>
                        )}
                      </Flex>
                    );
                  }
                  return null;
                },
              }}
            </Table>
          </div>
        )}
      </div>
    );
  },
});
